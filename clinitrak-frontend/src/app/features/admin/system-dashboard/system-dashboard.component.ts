import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { GdsBadge, GdsButton, GdsCard, GdsIcon, GdsScore } from '@gilmotech/design-system';
import { GtPageHeader, GtProgress, GtSpinner } from '@gilmotech/design-system/app';
import { AdminService } from '../../../core/services/admin.service';
import { SystemHealth } from '../../../core/models/admin.model';

/**
 * Tableau de bord système de l'administration CliniTrak.
 *
 * <p>Affiche l'état de santé de chaque service via un score global
 * et des cartes individuelles avec barre de progression par service.
 */
@Component({
  selector: 'app-system-dashboard',
  standalone: true,
  imports: [SlicePipe, GdsBadge, GdsButton, GdsCard, GdsIcon, GdsScore, GtPageHeader, GtProgress, GtSpinner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header
        heading="Tableau de bord système"
        [subtitle]="health()?.checkedAt
          ? 'Dernière vérification : ' + (health()!.checkedAt | slice:0:10) + ' à ' + (health()!.checkedAt | slice:11:19)
          : 'Chargement…'"
      >
        <gds-button variant="secondary" [loading]="isLoading()" (click)="loadHealth()">
          <gds-icon gdsIconLeading name="refresh-cw" [size]="18" />
          Actualiser
        </gds-button>
      </gt-page-header>

      @if (isLoading() && !health()) {
        <div class="flex flex-col items-center gap-3 py-16 text-ink-faint">
          <gt-spinner [size]="40" label="Vérification de l'état des services" />
          <p class="m-0">Vérification de l'état des services…</p>
        </div>
      } @else if (health()) {

        <!-- Score global -->
        <gds-card variant="outlined">
          <div class="flex flex-col items-center gap-4">
            <h2 class="m-0 text-lg font-semibold text-ink">État global du système</h2>
            <gds-score
              [value]="healthScore()"
              size="lg"
              label="Santé globale"
              poorLabel="À améliorer"
              fairLabel="Correct"
              goodLabel="Bon"
              valueTextTemplate="{value} sur 100, {tier}"
            />
            <gds-badge [variant]="health()!.status === 'UP' ? 'success' : 'danger'" dot>
              {{ health()!.status === 'UP' ? 'Tous les services opérationnels' : 'Dégradation détectée' }}
            </gds-badge>
          </div>
        </gds-card>

        <!-- Grille des services -->
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          @for (entry of serviceEntries(); track entry.name) {
            <gds-card variant="outlined">
              <div class="mb-3 flex items-center justify-between gap-2">
                <h3 class="m-0 text-base font-semibold capitalize text-ink">{{ entry.name }}</h3>
                <gds-badge [variant]="entry.status === 'UP' ? 'success' : 'danger'" dot>{{ entry.status }}</gds-badge>
              </div>
              <gt-progress [value]="entry.status === 'UP' ? 100 : 0" [label]="'Disponibilité du service ' + entry.name" />
              <p class="m-0 mt-2 text-xs text-ink-faint">
                @if (entry.status === 'UP') {
                  Service opérationnel
                } @else {
                  Service indisponible
                }
              </p>
            </gds-card>
          }
        </div>

      } @else {
        <div class="flex flex-col items-center gap-3 py-16 text-ink-faint">
          <gds-icon name="triangle-alert" [size]="40" />
          <p class="m-0">Impossible de récupérer l'état du système.</p>
          <gds-button (click)="loadHealth()">
            <gds-icon gdsIconLeading name="refresh-cw" [size]="18" />
            Réessayer
          </gds-button>
        </div>
      }

    </div>
  `,
})
export class SystemDashboardComponent implements OnInit {

  private readonly adminService = inject(AdminService);

  /** État de santé du système. */
  protected readonly health = signal<SystemHealth | null>(null);

  /** Indique si le chargement est en cours. */
  protected readonly isLoading = signal(false);

  /** Score global : 100 si UP, moyenne sinon. */
  protected readonly healthScore = computed(() => {
    const h = this.health();
    if (!h) return 0;
    if (h.status === 'UP') return 100;
    const services = Object.values(h.services);
    if (services.length === 0) return 0;
    const upCount = services.filter(s => s === 'UP').length;
    return Math.round((upCount / services.length) * 100);
  });

  /** Entrées des services formatées pour l'affichage. */
  protected readonly serviceEntries = computed(() => {
    const h = this.health();
    if (!h) return [];
    return Object.entries(h.services).map(([name, status]) => ({ name, status }));
  });

  /** Charge les données au démarrage. */
  ngOnInit(): void {
    this.loadHealth();
  }

  /**
   * Récupère l'état de santé depuis l'API.
   */
  protected loadHealth(): void {
    this.isLoading.set(true);
    this.adminService.getSystemHealth().subscribe({
      next: (h) => {
        this.health.set(h);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }
}
