import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { GdsIcon, GdsPopover, GdsPopoverContent, GdsPopoverTrigger } from '@gilmotech/design-system';
import { GT_TEXTS, GtSpinner } from '@gilmotech/design-system/app';
import { NotificationService } from '../../../core/services/notification.service';
import { Notification, navigableTarget } from '../../../core/models/notification.model';
import { relativeTime } from './relative-time';

/** Nombre de notifications chargées dans le panneau. */
export const NOTIFICATION_PANEL_SIZE = 10;

/**
 * Cloche de notifications de la barre du haut : badge du nombre de non lues, panneau ({@code gds-popover}) des dernières
 * notifications (titre, extrait, date relative, point non lu), « Tout marquer comme lu » et lien vers la page complète.
 *
 * <p>Flux temps réel par {@code fetch} (voir {@link NotificationService}) ; le compteur de non lues vient de
 * {@code GET /notifications/unread-count}. Un clic marque la notification comme lue puis ouvre sa cible
 * ({@code targetUrl}) quand elle existe et pointe vers l'application. Fermeture par Échap ou clic extérieur
 * (gérées par le popover).
 */
@Component({
  selector: 'app-notification-panel',
  standalone: true,
  imports: [RouterLink, GdsIcon, GdsPopover, GdsPopoverTrigger, GdsPopoverContent, GtSpinner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <gds-popover [(open)]="open" align="end" ariaLabel="Notifications" panelClass="w-[22rem] max-w-[calc(100vw-1rem)]"
                 (opened)="load()">
      <button gdsPopoverTrigger type="button" data-testid="bell"
              class="relative flex size-10 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              [attr.aria-label]="'Notifications' + (service.unreadCount() > 0 ? ' : ' + service.unreadCount() + ' non lue(s)' : '')">
        <gds-icon name="bell" [size]="20" aria-hidden="true" />
        @if (service.unreadCount() > 0) {
          <span data-testid="badge"
                class="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-red px-1 text-xs font-bold text-white">
            {{ service.unreadCount() > 99 ? '99+' : service.unreadCount() }}
          </span>
        }
      </button>

      <ng-template gdsPopoverContent>
        <div data-testid="panel">
          <div class="flex items-center justify-between border-b border-border px-4 py-3">
            <h3 class="m-0 text-base font-semibold text-ink">Notifications</h3>
            @if (service.unreadCount() > 0) {
              <button type="button" (click)="markAll()"
                      class="cursor-pointer border-0 bg-transparent text-xs font-medium text-brand-700 hover:underline">
                Tout marquer comme lu
              </button>
            }
          </div>

          <div class="max-h-96 overflow-y-auto">
            @if (loading()) {
              <div class="flex justify-center py-8" role="status"><gt-spinner /></div>
            } @else if (error()) {
              <div class="px-4 py-8 text-center" role="alert" data-testid="error">
                <p class="m-0 text-sm text-accent-red">{{ error() }}</p>
                <button type="button" (click)="load()"
                        class="mt-2 cursor-pointer border-0 bg-transparent text-sm text-brand-700 underline">Réessayer</button>
              </div>
            } @else if (service.notifications().length === 0) {
              <div class="px-4 py-10 text-center" data-testid="empty">
                <gds-icon name="bell" [size]="32" class="mb-2 text-ink-faint" aria-hidden="true" />
                <p class="m-0 text-sm text-ink-faint">Aucune notification</p>
              </div>
            } @else {
              <ul class="m-0 list-none p-0">
                @for (n of service.notifications(); track n.id) {
                  <li>
                    <button type="button" (click)="select(n)" data-testid="item"
                            class="flex w-full cursor-pointer items-start gap-3 border-0 border-b border-border px-4 py-3 text-left hover:bg-muted"
                            [class.bg-accent-blue-soft]="!n.read" [class.bg-transparent]="n.read">
                      <gds-icon [name]="service.getIconForType(n.type)" [size]="18"
                                [class]="service.getColorForType(n.type) + ' mt-0.5 shrink-0'" aria-hidden="true" />
                      <span class="min-w-0 flex-1">
                        <span class="block text-sm leading-snug text-ink" [class.font-semibold]="!n.read">{{ n.subject }}</span>
                        <span class="mt-0.5 block text-xs text-ink-soft line-clamp-2">{{ n.message }}</span>
                        <span class="mt-1 block text-xs text-ink-faint">{{ relative(n.createdAt) }}</span>
                      </span>
                      @if (!n.read) {
                        <span class="mt-2 size-2 shrink-0 rounded-full bg-brand-600" data-testid="unread-dot" aria-label="Non lue"></span>
                      }
                    </button>
                  </li>
                }
              </ul>
            }
          </div>

          <div class="border-t border-border px-4 py-2.5 text-center">
            <a routerLink="/notifications" (click)="open.set(false)" class="text-sm font-medium text-brand-700 hover:underline">Voir tout</a>
          </div>
        </div>
      </ng-template>
    </gds-popover>
  `,
})
export class NotificationPanelComponent implements OnInit, OnDestroy {
  protected readonly service = inject(NotificationService);
  private readonly router = inject(Router);
  protected readonly texts = inject(GT_TEXTS);

  /** Panneau ouvert. */
  readonly open = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  /** Charge le compteur et les dernières notifications, puis ouvre le flux temps réel. */
  ngOnInit(): void {
    this.load();
    this.service.connectToStream();
  }

  /** Ferme le flux à la destruction. */
  ngOnDestroy(): void { this.service.closeStream(); }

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
      this.open.set(false);
      void this.router.navigateByUrl(target);
    }
  }

  /** Marque toutes les notifications comme lues. */
  markAll(): void {
    this.service.markAllAsRead().subscribe({
      next: () => this.service.markAllReadLocally(),
      error: () => this.error.set('Impossible de tout marquer comme lu.'),
    });
  }

  /** @param iso date ISO @returns date relative en français */
  protected relative(iso: string): string { return relativeTime(iso); }
}
