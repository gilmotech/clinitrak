import { effect, inject, Injectable, InjectionToken, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, Observable } from 'rxjs';
import { GdsIconName } from '@gilmotech/design-system';
import { environment } from '@env/environment';
import { Notification, NotificationType, Page } from '../models/notification.model';
import { accessToken, isAuthenticated } from '../store/auth.store';
import { AuthService } from './auth.service';
import { SseEvent, SseParser } from './sse-parser';

/** Nombre de notifications rechargées quand le flux ne fournit pas la notification complète. */
const STREAM_REFRESH_SIZE = 10;

/** Implémentation de {@code fetch} (remplaçable dans les tests par un faux flux). */
export const NOTIFICATION_FETCH = new InjectionToken<typeof fetch>('NOTIFICATION_FETCH', {
  providedIn: 'root',
  factory: () => (...args: Parameters<typeof fetch>) => fetch(...args),
});

/** Attente avant reconnexion (remplaçable dans les tests). */
export const NOTIFICATION_SLEEP = new InjectionToken<(ms: number) => Promise<void>>('NOTIFICATION_SLEEP', {
  providedIn: 'root',
  factory: () => (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)),
});

/** Attente de base de la reconnexion (doublée à chaque échec) et son plafond. */
export const STREAM_BACKOFF_BASE_MS = 1000;
export const STREAM_BACKOFF_MAX_MS = 30000;
/** Période du sondage de secours du compteur de non lues quand le flux n'est pas ouvert. */
export const UNREAD_POLL_MS = 60000;

/**
 * Service de gestion des notifications utilisateur.
 *
 * <p>Fournit :
 * <ul>
 *   <li>Flux temps réel SSE lu avec {@code fetch} en streaming : l'API exige {@code Authorization: Bearer} que
 *       {@code EventSource} ne peut pas envoyer, et le jeton n'est jamais placé dans l'URL</li>
 *   <li>Reconnexion automatique avec attente progressive, réouverture quand le jeton est rafraîchi, fermeture à la
 *       déconnexion ; le serveur coupe le flux toutes les 30 minutes (reconnexion immédiate)</li>
 *   <li>Sondage de secours de {@code /unread-count} toutes les 60 s tant que le flux n'est pas ouvert</li>
 *   <li>Chargement paginé, marquage lu individuel et global, signals réactifs</li>
 * </ul>
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {

  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly fetchFn = inject(NOTIFICATION_FETCH);
  private readonly sleep = inject(NOTIFICATION_SLEEP);
  private readonly API = `${environment.apiBaseUrl}/v1/notifications`;

  /** Signal : liste des notifications chargées (les plus récentes en tête). */
  readonly notifications = signal<Notification[]>([]);

  /** Signal : nombre de notifications non lues. */
  readonly unreadCount = signal<number>(0);

  /** Signal : vrai tant que le flux temps réel est ouvert. */
  readonly streamOpen = signal(false);

  private running = false;
  private generation = 0;
  private abort: AbortController | null = null;
  private usedToken: string | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    // Rouvre le flux quand le jeton change (rafraîchissement) et le ferme à la déconnexion.
    effect(() => {
      const token = accessToken();
      const authed = isAuthenticated();
      untracked(() => {
        if (!this.running) { return; }
        if (!authed || !token) { this.stopLoop(); return; }
        if (token !== this.usedToken) { this.startLoop(); }
      });
    });
  }

  /**
   * Ouvre le flux temps réel (idempotent) et le sondage de secours.
   * Sans session interne, ne fait rien.
   */
  connectToStream(): void {
    if (!accessToken()) { return; }
    this.running = true;
    this.startPolling();
    if (!this.streamOpen() || this.usedToken !== accessToken()) { this.startLoop(); }
  }

  /** Ferme le flux et le sondage de secours (déconnexion, destruction). */
  closeStream(): void {
    this.running = false;
    this.stopLoop();
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
  }

  /** Arrête la lecture en cours sans toucher au sondage. */
  private stopLoop(): void {
    this.generation++;
    this.abort?.abort();
    this.abort = null;
    this.streamOpen.set(false);
  }

  /** Démarre (ou redémarre) la boucle de lecture avec le jeton courant. */
  private startLoop(): void {
    this.stopLoop();
    const generation = this.generation;
    void this.readLoop(generation);
  }

  private startPolling(): void {
    if (this.pollTimer) { return; }
    this.pollTimer = setInterval(() => {
      if (!this.streamOpen() && accessToken()) {
        this.getUnreadCount().subscribe({ next: r => this.unreadCount.set(r.count), error: () => undefined });
      }
    }, UNREAD_POLL_MS);
  }

  /** Boucle de connexion : lit le flux, reconnecte avec attente progressive, rafraîchit le jeton sur 401. */
  private async readLoop(generation: number): Promise<void> {
    let attempt = 0;
    const alive = () => this.running && generation === this.generation;
    while (alive()) {
      const token = accessToken();
      if (!token) { return; }
      this.usedToken = token;
      const abort = new AbortController();
      this.abort = abort;
      try {
        const response = await this.fetchFn(`${this.API}/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream', ...this.tenantHeader() },
          signal: abort.signal,
        });
        if (!alive()) { return; }
        if (response.status === 401) {
          try { await firstValueFrom(this.auth.refreshToken()); } catch { return; }
          if (!alive()) { return; }
          continue;
        }
        if (!response.ok || !response.body) { throw new Error('Flux indisponible (' + response.status + ')'); }
        this.streamOpen.set(true);
        attempt = 0;
        await this.consume(response.body, generation);
        this.streamOpen.set(false);
        if (!alive()) { return; }
        await this.sleep(STREAM_BACKOFF_BASE_MS);   // fermeture normale côté serveur : reconnexion rapide
      } catch {
        this.streamOpen.set(false);
        if (!alive()) { return; }
        const wait = Math.min(STREAM_BACKOFF_MAX_MS, STREAM_BACKOFF_BASE_MS * 2 ** attempt);
        attempt++;
        await this.sleep(wait);
      }
    }
  }

  /** Lit le corps du flux jusqu'à sa fin et applique chaque notification reçue. */
  private async consume(body: ReadableStream<Uint8Array>, generation: number): Promise<void> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const parser = new SseParser();
    try {
      while (this.running && generation === this.generation) {
        const { done, value } = await reader.read();
        if (done) { return; }
        for (const ev of parser.push(decoder.decode(value, { stream: true }))) { this.handle(ev); }
      }
    } finally {
      reader.cancel().catch(() => undefined);
    }
  }

  /**
   * Applique un événement du flux. Une notification complète (JSON avec identifiant) est ajoutée en tête, doublons écartés ;
   * tout autre événement de notification (le serveur n'envoie parfois que le sujet en texte brut) sert de signal et
   * recharge la liste et le compteur depuis le serveur. L'événement d'accueil {@code CONNECTED} est ignoré.
   */
  private handle(ev: SseEvent): void {
    if (ev.event === 'CONNECTED') { return; }
    let notif: Notification | null = null;
    try {
      const parsed = JSON.parse(ev.data) as Notification;
      notif = parsed?.id ? parsed : null;
    } catch {
      notif = null;
    }
    if (!notif) { this.refreshFromServer(); return; }
    if (this.notifications().some(n => n.id === notif!.id)) { return; }
    this.notifications.update(list => [notif!, ...list]);
    if (!notif.read) { this.unreadCount.update(n => n + 1); }
  }

  /** Recharge les dernières notifications et le compteur exact de non lues. */
  private refreshFromServer(): void {
    this.getMyNotifications(0, STREAM_REFRESH_SIZE).subscribe({
      next: page => this.notifications.set(page.content),
      error: () => undefined,
    });
    this.getUnreadCount().subscribe({ next: r => this.unreadCount.set(r.count), error: () => undefined });
  }

  /** En-tête du tenant, comme l'intercepteur HTTP (le flux passe par fetch, hors intercepteurs). */
  private tenantHeader(): Record<string, string> {
    const override = localStorage.getItem('ct_tenant_override');
    let tenant = override || environment.tenantId;
    if (!override && environment.production) {
      const parts = window.location.hostname.split('.');
      if (parts.length >= 3) { tenant = parts[0]; }
    }
    return tenant ? { 'X-Tenant-ID': tenant } : {};
  }

  /**
   * Charge les notifications de l'utilisateur courant (paginées).
   *
   * @param page Index de page (0-based)
   * @param size Nombre d'éléments par page
   * @returns Observable d'une page de notifications
   */
  getMyNotifications(page = 0, size = 20): Observable<Page<Notification>> {
    return this.http.get<Page<Notification>>(`${this.API}/my`, {
      params: { page: page.toString(), size: size.toString() },
    });
  }

  /**
   * Charge le nombre de notifications non lues.
   *
   * @returns Observable du compteur non-lu
   */
  getUnreadCount(): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(`${this.API}/unread-count`);
  }

  /**
   * Marque une notification individuelle comme lue.
   *
   * @param id Identifiant UUID de la notification
   * @returns Observable vide (204)
   */
  markAsRead(id: string): Observable<void> {
    return this.http.patch<void>(`${this.API}/${id}/read`, {});
  }

  /**
   * Marque toutes les notifications de l'utilisateur comme lues.
   *
   * @returns Observable vide (204)
   */
  markAllAsRead(): Observable<void> {
    return this.http.patch<void>(`${this.API}/read-all`, {});
  }

  /**
   * Applique le marquage "lu" localement sur un item de la liste.
   *
   * @param id Identifiant de la notification à marquer
   */
  markReadLocally(id: string): void {
    this.notifications.update(list =>
      list.map(n => n.id === id ? { ...n, read: true } : n)
    );
    this.unreadCount.update(count => Math.max(0, count - 1));
  }

  /**
   * Applique le marquage "lu" sur toutes les notifications localement.
   */
  markAllReadLocally(): void {
    this.notifications.update(list => list.map(n => ({ ...n, read: true })));
    this.unreadCount.set(0);
  }

  /**
   * Retourne l'icône du design system correspondant au type de notification.
   *
   * @param type Type de notification
   * @returns Nom d'icône {@link GdsIconName}
   */
  getIconForType(type: NotificationType): GdsIconName {
    const icons: Record<NotificationType, GdsIconName> = {
      [NotificationType.STOCK_ALERT]:       'triangle-alert',
      [NotificationType.MEETING_REMINDER]:  'calendar',
      [NotificationType.STUDY_UPDATE]:      'file-edit',
      [NotificationType.ETHICS_DECISION]:   'shield',
      [NotificationType.CTC_STATUS]:        'activity',
      [NotificationType.DOCUMENT_UPLOADED]: 'file-text',
      [NotificationType.USER_INVITATION]:   'user-plus',
      [NotificationType.SYSTEM]:            'info',
      [NotificationType.EXPIRY_WARNING]:    'clock',
      [NotificationType.SUBMISSION_RECEIVED]:    'inbox',
      [NotificationType.USER_INVITED]:           'user-plus',
      [NotificationType.TASK_ASSIGNED]:          'clipboard-list',
      [NotificationType.ANNUAL_REPORT_DUE]:      'calendar',
      [NotificationType.SYSTEM_ALERT]:           'info',
      [NotificationType.BILLING_DRAFTS_CREATED]: 'euro',
      [NotificationType.BILLING_EXPORT_FAILED]:  'triangle-alert',
      [NotificationType.STUDY_STATUS_CHANGE]:    'file-edit',
    };
    return icons[type] ?? 'bell';
  }

  /**
   * Retourne la classe de couleur (jetons du thème) correspondant au type de notification.
   *
   * @param type Type de notification
   * @returns Classes CSS de couleur
   */
  getColorForType(type: NotificationType): string {
    const colors: Record<NotificationType, string> = {
      [NotificationType.STOCK_ALERT]:       'text-accent-red',
      [NotificationType.MEETING_REMINDER]:  'text-accent-amber',
      [NotificationType.STUDY_UPDATE]:      'text-accent-blue',
      [NotificationType.ETHICS_DECISION]:   'text-accent-indigo',
      [NotificationType.CTC_STATUS]:        'text-brand-600',
      [NotificationType.DOCUMENT_UPLOADED]: 'text-accent-green',
      [NotificationType.USER_INVITATION]:   'text-accent-indigo',
      [NotificationType.SYSTEM]:            'text-ink-soft',
      [NotificationType.EXPIRY_WARNING]:    'text-accent-amber',
      [NotificationType.SUBMISSION_RECEIVED]:    'text-accent-blue',
      [NotificationType.USER_INVITED]:           'text-accent-indigo',
      [NotificationType.TASK_ASSIGNED]:          'text-accent-blue',
      [NotificationType.ANNUAL_REPORT_DUE]:      'text-accent-amber',
      [NotificationType.SYSTEM_ALERT]:           'text-ink-soft',
      [NotificationType.BILLING_DRAFTS_CREATED]: 'text-accent-green',
      [NotificationType.BILLING_EXPORT_FAILED]:  'text-accent-red',
      [NotificationType.STUDY_STATUS_CHANGE]:    'text-accent-blue',
    };
    return colors[type] ?? 'text-ink-faint';
  }
}
