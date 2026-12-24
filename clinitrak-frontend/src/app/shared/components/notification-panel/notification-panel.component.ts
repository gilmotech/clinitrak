import { Component, inject, OnDestroy, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { GdsDrawer, GdsIcon, GdsToastService } from '@gilmotech/design-system';
import { GT_TEXTS, GtSpinner } from '@gilmotech/design-system/app';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../../../core/services/notification.service';
import { Notification } from '../../../core/models/notification.model';

/**
 * Panneau de notifications accessible depuis la topbar.
 *
 * <p>Affiche les notifications de l'utilisateur dans un tiroir ({@code gds-drawer}).
 * Se connecte au flux SSE au démarrage et se déconnecte à la destruction.
 */
@Component({
  selector: 'app-notification-panel',
  standalone: true,
  imports: [RouterLink, DatePipe, GdsDrawer, GdsIcon, GtSpinner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button
      type="button"
      class="relative flex size-10 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      aria-label="Notifications"
      (click)="open.set(true)"
    >
      <gds-icon name="bell" [size]="20" aria-hidden="true" />
      @if (notificationService.unreadCount() > 0) {
        <span class="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-red px-1 text-xs font-bold text-white">
          {{ notificationService.unreadCount() > 99 ? '99+' : notificationService.unreadCount() }}
        </span>
      }
    </button>

    <gds-drawer [open]="open()" heading="Notifications" [closeLabel]="texts.close" width="sm" (dismiss)="open.set(false)">
      @if (notificationService.unreadCount() > 0) {
        <div class="mb-3 flex justify-end">
          <button type="button" class="cursor-pointer border-0 bg-transparent text-xs font-medium text-brand-700 hover:underline" (click)="onMarkAllAsRead()">
            Tout marquer comme lu
          </button>
        </div>
      }

      @if (isLoading()) {
        <div class="flex justify-center py-8"><gt-spinner /></div>
      } @else if (notificationService.notifications().length === 0) {
        <div class="px-4 py-10 text-center">
          <gds-icon name="bell" [size]="32" class="mb-2 text-ink-faint" aria-hidden="true" />
          <p class="m-0 text-sm text-ink-faint">Aucune notification</p>
        </div>
      } @else {
        <ul class="m-0 list-none p-0">
          @for (notif of notificationService.notifications(); track notif.id) {
            <li>
              <button
                type="button"
                class="flex w-full cursor-pointer items-start gap-3 border-0 border-b border-border px-2 py-3 text-left hover:bg-muted"
                [class.bg-accent-blue-soft]="!notif.read"
                [class.bg-transparent]="notif.read"
                (click)="onMarkAsRead(notif)"
              >
                <gds-icon [name]="icon(notif)" [size]="18" [class]="color(notif) + ' mt-0.5 shrink-0'" aria-hidden="true" />
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-medium leading-snug text-ink">{{ notif.subject }}</span>
                  <span class="mt-0.5 block text-xs text-ink-soft line-clamp-2">{{ notif.message }}</span>
                  <span class="mt-1 block text-xs text-ink-faint">{{ notif.createdAt | date:'dd/MM/yy HH:mm' }}</span>
                </span>
                @if (!notif.read) {
                  <span class="mt-2 size-2 shrink-0 rounded-full bg-brand-600" aria-label="Non lue"></span>
                }
              </button>
            </li>
          }
        </ul>
      }

      <div gdsFooter class="text-center">
        <a routerLink="/notifications" class="text-sm font-medium text-brand-700 hover:underline" (click)="open.set(false)">
          Voir toutes les notifications
        </a>
      </div>
    </gds-drawer>
  `,
})
export class NotificationPanelComponent implements OnInit, OnDestroy {

  protected readonly notificationService = inject(NotificationService);
  private readonly toasts = inject(GdsToastService);
  protected readonly texts = inject(GT_TEXTS);

  /** Tiroir ouvert ou fermé. */
  protected readonly open = signal(false);

  /** Indicateur de chargement initial des notifications. */
  protected readonly isLoading = signal(false);

  /** Charge les notifications initiales et ouvre le flux SSE si actif. */
  ngOnInit(): void {
    this.loadNotifications();
    this.notificationService.connectToStream();
  }

  /** Ferme le flux SSE à la destruction du composant. */
  ngOnDestroy(): void {
    this.notificationService.closeStream();
  }

  /** Icône du type de notification. */
  protected icon(notif: Notification) {
    return this.notificationService.getIconForType(notif.type);
  }

  /** Classe de couleur du type de notification. */
  protected color(notif: Notification): string {
    return this.notificationService.getColorForType(notif.type);
  }

  /** Marque une notification individuelle comme lue. */
  protected onMarkAsRead(notif: Notification): void {
    if (notif.read) return;
    this.notificationService.markAsRead(notif.id).pipe(
      catchError(err => {
        this.toasts.error('Impossible de marquer la notification comme lue');
        return throwError(() => err);
      })
    ).subscribe(() => {
      this.notificationService.markReadLocally(notif.id);
    });
  }

  /** Marque toutes les notifications comme lues. */
  protected onMarkAllAsRead(): void {
    this.notificationService.markAllAsRead().pipe(
      catchError(err => {
        this.toasts.error('Impossible de marquer toutes les notifications comme lues');
        return throwError(() => err);
      })
    ).subscribe(() => {
      this.notificationService.markAllReadLocally();
    });
  }

  /** Charge la première page de notifications depuis le backend. */
  private loadNotifications(): void {
    this.isLoading.set(true);
    this.notificationService.getMyNotifications(0, 20).subscribe({
      next: page => {
        this.notificationService.notifications.set(page.content);
        const unread = page.content.filter(n => !n.read).length;
        this.notificationService.unreadCount.set(unread);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        // Silencieux si le service n'est pas disponible
      },
    });
  }
}
