import { Component, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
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
  imports: [FormsModule],
  template: `
    @if (fields().length > 0) {
      <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-3">
        @for (f of fields(); track f.fieldKey) {
          <div [class]="f.type === 'LONG_TEXT' || f.type === 'MULTI_SELECT' ? 'md:tw-col-span-2' : ''">
            <label class="tw-text-sm tw-font-medium" [attr.for]="'cf-' + f.fieldKey">{{ f.label }}@if (f.required && !readonly()) { * }</label>
            @if (readonly() || !writable(f)) {
              <div class="tw-text-sm tw-text-gray-800 tw-py-1" [attr.data-field]="f.fieldKey">{{ display(f) }}</div>
            } @else {
              @switch (f.type) {
                @case ('LONG_TEXT') {
                  <textarea class="tw-w-full tw-border tw-rounded tw-p-2" rows="3" [id]="'cf-' + f.fieldKey"
                            [ngModel]="text(f)" [ngModelOptions]=\"{ standalone: true }\" (ngModelChange)="set(f, $event)"></textarea>
                }
                @case ('NUMBER') {
                  <input class="tw-w-full tw-border tw-rounded tw-p-2" type="number" [id]="'cf-' + f.fieldKey"
                         [ngModel]="text(f)" [ngModelOptions]=\"{ standalone: true }\" (ngModelChange)="setNumber(f, $event)" />
                }
                @case ('DATE') {
                  <input class="tw-w-full tw-border tw-rounded tw-p-2" type="date" [id]="'cf-' + f.fieldKey"
                         [ngModel]="text(f)" [ngModelOptions]=\"{ standalone: true }\" (ngModelChange)="set(f, $event)" />
                }
                @case ('BOOLEAN') {
                  <div><input type="checkbox" [id]="'cf-' + f.fieldKey" [ngModel]="values()[f.fieldKey] === true" [ngModelOptions]=\"{ standalone: true }\"
                              (ngModelChange)="set(f, $event)" /></div>
                }
                @case ('SELECT') {
                  <select class="tw-w-full tw-border tw-rounded tw-p-2" [id]="'cf-' + f.fieldKey" [ngModel]="text(f)" [ngModelOptions]=\"{ standalone: true }\"
                          (ngModelChange)="set(f, $event)">
                    <option value="">—</option>
                    @for (c of f.choices ?? []; track c) { <option [value]="c">{{ c }}</option> }
                  </select>
                }
                @case ('MULTI_SELECT') {
                  <div class="tw-flex tw-flex-wrap tw-gap-3">
                    @for (c of f.choices ?? []; track c) {
                      <label class="tw-flex tw-items-center tw-gap-1 tw-text-sm">
                        <input type="checkbox" [checked]="isChosen(f, c)" (change)="toggle(f, c)" /> {{ c }}
                      </label>
                    }
                  </div>
                }
                @default {
                  <input class="tw-w-full tw-border tw-rounded tw-p-2" type="text" [id]="'cf-' + f.fieldKey"
                         [ngModel]="text(f)" [ngModelOptions]=\"{ standalone: true }\" (ngModelChange)="set(f, $event)" />
                }
              }
              @if (f.helpText) { <p class="tw-text-xs tw-text-gray-500">{{ f.helpText }}</p> }
              @if (errors()[f.fieldKey]; as e) { <p class="tw-text-xs tw-text-red-600" role="alert">{{ e }}</p> }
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

  /** @param f champ à choix multiples @param choice choix @returns vrai s'il est coché */
  isChosen(f: FieldDefinition, choice: string): boolean {
    const v = this.values()[f.fieldKey];
    return Array.isArray(v) && v.includes(choice);
  }

  /** Coche ou décoche un choix. @param f champ @param choice choix */
  toggle(f: FieldDefinition, choice: string): void {
    const current = (this.values()[f.fieldKey] as string[] | null | undefined) ?? [];
    const next = current.includes(choice) ? current.filter(c => c !== choice) : [...current, choice];
    this.set(f, next.length === 0 ? null : next);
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
