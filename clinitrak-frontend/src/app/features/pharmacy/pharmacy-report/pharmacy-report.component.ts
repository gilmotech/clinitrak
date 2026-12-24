import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { GdsButton, GdsCard, GdsIcon, GdsToastService } from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { PharmacyService } from '../../../core/services/pharmacy.service';

/**
 * Composant de génération et téléchargement des rapports pharmacie.
 *
 * <p>Expose actuellement le téléchargement du rapport PDF d'inventaire complet.
 * Le fichier est généré côté serveur par le pharmacy-service et renvoyé
 * en tant que blob binaire.
 *
 * <p>Le téléchargement s'effectue via une ancre dynamique injectée dans le DOM,
 * conformément à la pratique standard Angular pour les téléchargements de fichiers.
 */
@Component({
  selector: 'app-pharmacy-report',
  standalone: true,
  imports: [GdsButton, GdsCard, GdsIcon, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex max-w-2xl flex-col gap-6">

      <gt-page-header
        heading="Rapports pharmacie"
        subtitle="Génération et téléchargement des rapports réglementaires"
      />

      <!-- Rapport d'inventaire -->
      <gds-card variant="outlined" padding="p-5">
        <div class="flex flex-col gap-4">
          <div class="flex items-start gap-4">
            <gds-icon name="file-text" [size]="36" class="mt-1 shrink-0 text-accent-red" aria-hidden="true" />
            <div>
              <h2 class="m-0 text-lg font-semibold text-ink">Rapport d'inventaire pharmacie</h2>
              <p class="m-0 mt-1 text-sm text-ink-soft">
                Contient tous les stocks actifs avec médicament, étude, lot, quantité,
                emplacement, péremption et statut. Conforme aux exigences GCP.
              </p>
              <p class="m-0 mt-2 text-xs text-ink-faint">
                Format : PDF — Généré à la demande avec horodatage
              </p>
            </div>
          </div>

          <gds-button class="w-full" [loading]="isGenerating()" (click)="downloadReport()">
            <gds-icon gdsIconLeading name="file-text" [size]="18" />
            {{ isGenerating() ? 'Génération en cours…' : 'Télécharger le rapport PDF' }}
          </gds-button>
        </div>
      </gds-card>

      <!-- Autres rapports (à venir) -->
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <gds-card variant="subtle" padding="p-4">
          <div class="flex items-center gap-3">
            <gds-icon name="table" [size]="24" class="text-ink-faint" aria-hidden="true" />
            <div>
              <p class="m-0 font-medium text-ink-soft">Export dispensations</p>
              <p class="m-0 text-xs text-ink-faint">Disponible prochainement</p>
            </div>
          </div>
        </gds-card>

        <gds-card variant="subtle" padding="p-4">
          <div class="flex items-center gap-3">
            <gds-icon name="lock" [size]="24" class="text-ink-faint" aria-hidden="true" />
            <div>
              <p class="m-0 font-medium text-ink-soft">Rapport levées d'aveugle</p>
              <p class="m-0 text-xs text-ink-faint">Disponible prochainement</p>
            </div>
          </div>
        </gds-card>
      </div>

    </div>
  `,
})
export class PharmacyReportComponent {

  private readonly pharmacyService = inject(PharmacyService);
  private readonly toast = inject(GdsToastService);

  /** Indicateur de génération du rapport en cours. */
  protected readonly isGenerating = signal(false);

  /**
   * Télécharge le rapport PDF d'inventaire pharmacie.
   *
   * <p>Crée une URL objet à partir du blob reçu, déclenche le téléchargement
   * via une ancre dynamique, puis libère l'URL objet.
   */
  protected downloadReport(): void {
    this.isGenerating.set(true);
    this.pharmacyService.downloadInventoryReport().subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `inventaire-pharmacie-${new Date().toISOString().slice(0, 10)}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.isGenerating.set(false);
        this.toast.success('Rapport d\'inventaire téléchargé.');
      },
      error: err => {
        console.error('Erreur génération rapport', err);
        this.toast.error('Impossible de générer le rapport.');
        this.isGenerating.set(false);
      },
    });
  }
}
