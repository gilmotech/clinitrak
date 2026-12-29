import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GdsBadge, GdsCard, GdsIcon, GdsIconName } from '@gilmotech/design-system';
import { GtPageHeader, GtSkeleton } from '@gilmotech/design-system/app';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { ALERT_TYPE_SEVERITY, PharmacyDashboard } from '../../../core/models/pharmacy.model';

/** Raccourci vers un sous-module de la pharmacie. */
interface QuickLink {
  route: string;
  label: string;
  icon: GdsIconName;
  danger?: boolean;
}

/**
 * Composant tableau de bord du module Pharmacie.
 *
 * <p>Affiche les 6 KPIs principaux (médicaments, stocks disponibles, stocks faibles,
 * péremptions J-30, dispensations, levées d'aveugle ouvertes) ainsi que les alertes
 * urgentes et des liens rapides vers les sous-modules.
 *
 * <p>Les données sont chargées via {@link PharmacyService#getDashboard} au init.
 */
@Component({
  selector: 'app-pharmacy-dashboard',
  standalone: true,
  imports: [RouterLink, GdsBadge, GdsCard, GdsIcon, GtPageHeader, GtSkeleton],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Pharmacie" subtitle="Gestion des médicaments expérimentaux" />

      <!-- KPIs -->
      <div class="grid grid-cols-2 gap-4 lg:grid-cols-3" [attr.aria-busy]="isLoading()">
        @if (isLoading()) {
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <gds-card variant="outlined" padding="p-4">
              <gt-skeleton width="50%" height="0.875rem" />
              <div class="mt-3"><gt-skeleton width="30%" height="2rem" /></div>
            </gds-card>
          }
        } @else if (dashboard(); as d) {
          <gds-card variant="outlined" padding="p-4">
            <p class="m-0 text-sm text-ink-soft">Médicaments</p>
            <p class="m-0 mt-1 text-3xl font-bold text-accent-blue">{{ d.totalDrugs }}</p>
          </gds-card>

          <gds-card variant="outlined" padding="p-4">
            <p class="m-0 text-sm text-ink-soft">Stocks disponibles</p>
            <p class="m-0 mt-1 text-3xl font-bold text-accent-green">{{ d.availableStocks }}</p>
          </gds-card>

          <div class="rounded-card" [class]="d.lowStockCount > 0 ? 'ring-2 ring-accent-red' : ''">
          <gds-card variant="outlined" padding="p-4" class="h-full">
            <p class="m-0 text-sm text-ink-soft">Stocks faibles</p>
            <p class="m-0 mt-1 text-3xl font-bold" [class]="d.lowStockCount > 0 ? 'text-accent-red' : 'text-ink'">
              {{ d.lowStockCount }}
            </p>
            @if (d.lowStockCount > 0) {
              <p class="m-0 mt-1 text-xs font-medium text-accent-red">À réapprovisionner</p>
            }
          </gds-card>
          </div>

          <gds-card variant="outlined" padding="p-4">
            <p class="m-0 text-sm text-ink-soft">Péremptions J-30</p>
            <p class="m-0 mt-1 text-3xl font-bold text-accent-amber">{{ d.expiringIn30Days }}</p>
          </gds-card>

          <gds-card variant="outlined" padding="p-4">
            <p class="m-0 text-sm text-ink-soft">Dispensations</p>
            <p class="m-0 mt-1 text-3xl font-bold text-ink">{{ d.pendingDispensations }}</p>
          </gds-card>

          <div class="rounded-card" [class]="d.openUnblindings > 0 ? 'ring-2 ring-accent-amber' : ''">
            <gds-card variant="outlined" padding="p-4" class="h-full">
              <p class="m-0 text-sm text-ink-soft">Levées d'aveugle</p>
              <p class="m-0 mt-1 text-3xl font-bold text-accent-amber">{{ d.openUnblindings }}</p>
            </gds-card>
          </div>
        }
      </div>

      <!-- Alertes urgentes -->
      @if (dashboard()?.urgentAlerts?.length) {
        <section aria-labelledby="urgent-alerts-title">
          <div class="rounded-card ring-2 ring-accent-red">
          <gds-card variant="outlined" padding="p-5">
            <h2 id="urgent-alerts-title" class="m-0 mb-3 text-lg font-semibold text-ink">Alertes urgentes</h2>
            <ul class="m-0 flex list-none flex-col gap-2 p-0">
              @for (alert of dashboard()!.urgentAlerts; track alert.drugName) {
                <li class="flex items-center gap-3 rounded-control border border-border bg-accent-red-soft p-3">
                  <gds-icon name="triangle-alert" [size]="20" class="shrink-0 text-accent-red" aria-hidden="true" />
                  <div class="min-w-0 flex-1">
                    <p class="m-0 text-sm font-medium text-ink">{{ alert.drugName }}</p>
                    <p class="m-0 text-xs text-ink-soft">{{ alert.detail }}</p>
                  </div>
                  <gds-badge [variant]="alertVariant[alert.type]">{{ alert.typeLabel }}</gds-badge>
                </li>
              }
            </ul>
          </gds-card>
          </div>
        </section>
      }

      <!-- Liens rapides -->
      <nav aria-label="Raccourcis pharmacie" class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        @for (link of quickLinks; track link.route) {
          <a [routerLink]="link.route" class="no-underline">
            <gds-card variant="outlined" padding="p-4" [interactive]="true" class="h-full">
              <div class="flex flex-col items-center gap-2 text-center">
                <gds-icon [name]="link.icon" [size]="28" [class]="link.danger ? 'text-accent-red' : 'text-brand-700'" aria-hidden="true" />
                <span class="text-sm font-medium text-ink">{{ link.label }}</span>
              </div>
            </gds-card>
          </a>
        }
      </nav>

    </div>
  `,
})
export class PharmacyDashboardComponent implements OnInit {

  /** Variante de badge par type d'alerte. */
  protected readonly alertVariant = ALERT_TYPE_SEVERITY;

  /** Raccourcis vers les sous-modules. */
  protected readonly quickLinks: QuickLink[] = [
    { route: '/pharmacy/drugs',         label: 'Médicaments',       icon: 'list' },
    { route: '/pharmacy/stocks',        label: 'Stocks',            icon: 'package' },
    { route: '/pharmacy/dispensations', label: 'Dispensations',     icon: 'arrow-right' },
    { route: '/pharmacy/alerts',        label: 'Alertes',           icon: 'bell' },
    { route: '/pharmacy/emergency',     label: "Levée d'aveugle",   icon: 'lock', danger: true },
    { route: '/pharmacy/receive',       label: 'Réception de stock', icon: 'package-plus' },
    { route: '/pharmacy/reports',       label: 'Rapports',          icon: 'file-text' },
  ];

  private readonly pharmacyService = inject(PharmacyService);

  /** Indicateur de chargement en cours. */
  protected readonly isLoading = signal(false);

  /** Données agrégées du dashboard pharmacie, null pendant le chargement. */
  protected readonly dashboard = signal<PharmacyDashboard | null>(null);

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadDashboard();
  }

  /**
   * Charge les données agrégées du tableau de bord depuis l'API.
   */
  private loadDashboard(): void {
    this.isLoading.set(true);
    this.pharmacyService.getDashboard().subscribe({
      next: d => {
        this.dashboard.set(d);
        this.isLoading.set(false);
      },
      error: err => {
        console.error('Erreur chargement dashboard pharmacie', err);
        this.isLoading.set(false);
      },
    });
  }
}
