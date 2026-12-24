import { Component, inject, OnDestroy, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { OverlayPanelModule } from 'primeng/overlaypanel';
import { BadgeModule } from 'primeng/badge';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { MessageService } from 'primeng/api';
import { catchError, throwError } from 'rxjs';
import { NotificationService } from '../../../core/services/notification.service';
import { Notification } from '../../../core/models/notification.model';

/**
 * Panneau de notifications accessible depuis la topbar.
 *
 * <p>Affiche les notifications de l'utilisateur dans un OverlayPanel PrimeNG.
 * Se connecte au flux SSE au démarrage et se déconnecte à la destruction.
 */
@Component({
  selector: 'app-notification-panel',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ButtonModule,
    OverlayPanelModule,
    BadgeModule,
    ProgressSpinnerModule,
    DatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <!-- Bouton cloche avec badge -->
    <div class="relative">
      <button
        (click)="panel.toggle($event)"
        class="relative p-2 text-gray-500 hover:text-gray-700
               hover:bg-gray-100 rounded-lg transition-colors flex items-center justify-center"
        title="Notifications"
      >
        <i class="pi pi-bell text-lg"></i>
        @if (notificationService.unreadCount() > 0) {
          <span class="absolute top-0.5 right-0.5 min-w-[18px] h-[18px]
                       bg-red-500 text-white text-xs font-bold
                       rounded-full flex items-center justify-center px-1">
            {{ notificationService.unreadCount() > 99 ? '99+' : notificationService.unreadCount() }}
          </span>
        }
      </button>
    </div>

    <!-- OverlayPanel des notifications -->
    <p-overlayPanel #panel styleClass="w-96 !p-0">
      <!-- En-tête -->
      <div class="flex justify-between items-center px-4 py-3 border-b border-gray-100">
        <h3 class="font-semibold text-gray-800 text-base">Notifications</h3>
        @if (notificationService.unreadCount() > 0) {
          <button
            (click)="onMarkAllAsRead()"
            class="text-xs text-blue-600 hover:text-blue-800 font-medium transition-colors"
          >
            Tout marquer comme lu
          </button>
        }
      </div>

      <!-- Liste des notifications -->
      <div class="max-h-96 overflow-y-auto">
        @if (isLoading()) {
          <div class="flex justify-center py-8">
            <p-progressSpinner styleClass="w-8 h-8" />
          </div>
        } @else if (notificationService.notifications().length === 0) {
          <div class="text-center py-10 px-4">
            <i class="pi pi-bell-slash text-3xl text-gray-300 mb-2 block"></i>
            <p class="text-sm text-gray-400">Aucune notification</p>
          </div>
        } @else {
          @for (notif of notificationService.notifications(); track notif.id) {
            <div
              class="flex items-start gap-3 px-4 py-3 cursor-pointer
                     border-b border-gray-50 transition-colors
                     hover:bg-gray-50"
              [class.bg-blue-50]="!notif.read"
              (click)="onMarkAsRead(notif)"
            >
              <!-- Icône colorée selon le type -->
              <div class="flex-shrink-0 mt-0.5">
                <i [class]="getIcon(notif) + ' text-base'"></i>
              </div>

              <!-- Contenu -->
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-gray-800 leading-snug">
                  {{ notif.subject }}
                </p>
                <p class="text-xs text-gray-500 mt-0.5 line-clamp-2">
                  {{ notif.message }}
                </p>
                <p class="text-xs text-gray-400 mt-1">
                  {{ notif.createdAt | date:'dd/MM/yy HH:mm' }}
                </p>
              </div>

              <!-- Point non-lu -->
              @if (!notif.read) {
                <div class="flex-shrink-0 w-2 h-2 rounded-full bg-blue-500 mt-2"></div>
              }
            </div>
          }
        }
      </div>

      <!-- Pied de panneau -->
      <div class="border-t border-gray-100 px-4 py-2.5 text-center">
        <a
          routerLink="/notifications"
          class="text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors"
          (click)="panel.hide()"
        >
          Voir toutes les notifications
        </a>
      </div>
    </p-overlayPanel>
  `,
})
export class NotificationPanelComponent implements OnInit, OnDestroy {

  protected readonly notificationService = inject(NotificationService);
  private readonly messageService = inject(MessageService);

  /** Indicateur de chargement initial des notifications. */
  protected readonly isLoading = signal(false);

  /** Charge les notifications initiales et ouvre le flux SSE si active. */
  ngOnInit(): void {
    this.loadNotifications();
    this.notificationService.connectToStream();
  }

  /** Ferme le flux SSE à la destruction du composant. */
  ngOnDestroy(): void {
    this.notificationService.closeStream();
  }

  /**
   * Retourne la classe d'icône avec couleur pour un type de notification.
   *
   * @param notif Notification à afficher
   * @returns Classes CSS combinées (icône + couleur)
   */
  protected getIcon(notif: Notification): string {
    return `${this.notificationService.getIconForType(notif.type)} ${this.notificationService.getColorForType(notif.type)}`;
  }

  /** Marque une notification individuelle comme lue. */
  protected onMarkAsRead(notif: Notification): void {
    if (notif.read) return;
    this.notificationService.markAsRead(notif.id).pipe(
      catchError(err => {
        this.messageService.add({
          severity: 'warn',
          summary: 'Attention',
          detail: 'Impossible de marquer la notification comme lue',
        });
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
        this.messageService.add({
          severity: 'warn',
          summary: 'Attention',
          detail: 'Impossible de marquer toutes les notifications comme lues',
        });
        return throwError(() => err);
      })
    ).subscribe(() => {
      this.notificationService.markAllReadLocally();
    });
  }

  /** Charge la premiere page de notifications depuis le backend. */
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
