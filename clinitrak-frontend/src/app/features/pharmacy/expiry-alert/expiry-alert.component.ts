import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { GdsBadge, GdsBadgeVariant, GdsCard, GdsIcon, GdsIconName } from '@gilmotech/design-system';
import { GtPageHeader, GtSkeleton } from '@gilmotech/design-system/app';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import {
  ALERT_TYPE_SEVERITY,
  AlertType,
  PharmacyAlert,
  PharmacyAlertsResponse,
} from '../../../core/models/pharmacy.model';

/** Présentation d'une section d'alertes (titre, icône, variante de badge). */
interface AlertSection {
  type: AlertType;
  title: string;
  icon: GdsIconName;
  variant: GdsBadgeVariant;
  /** Classes de la carte (bordure et fond sémantiques). */
  box: string;
  /** Classe de couleur de l'icône et du détail. */
  tone: string;
}

/**
 * Composant affichage des alertes pharmacie actives.
 *
 * <p>Charge les alertes via {@link PharmacyService#getAlerts} au init et les
 * regroupe par type à l'aide d'un computed signal.
 *
 * <p>Les sections sont affichées par ordre de criticité :
 * <ol>
 *   <li>Péremptions dans 7 jours (danger)</li>
 *   <li>Péremptions dans 30 jours (avertissement)</li>
 *   <li>Stocks faibles (avertissement)</li>
 *   <li>Articles en quarantaine (info)</li>
 * </ol>
 */
@Component({
  selector: 'app-expiry-alert',
  standalone: true,
  imports: [SlicePipe, GdsBadge, GdsCard, GdsIcon, GtPageHeader, GtSkeleton],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Alertes pharmacie" [subtitle]="subtitle()" />

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="flex flex-col gap-4" aria-busy="true">
          <gt-skeleton height="5rem" />
          <gt-skeleton height="5rem" />
        </div>
      }

      <!-- Aucune alerte -->
      @if (!isLoading() && !alertsResponse()?.alerts?.length) {
        <gds-card variant="subtle" padding="p-10">
          <div class="flex flex-col items-center gap-2 text-center">
            <gds-icon name="check-circle" [size]="40" class="text-success" aria-hidden="true" />
            <p class="m-0 text-lg font-medium text-ink">Aucune alerte active</p>
            <p class="m-0 text-sm text-ink-soft">Tous les stocks sont dans les limites normales.</p>
          </div>
        </gds-card>
      }

      <!-- Sections par criticité -->
      @for (section of sections; track section.type) {
        @if (alertsByType()[section.type].length) {
          <section [attr.aria-labelledby]="'alerts-' + section.type">
            <div class="rounded-card" [class]="section.box">
            <gds-card variant="outlined" padding="p-5">
              <div class="mb-3 flex items-center gap-2">
                <gds-icon [name]="section.icon" [size]="20" [class]="section.tone" aria-hidden="true" />
                <h2 [id]="'alerts-' + section.type" class="m-0 text-lg font-semibold text-ink">{{ section.title }}</h2>
                <gds-badge [variant]="section.variant">{{ alertsByType()[section.type].length }}</gds-badge>
              </div>
              <ul class="m-0 flex list-none flex-col divide-y divide-border p-0">
                @for (alert of alertsByType()[section.type]; track alert.drugName) {
                  <li class="flex items-center justify-between gap-3 py-2">
                    <div>
                      <span class="text-sm font-medium text-ink">{{ alert.drugName }}</span>
                      <span class="ml-2 text-xs text-ink-soft">— {{ alert.studyId | slice:0:8 }}…</span>
                    </div>
                    <span class="text-sm font-medium" [class]="section.tone">{{ alert.detail }}</span>
                  </li>
                }
              </ul>
            </gds-card>
            </div>
          </section>
        }
      }

    </div>
  `,
})
export class ExpiryAlertComponent implements OnInit {

  private readonly pharmacyService = inject(PharmacyService);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Réponse brute de l'API alertes. */
  protected readonly alertsResponse = signal<PharmacyAlertsResponse | null>(null);

  /** Sections affichées, par ordre de criticité décroissante. */
  protected readonly sections: AlertSection[] = [
    { type: AlertType.EXPIRY_7,   title: 'Péremptions dans 7 jours',  icon: 'triangle-alert', variant: ALERT_TYPE_SEVERITY[AlertType.EXPIRY_7],   box: 'ring-2 ring-accent-red',   tone: 'text-accent-red' },
    { type: AlertType.EXPIRY_30,  title: 'Péremptions dans 30 jours', icon: 'clock',          variant: ALERT_TYPE_SEVERITY[AlertType.EXPIRY_30],  box: 'ring-2 ring-accent-amber', tone: 'text-accent-amber' },
    { type: AlertType.LOW_STOCK,  title: 'Stocks faibles',            icon: 'chart-bar',      variant: ALERT_TYPE_SEVERITY[AlertType.LOW_STOCK],  box: 'ring-2 ring-accent-amber', tone: 'text-accent-amber' },
    { type: AlertType.QUARANTINE, title: 'Articles en quarantaine',   icon: 'info',           variant: ALERT_TYPE_SEVERITY[AlertType.QUARANTINE], box: 'ring-2 ring-accent-blue',  tone: 'text-accent-blue' },
  ];

  /** Sous-titre de l'en-tête : nombre d'alertes et d'alertes critiques. */
  protected readonly subtitle = computed(() => {
    const r = this.alertsResponse();
    if (!r) return '';
    const critical = r.criticalCount > 0 ? ` — ${r.criticalCount} critique(s)` : '';
    return `${r.alerts.length} alerte(s) active(s)${critical}`;
  });

  /**
   * Alertes groupées par type (EXPIRY_7, EXPIRY_30, LOW_STOCK, QUARANTINE).
   */
  protected readonly alertsByType = computed<Record<AlertType, PharmacyAlert[]>>(() => {
    const a = this.alertsResponse();
    if (!a) {
      return {
        [AlertType.EXPIRY_7]:   [],
        [AlertType.EXPIRY_30]:  [],
        [AlertType.LOW_STOCK]:  [],
        [AlertType.QUARANTINE]: [],
      };
    }
    return {
      [AlertType.EXPIRY_7]:   a.alerts.filter(x => x.type === AlertType.EXPIRY_7),
      [AlertType.EXPIRY_30]:  a.alerts.filter(x => x.type === AlertType.EXPIRY_30),
      [AlertType.LOW_STOCK]:  a.alerts.filter(x => x.type === AlertType.LOW_STOCK),
      [AlertType.QUARANTINE]: a.alerts.filter(x => x.type === AlertType.QUARANTINE),
    };
  });

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadAlerts();
  }

  /**
   * Charge les alertes pharmacie actives depuis l'API.
   */
  private loadAlerts(): void {
    this.isLoading.set(true);
    this.pharmacyService.getAlerts().subscribe({
      next: response => {
        this.alertsResponse.set(response);
        this.isLoading.set(false);
      },
      error: err => {
        console.error('Erreur chargement alertes', err);
        this.isLoading.set(false);
      },
    });
  }
}
