import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GdsCheckbox, GdsInput, GdsInputNumber, GdsMultiSelect, GdsSelect, GdsTextarea } from '@gilmotech/design-system';
import { CustomFieldsApiService } from '../../../core/custom-fields/custom-fields-api.service';
import { CustomFieldValues, FieldDefinition } from '../../../core/custom-fields/custom-fields.model';
import { isEmptyValue, validateFieldValue } from '../../../core/custom-fields/custom-fields.validation';
import { currentUser } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';

/**
 * Champs configurables d'un objet, générés depuis les définitions du tenant : une seule balise à placer dans n'importe quel
 * formulaire ou fiche, quel que soit le module.
 *
 * <pre>
 * &lt;app-dynamic-fields objectType="STUDY" [(values)]="customFields" (validChange)="customValid = $event" /&gt;
 * &lt;app-dynamic-fields objectType="STUDY" [values]="study.customFields" [readonly]="true" /&gt;
 * </pre>
 *
 * <p>Seuls les champs <b>ajoutés</b> et actifs sont affichés (les champs natifs ont déjà leur place dans le formulaire). Le
 * serveur filtre déjà par droit de lecture ; la restriction d'écriture est répercutée ici pour guider la saisie, mais c'est le
 * serveur qui décide. Rien n'est affiché tant qu'il n'y a aucun champ, et une erreur de chargement n'empêche pas d'enregistrer
 * l'objet (le serveur reste le garde-fou).
 */
@Component({
  selector: 'app-dynamic-fields',
  standalone: true,
  imports: [FormsModule, GdsInput, GdsInputNumber, GdsTextarea, GdsCheckbox, GdsSelect, GdsMultiSelect],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (fields().length > 0) {
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        @for (f of fields(); track f.fieldKey) {
          <div [class]="f.type === 'LONG_TEXT' || f.type === 'MULTI_SELECT' ? 'md:col-span-2' : ''">
            @if (readonly() || !writable(f)) {
              <p class="m-0 text-sm font-medium text-ink">{{ f.label }}</p>
              <p class="m-0 py-1 text-sm text-ink-soft" [attr.data-field]="f.fieldKey">{{ display(f) }}</p>
            } @else {
              @switch (f.type) {
                @case ('LONG_TEXT') {
                  <gds-textarea [label]="f.label" [required]="f.required" [hint]="f.helpText ?? ''" [error]="errors()[f.fieldKey] ?? ''"
                                [rows]="3" [ngModel]="text(f)" [ngModelOptions]="{ standalone: true }" (ngModelChange)="set(f, $event)" />
                }
                @case ('NUMBER') {
                  <gds-input-number [label]="f.label" [required]="f.required" [hint]="f.helpText ?? ''" [error]="errors()[f.fieldKey] ?? ''"
                                    locale="fr-FR" [ngModel]="numberValue(f)" [ngModelOptions]="{ standalone: true }" (ngModelChange)="setNumber(f, $event)" />
                }
                @case ('DATE') {
                  <gds-input type="date" [label]="f.label" [required]="f.required" [hint]="f.helpText ?? ''" [error]="errors()[f.fieldKey] ?? ''"
                             [ngModel]="text(f)" [ngModelOptions]="{ standalone: true }" (ngModelChange)="set(f, $event)" />
                }
                @case ('BOOLEAN') {
                  <gds-checkbox [label]="f.label" [ngModel]="values()[f.fieldKey] === true" [ngModelOptions]="{ standalone: true }"
                                (ngModelChange)="set(f, $event)" />
                  @if (f.helpText) { <p class="m-0 text-xs text-ink-faint">{{ f.helpText }}</p> }
                }
                @case ('SELECT') {
                  <gds-select [label]="f.label" [required]="f.required" [hint]="f.helpText ?? ''" [error]="errors()[f.fieldKey] ?? ''"
                              [options]="f.choices ?? []" placeholder="—" clearable clearLabel="Effacer"
                              [ngModel]="text(f) || null" [ngModelOptions]="{ standalone: true }" (ngModelChange)="set(f, $event)" />
                }
                @case ('MULTI_SELECT') {
                  <gds-multi-select [label]="f.label" [required]="f.required" [hint]="f.helpText ?? ''" [error]="errors()[f.fieldKey] ?? ''"
                                    [options]="f.choices ?? []" placeholder="—" selectAllLabel="Tout sélectionner"
                                    selectedItemsLabel="{0} choix" clearLabel="Effacer"
                                    [ngModel]="chosen(f)" [ngModelOptions]="{ standalone: true }" (ngModelChange)="setChoices(f, $event)" />
                }
                @default {
                  <gds-input [label]="f.label" [required]="f.required" [hint]="f.helpText ?? ''" [error]="errors()[f.fieldKey] ?? ''"
                             [ngModel]="text(f)" [ngModelOptions]="{ standalone: true }" (ngModelChange)="set(f, $event)" />
                }
              }
            }
          </div>
        }
      </div>
    }
  `,
})
export class DynamicFieldsComponent {
  private readonly api = inject(CustomFieldsApiService);

  /** Type d'objet déclaré dans le registre (ex. {@code STUDY}). */
  readonly objectType = input.required<string>();
  /**
   * Définitions fournies par l'appelant (ex. portail externe, dont l'API de définitions est distincte). Absent : elles sont
   * chargées par le registre à partir de {@code objectType}.
   */
  readonly definitions = input<FieldDefinition[] | null>(null);
  /** Valeurs saisies (clé du champ → valeur) ; liaison bidirectionnelle. */
  readonly values = model<CustomFieldValues>({});
  /** Affichage en lecture seule (fiche). */
  readonly readonly = input(false);
  /** Vrai quand toutes les valeurs saisies respectent les définitions. */
  readonly validChange = output<boolean>();

  /** Champs ajoutés, actifs, triés. */
  readonly fields = signal<FieldDefinition[]>([]);

  /** Erreur par clé de champ (seulement pour les champs modifiables par l'utilisateur). */
  readonly errors = computed<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const f of this.fields()) {
      if (!this.writable(f)) {
        continue;
      }
      const e = validateFieldValue(f, this.values()[f.fieldKey]);
      if (e) {
        out[f.fieldKey] = e;
      }
    }
    return out;
  });

  constructor() {
    effect(() => {
      const type = this.objectType();
      const provided = this.definitions();
      untracked(() => (provided ? this.fields.set(this.visibleOnly(provided)) : this.load(type)));
    });
    effect(() => {
      this.validChange.emit(Object.keys(this.errors()).length === 0);
    });
  }

  /** @param f champ @returns vrai si l'utilisateur peut le modifier (le serveur reste juge) */
  writable(f: FieldDefinition): boolean {
    if (f.writable !== undefined) {
      return f.writable;
    }
    const roles = f.writeRoles ?? [];
    const mine = currentUser()?.roles ?? [];
    return roles.length === 0 || mine.includes(SystemRole.SUPER_ADMIN) || roles.some(r => mine.includes(r as SystemRole));
  }

  /** @param f champ @returns la valeur sous forme de texte pour un champ de saisie */
  text(f: FieldDefinition): string {
    const v = this.values()[f.fieldKey];
    return isEmptyValue(v) ? '' : String(v);
  }

  /** @param f champ @returns la valeur lisible pour l'affichage en lecture seule */
  display(f: FieldDefinition): string {
    const v = this.values()[f.fieldKey];
    if (isEmptyValue(v)) {
      return '—';
    }
    if (f.type === 'BOOLEAN') {
      return v === true ? 'Oui' : 'Non';
    }
    return Array.isArray(v) ? v.join(', ') : String(v);
  }

  /** @param f champ @param value nouvelle valeur ; vide = valeur supprimée (null) */
  set(f: FieldDefinition, value: unknown): void {
    this.values.update(v => ({ ...v, [f.fieldKey]: value === '' || value === undefined ? null : value }));
  }

  /** @param f champ numérique @param raw saisie brute */
  setNumber(f: FieldDefinition, raw: unknown): void {
    this.set(f, raw === '' || raw === null || raw === undefined ? null : Number(raw));
  }

  /** @param f champ numérique @returns la valeur numérique ou null */
  numberValue(f: FieldDefinition): number | null {
    const v = this.values()[f.fieldKey];
    return isEmptyValue(v) ? null : Number(v);
  }

  /** @param f champ à choix multiples @returns les choix cochés */
  chosen(f: FieldDefinition): string[] {
    const v = this.values()[f.fieldKey];
    return Array.isArray(v) ? (v as string[]) : [];
  }

  /** @param f champ à choix multiples @param choices choix retenus ; aucun = valeur supprimée */
  setChoices(f: FieldDefinition, choices: string[] | null): void {
    this.set(f, choices && choices.length > 0 ? choices : null);
  }

  private load(objectType: string): void {
    this.api.definitions(objectType).subscribe({
      next: defs => this.fields.set(this.visibleOnly(defs)),
      error: () => this.fields.set([]),
    });
  }

  /** Les définitions du portail n'ont ni {@code active} ni {@code systemField} : absents, ils valent actif et ajouté. */
  private visibleOnly(defs: FieldDefinition[]): FieldDefinition[] {
    return defs.filter(d => d.active !== false && !d.systemField).sort((a, b) => a.displayOrder - b.displayOrder);
  }
}
