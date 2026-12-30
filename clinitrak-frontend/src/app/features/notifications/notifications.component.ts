import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsIconName, GdsToastService } from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../../core/services/notification.service';
import { Notification, NotificationType } from '../../core/models/notification.model';

/**
 * Page complète des notifications de l'utilisateur.
 *
 * <p>Affiche toutes les notifications avec pagination,
 * filtrage par type et action de marquer comme lu.
 */
@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [DatePipe, GdsBadge, GdsButton, GdsCard, GdsIcon, GtPageHeader, GtSpinner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Notifications" subtitle="Toutes vos notifications et alertes système">
        @if (notificationService.unreadCount() > 0) {
          <gds-button variant="secondary" size="sm" (click)="onMarkAllAsRead()">
            <gds-icon gdsIconLeading name="check-circle" [size]="18" />
            Tout marquer comme lu
          </gds-button>
        }
      </gt-page-header>

      @if (isLoading()) {
        <div class="flex justify-center py-16">
          <gt-spinner />
        </div>
      } @else {
        @if (notificationService.notifications().length === 0) {
          <gds-card variant="outlined">
            <div class="py-12 text-center text-ink-soft">
              <gds-icon name="bell" [size]="40" class="mb-3 text-ink-faint" />
              <p class="text-base font-medium text-ink">Aucune notification</p>
              <p class="mt-1 text-sm">Vous êtes à jour !</p>
            </div>
          </gds-card>
        } @else {
          <ul class="m-0 flex list-none flex-col gap-2 p-0">
            @for (notif of notificationService.notifications(); track notif.id) {
              <li>
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-start gap-4 rounded-card border border-border bg-surface p-4 text-left transition-colors hover:bg-muted"
                  [class.border-l-4]="!notif.read"
                  [class.border-l-brand-600]="!notif.read"
                  (click)="onMarkAsRead(notif)"
                >
                  <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted" [class]="getColor(notif.type)">
                    <gds-icon [name]="getIcon(notif.type)" [size]="20" />
                  </span>

                  <span class="min-w-0 flex-1">
                    <span class="flex items-start justify-between gap-2">
                      <span class="text-sm font-semibold text-ink">{{ notif.subject }}</span>
                      <span class="shrink-0 text-xs text-ink-faint">{{ notif.createdAt | date:'dd/MM/yy HH:mm' }}</span>
                    </span>
                    <span class="mt-0.5 block text-sm text-ink-soft">{{ notif.message }}</span>
                    <span class="mt-2 flex items-center gap-2">
                      <gds-badge size="sm" [variant]="getTypeVariant(notif.type)">{{ getTypeLabel(notif.type) }}</gds-badge>
                      @if (!notif.read) {
                        <span class="text-xs font-medium text-brand-700">Non lu</span>
                      }
                    </span>
                  </span>
                </button>
              </li>
            }
          </ul>

          @if (hasMore()) {
            <div class="flex justify-center">
              <gds-button variant="secondary" [loading]="isLoadingMore()" (click)="loadMore()">
                <gds-icon gdsIconLeading name="chevron-down" [size]="18" />
                Charger plus
              </gds-button>
            </div>
          }
        }
      }
    </div>
  `,
})
export class NotificationsComponent implements OnInit {

  protected readonly notificationService = inject(NotificationService);
  private readonly toast = inject(GdsToastService);

  protected readonly isLoading = signal(true);
  protected readonly isLoadingMore = signal(false);
  protected readonly hasMore = signal(false);

  protected readonly NotificationType = NotificationType;

  private currentPage = 0;

  ngOnInit(): void {
    this.loadNotifications(0);
  }

  /**
   * Retourne l'icône du design system pour un type de notification.
   */
  protected getIcon(type: NotificationType): GdsIconName {
    return this.notificationService.getIconForType(type);
  }

  /** Retourne la classe de couleur (jeton du thème) d'un type de notification. */
  protected getColor(type: NotificationType): string {
    return this.notificationService.getColorForType(type);
  }

  /** Retourne le libelle d'un type de notification. */
  protected getTypeLabel(type: NotificationType): string {
    const labels: Record<NotificationType, string> = {
      [NotificationType.STOCK_ALERT]:       'Alerte stock',
      [NotificationType.MEETING_REMINDER]:  'Rappel de réunion',
      [NotificationType.STUDY_UPDATE]:      "Mise à jour d'étude",
      [NotificationType.ETHICS_DECISION]:   'Décision CE',
      [NotificationType.CTC_STATUS]:        'Statut CTC',
      [NotificationType.DOCUMENT_UPLOADED]: 'Nouveau document',
      [NotificationType.USER_INVITATION]:   'Invitation',
      [NotificationType.SYSTEM]:            'Système',
      [NotificationType.EXPIRY_WARNING]:    'Expiration',
      [NotificationType.SUBMISSION_RECEIVED]:    'Soumission reçue',
      [NotificationType.USER_INVITED]:           'Utilisateur invité',
      [NotificationType.TASK_ASSIGNED]:          'Tâche attribuée',
      [NotificationType.ANNUAL_REPORT_DUE]:      'Rapport annuel à remettre',
      [NotificationType.SYSTEM_ALERT]:           'Alerte système',
      [NotificationType.BILLING_DRAFTS_CREATED]: 'Brouillons de facture créés',
      [NotificationType.BILLING_EXPORT_FAILED]:  'Échec de l\'export de facturation',
      [NotificationType.STUDY_STATUS_CHANGE]:    "Changement de statut d'étude",
    };
    return labels[type] ?? type;
  }

  /** Retourne la variante de badge pour un type de notification. */
  protected getTypeVariant(type: NotificationType): GdsBadgeVariant {
    const severities: Record<NotificationType, GdsBadgeVariant> = {
      [NotificationType.STOCK_ALERT]:       'danger',
      [NotificationType.MEETING_REMINDER]:  'warning',
      [NotificationType.STUDY_UPDATE]:      'info',
      [NotificationType.ETHICS_DECISION]:   'info',
      [NotificationType.CTC_STATUS]:        'success',
      [NotificationType.DOCUMENT_UPLOADED]: 'success',
      [NotificationType.USER_INVITATION]:   'info',
      [NotificationType.SYSTEM]:            'neutral',
      [NotificationType.EXPIRY_WARNING]:    'warning',
      [NotificationType.SUBMISSION_RECEIVED]:    'info',
      [NotificationType.USER_INVITED]:           'info',
      [NotificationType.TASK_ASSIGNED]:          'info',
      [NotificationType.ANNUAL_REPORT_DUE]:      'warning',
      [NotificationType.SYSTEM_ALERT]:           'neutral',
      [NotificationType.BILLING_DRAFTS_CREATED]: 'success',
      [NotificationType.BILLING_EXPORT_FAILED]:  'danger',
      [NotificationType.STUDY_STATUS_CHANGE]:    'info',
    };
    return severities[type] ?? 'neutral';
  }

  /** Marque une notification comme lue. */
  protected onMarkAsRead(notif: Notification): void {
    if (notif.read) return;
    this.notificationService.markAsRead(notif.id).subscribe({
      next: () => this.notificationService.markReadLocally(notif.id),
      error: () => {},
    });
  }

  /** Marque toutes les notifications comme lues. */
  protected onMarkAllAsRead(): void {
    this.notificationService.markAllAsRead().pipe(
      catchError(err => {
        this.toast.error(err.error?.detail ?? 'Impossible de marquer les notifications comme lues');
        return throwError(() => err);
      })
    ).subscribe(() => {
      this.notificationService.markAllReadLocally();
    });
  }

  /** Charge la page suivante de notifications. */
  protected loadMore(): void {
    this.currentPage++;
    this.isLoadingMore.set(true);
    this.notificationService.getMyNotifications(this.currentPage).subscribe({
      next: page => {
        this.notificationService.notifications.update(list => [...list, ...page.content]);
        this.hasMore.set(!page.last);
        this.isLoadingMore.set(false);
      },
      error: () => {
        this.isLoadingMore.set(false);
      },
    });
  }

  private loadNotifications(page: number): void {
    this.isLoading.set(true);
    this.notificationService.getMyNotifications(page).subscribe({
      next: pageResult => {
        this.notificationService.notifications.set(pageResult.content);
        const unread = pageResult.content.filter(n => !n.read).length;
        this.notificationService.unreadCount.set(unread);
        this.hasMore.set(!pageResult.last);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
      },
    });
  }
}
