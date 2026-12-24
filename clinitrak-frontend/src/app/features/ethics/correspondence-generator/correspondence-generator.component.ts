import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsSelect, GdsToastService,
} from '@gilmotech/design-system';
import { GtAlert, GtPageHeader, GtSpinner, GtTooltip } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { EthicsService } from '../../../core/services/ethics.service';
import {
  CorrespondenceGenerateRequest,
  CorrespondenceResponse,
  TemplateResponse,
} from '../../../core/models/ethics.model';

/**
 * Composant de génération et d'envoi de correspondances CE.
 *
 * <p>Interface en deux colonnes :
 * - Gauche : formulaire de génération d'une lettre à partir d'un modèle.
 * - Droite : liste des correspondances récentes pour une étude donnée,
 *   avec possibilité d'envoyer par email ou de télécharger le PDF.
 *
 * <p>La génération fait appel à {@link EthicsService#generateCorrespondence},
 * l'envoi à {@link EthicsService#sendCorrespondence},
 * et le téléchargement PDF à {@link EthicsService#downloadPdf}.
 */
@Component({
  selector: 'app-correspondence-generator',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsInput,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtAlert,
    GtPageHeader,
    GtSpinner,
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header
        heading="Correspondances"
        subtitle="Générez et envoyez des lettres CE depuis les modèles disponibles"
      />

      <!-- Layout 2 colonnes -->
      <div class="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">

        <!-- Colonne gauche : Génération -->
        <gds-card variant="outlined" padding="p-5" class="lg:col-span-2">
          <div class="flex flex-col gap-4">
            <h2 class="text-lg font-semibold text-ink">Générer une correspondance</h2>

            <gds-select
              label="Modèle de lettre"
              required
              [(ngModel)]="selectedTemplateCode"
              (ngModelChange)="onTemplateChange()"
              [options]="templateOptions()"
              optionLabel="label"
              optionValue="value"
              placeholder="Sélectionner un modèle"
            />

            <gds-input label="ID Étude" required [(ngModel)]="studyIdInput" placeholder="UUID de l'étude" />

            <gds-input
              label="Email destinataire"
              required
              type="email"
              [(ngModel)]="recipientEmail"
              placeholder="contact@exemple.com"
            />

            <gds-input label="Nom destinataire" required [(ngModel)]="recipientName" placeholder="Pr. Jean Dupont" />

            <gds-input label="ID Avis CE (optionnel)" [(ngModel)]="reviewIdInput" placeholder="UUID de l'avis CE" />

            <gds-button block [loading]="isGenerating()" [disabled]="!isFormValid() || isGenerating()" (click)="generateCorrespondence()">
              <gds-icon gdsIconLeading name="file-text" [size]="18" />
              Générer le document
            </gds-button>

            @if (selectedTemplate(); as tpl) {
              <gt-alert variant="info">
                <p class="text-xs font-medium">Sujet : {{ tpl.subject }}</p>
                <p class="text-xs mt-0.5">Langue : {{ tpl.language }}</p>
              </gt-alert>
            }
          </div>
        </gds-card>

        <!-- Colonne droite : Correspondances récentes -->
        <gds-card variant="outlined" padding="p-5" class="lg:col-span-3">
          <div class="flex flex-col gap-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-lg font-semibold text-ink">Correspondances récentes</h2>
              <div class="flex items-end gap-2">
                <gds-input
                  ariaLabel="ID Étude pour filtrer"
                  [(ngModel)]="studyIdFilter"
                  placeholder="ID Étude pour filtrer..."
                  size="sm"
                />
                <gds-button variant="secondary" size="sm" iconOnly ariaLabel="Rechercher" gtTooltip="Rechercher" (click)="loadCorrespondences()">
                  <gds-icon name="search" [size]="16" />
                </gds-button>
              </div>
            </div>

            @if (isLoadingCorrespondences()) {
              <div class="flex justify-center py-10">
                <gt-spinner />
              </div>
            }

            @if (!isLoadingCorrespondences() && correspondences().length === 0) {
              <div class="flex flex-col items-center gap-2 py-10 text-ink-faint">
                <gds-icon name="message-square" [size]="32" />
                <p class="text-sm">
                  @if (studyIdFilter) {
                    Aucune correspondance pour cette étude.
                  } @else {
                    Entrez un ID étude pour voir ses correspondances.
                  }
                </p>
              </div>
            }

            @if (!isLoadingCorrespondences() && correspondences().length > 0) {
              <gds-table
                [value]="correspondences()"
                [columns]="columns"
                dataKey="id"
                size="sm"
                paginator
                [rows]="10"
                [rowsPerPageOptions]="[10, 20, 50]"
                ariaLabel="Correspondances récentes"
                emptyMessage="Aucune correspondance."
                rowsPerPageLabel="Lignes par page"
                paginationLabel="Pagination"
                firstPageLabel="Première page"
                previousPageLabel="Page précédente"
                nextPageLabel="Page suivante"
                lastPageLabel="Dernière page"
                pageLinkLabel="Page {page}"
                currentPageReportTemplate="{first} – {last} sur {totalRecords}"
              >
                <ng-template gdsCell="subject" let-row="row">
                  <span class="block max-w-[150px] truncate text-sm" [title]="row.subject">{{ row.subject }}</span>
                </ng-template>
                <ng-template gdsCell="recipientName" let-row="row">
                  <span class="text-xs text-ink-soft">{{ row.recipientName }}</span>
                </ng-template>
                <ng-template gdsCell="generatedDate" let-row="row">
                  <span class="text-xs">{{ row.generatedDate | date:'dd/MM/yyyy' }}</span>
                </ng-template>
                <ng-template gdsCell="sent" let-row="row">
                  @if (row.sent) {
                    <gds-badge variant="success" dot>Envoyé</gds-badge>
                  } @else {
                    <gds-badge variant="neutral" dot>Non envoyé</gds-badge>
                  }
                </ng-template>
                <ng-template gdsCell="actions" let-row="row">
                  <div class="flex gap-1 justify-end">
                    @if (!row.sent) {
                      <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Envoyer par email" gtTooltip="Envoyer par email" (click)="sendCorrespondence(row)">
                        <gds-icon name="arrow-right" [size]="16" />
                      </gds-button>
                    }
                    <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Télécharger le PDF" gtTooltip="Télécharger le PDF" (click)="downloadPdf(row.id)">
                      <gds-icon name="file-text" [size]="16" />
                    </gds-button>
                  </div>
                </ng-template>
              </gds-table>
            }
          </div>
        </gds-card>

      </div>
    </div>
  `,
})
export class CorrespondenceGeneratorComponent implements OnInit {

  private readonly ethicsService = inject(EthicsService);
  private readonly toasts = inject(GdsToastService);

  // ─── État réactif ──────────────────────────────────────────
  /** Liste des modèles disponibles. */
  protected readonly templates = signal<TemplateResponse[]>([]);
  /** Options du dropdown modèles (dérivé de templates). */
  protected readonly templateOptions = signal<{ label: string; value: string }[]>([]);
  /** Modèle sélectionné complet. */
  protected readonly selectedTemplate = signal<TemplateResponse | null>(null);
  /** Liste des correspondances affichées. */
  protected readonly correspondences = signal<CorrespondenceResponse[]>([]);
  /** Indicateur de chargement des modèles. */
  protected readonly isLoadingTemplates = signal(false);
  /** Indicateur de génération en cours. */
  protected readonly isGenerating = signal(false);
  /** Indicateur de chargement des correspondances. */
  protected readonly isLoadingCorrespondences = signal(false);

  /** Colonnes du tableau des correspondances récentes. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'subject', header: 'Sujet' },
    { field: 'recipientName', header: 'Destinataire' },
    { field: 'generatedDate', header: 'Date' },
    { field: 'sent', header: 'Envoyé' },
    { field: 'actions', header: '', align: 'end' },
  ];

  // ─── Champs du formulaire de génération ──────────────────
  /** Code du modèle sélectionné. */
  protected selectedTemplateCode: string | null = null;
  /** ID de l'étude pour la génération. */
  protected studyIdInput = '';
  /** Email du destinataire. */
  protected recipientEmail = '';
  /** Nom du destinataire. */
  protected recipientName = '';
  /** ID de l'avis CE (optionnel). */
  protected reviewIdInput = '';
  /** Filtre ID étude pour la liste de droite. */
  protected studyIdFilter = '';

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadTemplates();
  }

  /** Charge les modèles de correspondance disponibles. */
  private loadTemplates(): void {
    this.isLoadingTemplates.set(true);
    this.ethicsService.getTemplates().subscribe({
      next: (list) => {
        this.templates.set(list);
        this.templateOptions.set(
          list.filter(t => t.isActive).map(t => ({
            label: `${t.templateName} (${t.language})`,
            value: t.templateCode,
          })),
        );
        this.isLoadingTemplates.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement modèles', err);
        this.isLoadingTemplates.set(false);
      },
    });
  }

  /**
   * Met à jour le modèle sélectionné lorsque la sélection change.
   * Appelé par ngModelChange sur le gds-select.
   */
  protected onTemplateChange(): void {
    const found = this.templates().find(t => t.templateCode === this.selectedTemplateCode) ?? null;
    this.selectedTemplate.set(found);
  }

  /**
   * Charge les correspondances pour l'ID étude saisi dans le filtre de droite.
   */
  protected loadCorrespondences(): void {
    if (!this.studyIdFilter.trim()) {
      this.correspondences.set([]);
      return;
    }
    this.isLoadingCorrespondences.set(true);
    this.ethicsService.getCorrespondenceByStudy(this.studyIdFilter.trim()).subscribe({
      next: (page) => {
        this.correspondences.set(page.content);
        this.isLoadingCorrespondences.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement correspondances', err);
        this.isLoadingCorrespondences.set(false);
      },
    });
  }

  /**
   * Génère une correspondance depuis le formulaire de gauche.
   * Recharge automatiquement la liste droite si l'étude correspond au filtre.
   */
  protected generateCorrespondence(): void {
    if (!this.isFormValid()) return;

    const request: CorrespondenceGenerateRequest = {
      studyId:        this.studyIdInput.trim(),
      templateCode:   this.selectedTemplateCode!,
      recipientEmail: this.recipientEmail.trim(),
      recipientName:  this.recipientName.trim(),
      reviewId:       this.reviewIdInput.trim() || undefined,
    };

    this.isGenerating.set(true);
    this.ethicsService.generateCorrespondence(request).subscribe({
      next: (correspondence) => {
        this.toasts.success('Correspondance générée.');
        this.isGenerating.set(false);
        // Mettre à jour la liste droite si même étude
        if (this.studyIdFilter.trim() === this.studyIdInput.trim()) {
          this.correspondences.update(list => [correspondence, ...list]);
        } else {
          this.studyIdFilter = this.studyIdInput.trim();
          this.loadCorrespondences();
        }
      },
      error: (err) => {
        console.error('Erreur génération correspondance', err);
        this.toasts.error('Impossible de générer la correspondance.');
        this.isGenerating.set(false);
      },
    });
  }

  /**
   * Envoie une correspondance déjà générée par email.
   *
   * @param correspondence correspondance à envoyer
   */
  protected sendCorrespondence(correspondence: CorrespondenceResponse): void {
    this.ethicsService.sendCorrespondence(correspondence.id).subscribe({
      next: (updated) => {
        this.correspondences.update(list =>
          list.map(c => c.id === updated.id ? updated : c),
        );
        this.toasts.success('Email envoyé à ' + updated.recipientEmail);
      },
      error: (err) => {
        console.error('Erreur envoi correspondance', err);
        this.toasts.error('Impossible d\'envoyer l\'email.');
      },
    });
  }

  /**
   * Télécharge le PDF d'une correspondance et déclenche le téléchargement navigateur.
   *
   * @param id identifiant UUID de la correspondance
   */
  protected downloadPdf(id: string): void {
    this.ethicsService.downloadPdf(id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `courrier-${id}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err) => {
        console.error('Erreur téléchargement PDF', err);
        this.toasts.error('Impossible de télécharger le PDF.');
      },
    });
  }

  /**
   * Vérifie que les champs obligatoires du formulaire de génération sont remplis.
   *
   * @returns vrai si le formulaire est valide
   */
  protected isFormValid(): boolean {
    return !!(
      this.selectedTemplateCode &&
      this.studyIdInput.trim() &&
      this.recipientEmail.trim() &&
      this.recipientName.trim()
    );
  }
}
