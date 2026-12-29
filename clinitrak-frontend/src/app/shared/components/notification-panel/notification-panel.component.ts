import { Component, ElementRef, HostListener, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NotificationService } from '../../../core/services/notification.service';
import { Notification, navigableTarget } from '../../../core/models/notification.model';
import { relativeTime } from './relative-time';

/** Nombre de notifications chargées dans le panneau. */
export const NOTIFICATION_PANEL_SIZE = 10;

/**
 * Cloche de notifications de la barre du haut : badge du nombre de non lues, panneau déroulant des dernières notifications
 * (titre, extrait, date relative, point non lu), « Tout marquer comme lu » et lien vers la page complète.
 *
 * <p>Flux temps réel par SSE (déjà en place dans {@link NotificationService}) ; le compteur de non lues vient de
 * {@code GET /notifications/unread-count}. Un clic marque la notification comme lue puis ouvre sa cible ({@code targetUrl})
 * quand elle existe et pointe vers l'application. Sans composant PrimeNG : panneau natif fermé par clic extérieur ou Échap.
 */
@Component({
  selector: 'app-notification-panel',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="tw-relative">
      <button type="button" (click)="toggle()" [attr.aria-expanded]="open()" aria-haspopup="true"
              [attr.aria-label]="'Notifications' + (service.unreadCount() > 0 ? ' : ' + service.unreadCount() + ' non lue(s)' : '')"
              class="tw-relative tw-p-2 tw-text-shell-topbar-text hover:tw-bg-shell-topbar-hover tw-rounded-lg tw-transition-colors tw-flex tw-items-center tw-justify-center focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-shell-focus"
              title="Notifications" data-testid="bell">
        <i class="pi pi-bell tw-text-lg"></i>
        @if (service.unreadCount() > 0) {
          <span data-testid="badge" class="tw-absolute tw-top-0 tw-right-0 tw-min-w-[18px] tw-h-[18px] tw-bg-red-600 tw-text-white tw-text-xs tw-font-bold tw-ring-2 tw-ring-shell-topbar
                       tw-rounded-full tw-flex tw-items-center tw-justify-center tw-px-1">
            {{ service.unreadCount() > 99 ? '99+' : service.unreadCount() }}
          </span>
        }
      </button>

      @if (open()) {
        <div role="dialog" aria-label="Notifications" data-testid="panel"
             class="tw-fixed tw-inset-x-2 tw-top-16 md:tw-absolute md:tw-inset-x-auto md:tw-top-auto md:tw-right-0 md:tw-mt-2 md:tw-w-[22rem] tw-bg-white tw-border tw-border-gray-200 tw-rounded-xl tw-shadow-lg tw-z-50">
          <div class="tw-flex tw-justify-between tw-items-center tw-px-4 tw-py-3 tw-border-b tw-border-gray-100">
            <h3 class="tw-font-semibold tw-text-gray-900 tw-text-base">Notifications</h3>
            @if (service.unreadCount() > 0) {
              <button type="button" (click)="markAll()" class="tw-text-xs tw-text-blue-700 hover:tw-text-blue-900 tw-font-medium">
                Tout marquer comme lu
              </button>
            }
          </div>

          <div class="tw-max-h-96 tw-overflow-y-auto">
            @if (loading()) {
              <p class="tw-text-sm tw-text-gray-600 tw-text-center tw-py-8" role="status">Chargement…</p>
            } @else if (error()) {
              <div class="tw-text-center tw-py-8 tw-px-4" role="alert" data-testid="error">
                <p class="tw-text-sm tw-text-red-700">{{ error() }}</p>
                <button type="button" (click)="load()" class="tw-text-sm tw-text-blue-700 tw-underline tw-mt-2">Réessayer</button>
              </div>
            } @else if (service.notifications().length === 0) {
              <div class="tw-text-center tw-py-10 tw-px-4" data-testid="empty">
                <i class="pi pi-bell-slash tw-text-3xl tw-text-gray-400 tw-mb-2 tw-block"></i>
                <p class="tw-text-sm tw-text-gray-600">Aucune notification</p>
              </div>
            } @else {
              <ul>
                @for (n of service.notifications(); track n.id) {
                  <li>
                    <button type="button" (click)="select(n)" data-testid="item"
                            class="tw-w-full tw-text-left tw-flex tw-items-start tw-gap-3 tw-px-4 tw-py-3 tw-border-b tw-border-gray-50 hover:tw-bg-gray-50"
                            [class.tw-bg-blue-50]="!n.read">
                      <i [class]="icon(n) + ' tw-text-base tw-mt-0.5 tw-flex-shrink-0'" aria-hidden="true"></i>
                      <span class="tw-flex-1 tw-min-w-0">
                        <span class="tw-block tw-text-sm tw-text-gray-900 tw-leading-snug" [class.tw-font-semibold]="!n.read">{{ n.subject }}</span>
                        <span class="tw-block tw-text-xs tw-text-gray-600 tw-mt-0.5 tw-line-clamp-2">{{ n.message }}</span>
                        <span class="tw-block tw-text-xs tw-text-gray-500 tw-mt-1">{{ relative(n.createdAt) }}</span>
                      </span>
                      @if (!n.read) {
                        <span class="tw-flex-shrink-0 tw-w-2 tw-h-2 tw-rounded-full tw-bg-blue-600 tw-mt-2" data-testid="unread-dot" aria-label="Non lue"></span>
                      }
                    </button>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="tw-border-t tw-border-gray-100 tw-px-4 tw-py-2.5 tw-text-center">
            <a routerLink="/notifications" (click)="close()" class="tw-text-sm tw-text-blue-700 hover:tw-text-blue-900 tw-font-medium">Voir tout</a>
          </div>
        </div>
      }
    </div>
  `,
})
export class NotificationPanelComponent implements OnInit, OnDestroy {
  protected readonly service = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Panneau ouvert. */
  readonly open = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  /** Charge le compteur et les dernières notifications, puis ouvre le flux SSE. */
  ngOnInit(): void {
    this.load();
    this.service.connectToStream();
  }

  /** Ferme le flux SSE à la destruction. */
  ngOnDestroy(): void { this.service.closeStream(); }

  /** Ouvre ou ferme le panneau ; rafraîchit la liste à l'ouverture. */
  toggle(): void {
    this.open.update(v => !v);
    if (this.open()) { this.load(); }
  }

  /** Ferme le panneau. */
  close(): void { this.open.set(false); }

  @HostListener('document:keydown.escape')
  protected onEscape(): void { this.close(); }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) { this.close(); }
  }

  /** Charge la première page et le nombre exact de non lues. */
  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getMyNotifications(0, NOTIFICATION_PANEL_SIZE).subscribe({
      next: page => {
        this.service.notifications.set(page.content);
        this.service.unreadCount.set(page.content.filter(n => !n.read).length);
        this.loading.set(false);
        this.service.getUnreadCount().subscribe({ next: r => this.service.unreadCount.set(r.count), error: () => undefined });
      },
      error: () => { this.loading.set(false); this.error.set('Impossible de charger les notifications.'); },
    });
  }

  /**
   * Marque la notification comme lue puis ouvre sa cible si elle existe et pointe vers l'application.
   *
   * @param n notification cliquée
   */
  select(n: Notification): void {
    if (!n.read) {
      this.service.markAsRead(n.id).subscribe({ next: () => this.service.markReadLocally(n.id), error: () => undefined });
    }
    const target = navigableTarget(n.targetUrl);
    if (target) {
      this.close();
      void this.router.navigateByUrl(target);
    }
  }

  /** Marque toutes les notifications comme lues. */
  markAll(): void {
    this.service.markAllAsRead().subscribe({ next: () => this.service.markAllReadLocally(), error: () => this.error.set('Impossible de tout marquer comme lu.') });
  }

  /** @param n notification @returns classes d'icône et de couleur */
  protected icon(n: Notification): string {
    return `${this.service.getIconForType(n.type)} ${this.service.getColorForType(n.type)}`;
  }

  /** @param iso date ISO @returns date relative en français */
  protected relative(iso: string): string { return relativeTime(iso); }
}
