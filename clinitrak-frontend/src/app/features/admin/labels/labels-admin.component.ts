import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { LabelService } from '../../../core/labels/labels.service';
import { LabelsApiService } from '../../../core/labels/labels-api.service';
import { registerBillingLabels } from '../../../core/labels/billing.labels';
import { registerCtcLabels } from '../../../core/labels/ctc.labels';
import { registerPharmacyLabels } from '../../../core/labels/pharmacy.labels';
import { registerEthicsLabels } from '../../../core/labels/ethics.labels';
import { registerStudyLabels } from '../../../core/labels/study.labels';
import { registerDocumentLabels } from '../../../core/labels/document.labels';

/** Longueur maximale d'un libellé (identique au serveur). */
export const MAX_LABEL_LENGTH = 80;

/** Une ligne de l'écran : clé stable, texte par défaut, texte choisi (vide = défaut). */
export interface LabelRow {
  key: string;
  group: string;
  defaultText: string;
  custom: string;
}

/**
 * Renommage des libellés des écrans par l'établissement. Seuls les libellés des modules déjà migrés vers le service central
 * sont proposés (facturation, contrats financiers du CTC, pharmacie, comité d'éthique, études et documents pour l'instant). Un libellé vide ou identique au défaut n'est pas enregistré. Le serveur
 * revalide la forme ; aucune mention légale n'est concernée (PDF, e-mails et exports gardent leurs textes).
 */
@Component({
  selector: 'app-labels-admin',
  standalone: true,
  imports: [FormsModule, ButtonModule],
  template: `
    <div class="tw-p-6 tw-space-y-4 tw-max-w-4xl">
      <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Libellés des écrans</h2>
      <p class="tw-text-sm tw-text-gray-600">
        Renommez les champs affichés à l’écran pour votre établissement (ex. « Client » → « Sponsor »). Laissez vide pour garder le texte par défaut.
        Les factures PDF, les e-mails et les exports comptables ne changent pas.
      </p>
      @if (message()) {
        <div class="tw-p-3 tw-rounded-lg tw-text-sm" [class]="isError() ? 'tw-bg-red-50 tw-text-red-700' : 'tw-bg-green-50 tw-text-green-700'">{{ message() }}</div>
      }
      @for (g of groups(); track g) {
        <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-2">
          <h3 class="tw-font-semibold tw-text-gray-700">{{ groupTitle(g) }}</h3>
          @for (r of rowsOf(g); track r.key) {
            <div class="tw-grid tw-grid-cols-3 tw-gap-3 tw-items-center tw-text-sm">
              <span class="tw-text-gray-600">{{ r.defaultText }}</span>
              <input class="tw-col-span-2 tw-border tw-rounded tw-p-2" [maxLength]="maxLength" [placeholder]="r.defaultText"
                     [(ngModel)]="r.custom" [attr.aria-label]="'Libellé pour ' + r.defaultText" />
            </div>
          }
        </section>
      }
      <div class="tw-flex tw-gap-2 tw-justify-end">
        <p-button label="Tout rétablir" severity="secondary" [outlined]="true" [disabled]="busy()" (onClick)="resetAll()" />
        <p-button label="Enregistrer" icon="pi pi-save" [disabled]="busy()" (onClick)="save()" />
      </div>
    </div>
  `,
})
export class LabelsAdminComponent implements OnInit {
  private readonly billingLabels = registerBillingLabels();
  private readonly ctcLabels = registerCtcLabels();
  private readonly pharmacyLabels = registerPharmacyLabels();
  private readonly ethicsLabels = registerEthicsLabels();
  private readonly studyLabels = registerStudyLabels();
  private readonly documentLabels = registerDocumentLabels();
  private readonly api = inject(LabelsApiService);
  private readonly service = inject(LabelService);

  readonly maxLength = MAX_LABEL_LENGTH;
  readonly rows = signal<LabelRow[]>([]);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly isError = signal(false);
  /** Modules proposés, dans l'ordre d'affichage. */
  readonly groups = computed(() => [...new Set(this.rows().map(r => r.group))]);

  /** Construit les lignes depuis les défauts connus et les personnalisations en vigueur. */
  ngOnInit(): void {
    this.rebuild();
  }

  /** @param group préfixe de module @returns son titre affiché */
  groupTitle(group: string): string {
    return GROUP_TITLES[group] ?? group;
  }

  /** @param group préfixe de module @returns les lignes de ce module */
  rowsOf(group: string): LabelRow[] {
    return this.rows().filter(r => r.group === group);
  }

  /** @returns les personnalisations à enregistrer : non vides, différentes du défaut, rognées */
  pending(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const r of this.rows()) {
      const text = r.custom.trim();
      if (text && text !== r.defaultText) {
        out[r.key] = text;
      }
    }
    return out;
  }

  /** Enregistre les personnalisations (remplacement complet). */
  save(): void {
    this.submit(this.pending(), 'Libellés enregistrés');
  }

  /** Supprime toute personnalisation après confirmation. */
  resetAll(): void {
    if (!window.confirm('Rétablir tous les libellés par défaut ?')) {
      return;
    }
    this.submit({}, 'Libellés par défaut rétablis');
  }

  private submit(overrides: Record<string, string>, okMessage: string): void {
    this.busy.set(true);
    this.api.save(overrides).subscribe({
      next: () => {
        this.busy.set(false);
        this.rebuild();
        this.show(okMessage, false);
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.show(e.error?.detail ?? 'Enregistrement impossible', true);
      },
    });
  }

  private rebuild(): void {
    const custom = this.service.currentOverrides();
    this.rows.set(this.service.defaultEntries().map(([key, defaultText]) => ({
      key, group: key.split('.')[0], defaultText, custom: custom[key] ?? '',
    })));
  }

  private show(text: string, error: boolean): void {
    this.message.set(text);
    this.isError.set(error);
  }
}

/** Titres affichés des modules (préfixe de clé). */
const GROUP_TITLES: Record<string, string> = { billing: 'Facturation', ctc: 'Contrats financiers (CTC)', pharmacy: 'Pharmacie', ethics: 'Comité d’éthique', study: 'Études cliniques', document: 'Documents' };
