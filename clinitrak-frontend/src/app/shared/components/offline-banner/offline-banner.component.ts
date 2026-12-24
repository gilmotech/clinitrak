import { Component, OnDestroy, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { GdsIcon } from '@gilmotech/design-system';
import { fromEvent, Subscription } from 'rxjs';

/**
 * Bannière d'alerte affichée en cas de perte de connexion réseau.
 *
 * <p>Utilise les événements natifs du navigateur {@code online} / {@code offline}
 * pour détecter l'état de la connectivité de manière réactive.
 *
 * <p>Se positionne en haut de la page en fixed pour rester visible quelle que
 * soit la position de scroll.
 */
@Component({
  selector: 'app-offline-banner',
  standalone: true,
  imports: [GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (!isOnline()) {
      <div
        role="alert"
        aria-live="assertive"
        class="fixed top-0 left-0 right-0 z-[9999]
               bg-danger text-white text-center py-2 text-sm
               flex items-center justify-center gap-2 shadow-lg"
      >
        <gds-icon name="triangle-alert" [size]="16" aria-hidden="true" />
        <span>
          Connexion internet perdue — certaines fonctionnalités peuvent etre indisponibles
        </span>
      </div>
    }
  `,
})
export class OfflineBannerComponent implements OnInit, OnDestroy {

  /** Signal réactif reflétant l'état de connexion du navigateur. */
  protected readonly isOnline = signal(navigator.onLine);

  private readonly subscriptions = new Subscription();

  /** Abonne aux événements natifs online/offline. */
  ngOnInit(): void {
    this.subscriptions.add(
      fromEvent(window, 'online').subscribe(() => this.isOnline.set(true))
    );
    this.subscriptions.add(
      fromEvent(window, 'offline').subscribe(() => this.isOnline.set(false))
    );
  }

  /** Nettoie les abonnements aux événements. */
  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }
}
