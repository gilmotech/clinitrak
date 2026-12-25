import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { CustomFieldsApiService } from '../../../core/custom-fields/custom-fields-api.service';
import { CustomObjectRegistry, CustomObjectType } from '../../../core/custom-fields/custom-object-types';
import { FIELD_TYPE_OPTIONS, FieldDefinition, FieldRules, FieldType } from '../../../core/custom-fields/custom-fields.model';
import { hasAnyRole, hasModule } from '../../../core/store/auth.store';
import { ModuleCode, SystemRole } from '../../../core/models/user.model';

/** Brouillon d'un champ en cours de création ou de modification. */
export interface FieldDraft {
  id?: string;
  fieldKey: string;
  label: string;
  helpText: string;
  type: FieldType;
  required: boolean;
  choicesText: string;
  minLength: number | null;
  maxLength: number | null;
  min: number | null;
  max: number | null;
  pattern: string;
  displayOrder: number;
  readRoles: string[];
  writeRoles: string[];
  active: boolean;
  /** Champ sensible (donnée de santé ou confidentielle) : lisible et modifiable par les administrateurs et les rôles listés seulement. */
  sensitive: boolean;
  /** Champ imprimable (PDF et e-mails) ; exclusif de « sensible ». */
  printable: boolean;
}

/** Clé de champ valide (identique au serveur). */
export const FIELD_KEY_PATTERN = /^[a-z][a-z0-9_]{1,49}$/;

/**
 * Administration des champs configurables, **pour tous les modules** : les types d'objets viennent du registre
 * (`provideCustomObjectTypes`), l'écran ne connaît aucun module. La création et la modification exigent l'option vendable
 * `CUSTOM_FIELDS` (contrôlée aussi par la passerelle) ; sans elle l'écran reste en lecture seule. Désactiver un champ conserve
 * ses valeurs. Les champs natifs des objets ne sont pas listés (leurs libellés se règlent dans l'onglet Libellés).
 */
@Component({
  selector: 'app-custom-fields-admin',
  standalone: true,
  imports: [FormsModule, ButtonModule],
  template: `
    <div class="tw-p-6 tw-space-y-4 tw-max-w-4xl">
      <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Champs configurables</h2>
      <p class="tw-text-sm tw-text-gray-600">
        Ajoutez des champs à vos objets (études, avis, médicaments…). Ils apparaissent dans les formulaires et les fiches. Désactiver un champ le
        masque sans supprimer les valeurs déjà saisies.
      </p>
      @if (!canWrite()) {
        <div class="tw-p-3 tw-rounded-lg tw-text-sm tw-bg-amber-50 tw-text-amber-800">
          Lecture seule : la création de champs demande l’option « Champs configurables » et un rôle d’administrateur.
        </div>
      }
      @if (message()) {
        <div class="tw-p-3 tw-rounded-lg tw-text-sm" [class]="isError() ? 'tw-bg-red-50 tw-text-red-700' : 'tw-bg-green-50 tw-text-green-700'">{{ message() }}</div>
      }
      <div class="tw-flex tw-items-end tw-gap-3">
        <div>
          <label class="tw-text-sm tw-font-medium" for="cf-type">Objet</label>
          <select id="cf-type" class="tw-border tw-rounded tw-p-2 tw-block" [ngModel]="selected()" (ngModelChange)="select($event)">
            @for (t of types(); track t.objectType) { <option [value]="t.objectType">{{ t.title }}</option> }
          </select>
        </div>
        @if (canWrite() && selected()) {
          <p-button label="Nouveau champ" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true" (onClick)="newField()" />
        }
      </div>

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-2">
        @for (d of added(); track d.id) {
          <div class="tw-flex tw-items-center tw-justify-between tw-border-b tw-py-2 tw-text-sm">
            <span [class]="d.active ? '' : 'tw-text-gray-400'">
              <b>{{ d.label }}</b> <span class="tw-text-xs tw-text-gray-500">({{ typeLabel(d.type) }}{{ d.required ? ', obligatoire' : '' }}{{ d.active ? '' : ', désactivé' }}) — clé {{ d.fieldKey }}</span>
              @if (d.sensitive) { <span class="tw-ml-1 tw-text-xs tw-bg-red-100 tw-text-red-800 tw-rounded tw-px-1.5 tw-py-0.5">Sensible</span> }
              @if (d.printable) { <span class="tw-ml-1 tw-text-xs tw-bg-blue-100 tw-text-blue-800 tw-rounded tw-px-1.5 tw-py-0.5">Imprimable</span> }
            </span>
            @if (canWrite()) {
              <span class="tw-flex tw-gap-1">
                <p-button label="Modifier" size="small" severity="secondary" [text]="true" (onClick)="edit(d)" />
                @if (d.active) { <p-button label="Désactiver" size="small" severity="danger" [text]="true" (onClick)="deactivate(d)" /> }
              </span>
            }
          </div>
        } @empty {
          <p class="tw-text-sm tw-text-gray-500">Aucun champ ajouté pour cet objet.</p>
        }
      </section>

      @if (draft(); as d) {
        <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-3">
          <div>
            <label class="tw-text-sm tw-font-medium" for="cf-label">Libellé *</label>
            <input id="cf-label" class="tw-w-full tw-border tw-rounded tw-p-2" maxlength="150" [(ngModel)]="d.label" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium" for="cf-key">Clé technique * {{ d.id ? '(non modifiable)' : '' }}</label>
            <input id="cf-key" class="tw-w-full tw-border tw-rounded tw-p-2" maxlength="50" placeholder="ex. numero_interne" [disabled]="!!d.id" [(ngModel)]="d.fieldKey" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium" for="cf-ftype">Type * {{ d.id ? '(non modifiable)' : '' }}</label>
            <select id="cf-ftype" class="tw-w-full tw-border tw-rounded tw-p-2" [disabled]="!!d.id" [(ngModel)]="d.type">
              @for (o of typeOptions; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
            </select>
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium" for="cf-order">Ordre d’affichage</label>
            <input id="cf-order" class="tw-w-full tw-border tw-rounded tw-p-2" type="number" [(ngModel)]="d.displayOrder" />
          </div>
          <div class="md:tw-col-span-2">
            <label class="tw-text-sm tw-font-medium" for="cf-help">Aide (affichée sous le champ)</label>
            <input id="cf-help" class="tw-w-full tw-border tw-rounded tw-p-2" maxlength="500" [(ngModel)]="d.helpText" />
          </div>
          @if (hasChoices(d)) {
            <div class="md:tw-col-span-2">
              <label class="tw-text-sm tw-font-medium" for="cf-choices">Choix (un par ligne, 2 au moins) *</label>
              <textarea id="cf-choices" class="tw-w-full tw-border tw-rounded tw-p-2" rows="4" [(ngModel)]="d.choicesText"></textarea>
            </div>
          }
          @if (d.type === 'TEXT' || d.type === 'LONG_TEXT') {
            <div><label class="tw-text-sm tw-font-medium">Longueur minimale</label><input class="tw-w-full tw-border tw-rounded tw-p-2" type="number" min="0" [(ngModel)]="d.minLength" /></div>
            <div><label class="tw-text-sm tw-font-medium">Longueur maximale</label><input class="tw-w-full tw-border tw-rounded tw-p-2" type="number" min="1" [(ngModel)]="d.maxLength" /></div>
            <div class="md:tw-col-span-2">
              <label class="tw-text-sm tw-font-medium">Format imposé (expression régulière, optionnel)</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" maxlength="200" [(ngModel)]="d.pattern" />
            </div>
          }
          @if (d.type === 'NUMBER') {
            <div><label class="tw-text-sm tw-font-medium">Minimum</label><input class="tw-w-full tw-border tw-rounded tw-p-2" type="number" [(ngModel)]="d.min" /></div>
            <div><label class="tw-text-sm tw-font-medium">Maximum</label><input class="tw-w-full tw-border tw-rounded tw-p-2" type="number" [(ngModel)]="d.max" /></div>
          }
          <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm"><input type="checkbox" [(ngModel)]="d.required" /> Obligatoire</label>
          @if (d.id) {
            <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm"><input type="checkbox" [(ngModel)]="d.active" /> Actif</label>
          }
          <fieldset class="md:tw-col-span-2 tw-border tw-rounded tw-p-3">
            <legend class="tw-text-sm tw-font-medium">Qui peut lire ce champ ? (aucun coché = tous les rôles internes{{ externalHint() }})</legend>
            <div class="tw-flex tw-flex-wrap tw-gap-3">
              @for (r of availableRoles(); track r) {
                <label class="tw-flex tw-items-center tw-gap-1 tw-text-sm"><input type="checkbox" [checked]="d.readRoles.includes(r)" (change)="toggleRole(d.readRoles, r)" /> {{ roleLabel(r) }}</label>
              }
            </div>
          </fieldset>
          <fieldset class="md:tw-col-span-2 tw-border tw-rounded tw-p-3">
            <legend class="tw-text-sm tw-font-medium">Qui peut le modifier ? (aucun coché = tous les rôles internes{{ externalHint() }})</legend>
            <div class="tw-flex tw-flex-wrap tw-gap-3">
              @for (r of availableRoles(); track r) {
                <label class="tw-flex tw-items-center tw-gap-1 tw-text-sm"><input type="checkbox" [checked]="d.writeRoles.includes(r)" (change)="toggleRole(d.writeRoles, r)" /> {{ roleLabel(r) }}</label>
              }
            </div>
          </fieldset>
          <div class="md:tw-col-span-2 tw-space-y-1">
            <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-font-medium">
              <input id="cf-sensitive" type="checkbox" [ngModel]="d.sensitive" (ngModelChange)="setSensitive(d, $event)" /> Champ sensible
            </label>
            <p class="tw-text-xs tw-text-gray-600">
              Un champ sensible n’est visible et modifiable que par les administrateurs et par les rôles explicitement listés ; il n’est jamais
              exporté dans les envois automatiques.
            </p>
            @if (printableSupported()) {
              <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm tw-font-medium">
                <input id="cf-printable" type="checkbox" [ngModel]="d.printable" [disabled]="d.sensitive" (ngModelChange)="setPrintable(d, $event)" /> Imprimable (PDF et e-mails)
              </label>
              <p class="tw-text-xs tw-text-gray-600">
                Le champ apparaît dans le bloc « Informations complémentaires » du PDF de facture et des e-mails concernés. Jamais pour un champ sensible.
              </p>
            }
            @if (sensitiveWithoutReaders(d)) {
              <p class="tw-text-xs tw-text-amber-800 tw-bg-amber-50 tw-rounded tw-p-2" role="alert">
                Aucun rôle de lecture n’est coché : ce champ sensible sera limité aux administrateurs.
              </p>
            }
          </div>
          @if (draftError(d); as e) { <p class="md:tw-col-span-2 tw-text-sm tw-text-red-600" role="alert">{{ e }}</p> }
          <div class="md:tw-col-span-2 tw-flex tw-justify-end tw-gap-2">
            <p-button label="Annuler" severity="secondary" [text]="true" (onClick)="draft.set(null)" />
            <p-button label="Enregistrer" icon="pi pi-save" [disabled]="!!draftError(d) || busy()" (onClick)="save()" />
          </div>
        </section>
      }
    </div>
  `,
})
export class CustomFieldsAdminComponent implements OnInit {
  private readonly api = inject(CustomFieldsApiService);
  private readonly registry = inject(CustomObjectRegistry);

  readonly typeOptions = FIELD_TYPE_OPTIONS;
  /** Rôles proposables pour restreindre la lecture ou l'écriture (le super-administrateur n'est jamais restreint). */
  readonly roles = Object.values(SystemRole).filter(r => r !== SystemRole.SUPER_ADMIN);

  readonly selected = signal('');
  /** Rôles proposés pour le type sélectionné : rôles internes, plus les rôles externes que le type ouvre au portail. */
  readonly availableRoles = computed<string[]>(() => [...this.roles, ...(this.registry.find(this.selected())?.externalRoles ?? [])]);
  readonly definitions = signal<FieldDefinition[]>([]);
  readonly draft = signal<FieldDraft | null>(null);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly isError = signal(false);
  private readonly canWriteRoles = hasAnyRole(SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN);

  /** Types d'objets proposés : ceux dont le module vendable est actif pour l'établissement. */
  readonly types = computed<CustomObjectType[]>(() => this.registry.all().filter(t => !t.module || hasModule(t.module)));
  /** Champs ajoutés (les champs natifs ne sont pas listés), dans l'ordre d'affichage. */
  readonly added = computed(() => this.definitions().filter(d => !d.systemField).sort((a, b) => a.displayOrder - b.displayOrder));

  /** @returns vrai si l'option et le rôle permettent de créer ou modifier (le serveur et la passerelle font foi) */
  canWrite(): boolean {
    return hasModule(ModuleCode.CUSTOM_FIELDS) && this.canWriteRoles();
  }

  /** Sélectionne le premier type d'objet disponible. */
  ngOnInit(): void {
    const first = this.types()[0];
    if (first) {
      this.select(first.objectType);
    }
  }

  /** @param objectType type d'objet à administrer */
  select(objectType: string): void {
    this.selected.set(objectType);
    this.draft.set(null);
    this.api.definitions(objectType).subscribe({
      next: d => this.definitions.set(d),
      error: (e: HttpErrorResponse) => { this.definitions.set([]); this.show(e.error?.detail ?? 'Champs indisponibles', true); },
    });
  }

  /** @param type type de champ @returns son libellé */
  typeLabel(type: FieldType): string {
    return this.typeOptions.find(o => o.value === type)?.label ?? type;
  }

  /** @returns la précision à ajouter aux légendes quand le type est ouvert au portail externe, sinon rien */
  externalHint(): string {
    return (this.registry.find(this.selected())?.externalRoles?.length ?? 0) > 0 ? ' ; les rôles externes ne voient que ce qui leur est coché' : '';
  }

  /** @param role code de rôle @returns libellé lisible (sans le préfixe ROLE_) */
  roleLabel(role: string): string {
    return role.replace('ROLE_', '').replace(/_/g, ' ').toLowerCase();
  }

  /** @param d brouillon @returns vrai si le type propose des choix */
  hasChoices(d: FieldDraft): boolean {
    return d.type === 'SELECT' || d.type === 'MULTI_SELECT';
  }

  /** @param d brouillon @returns vrai si le champ est sensible sans aucun rôle de lecture explicite (limité aux administrateurs) */
  sensitiveWithoutReaders(d: FieldDraft): boolean {
    return d.sensitive && d.readRoles.length === 0;
  }

  /** @returns vrai si le type d'objet sélectionné a un usage des champs imprimables (case proposée) */
  printableSupported(): boolean {
    return this.registry.find(this.selected())?.printable === true;
  }

  /** Coche ou décoche « sensible » ; un champ sensible ne peut pas être imprimable (règle serveur), « imprimable » est donc décoché. */
  setSensitive(d: FieldDraft, value: boolean): void {
    d.sensitive = value;
    if (value) {
      d.printable = false;
    }
  }

  /** Coche ou décoche « imprimable » ; ignoré tant que le champ est sensible. */
  setPrintable(d: FieldDraft, value: boolean): void {
    d.printable = value && !d.sensitive;
  }

  /** Démarre un champ vide. */
  newField(): void {
    this.draft.set({ fieldKey: '', label: '', helpText: '', type: 'TEXT', required: false, choicesText: '', minLength: null, maxLength: null,
      min: null, max: null, pattern: '', displayOrder: (this.added().length + 1) * 10, readRoles: [], writeRoles: [], active: true, sensitive: false, printable: false });
  }

  /** @param d champ à modifier */
  edit(d: FieldDefinition): void {
    const r = d.rules ?? {};
    this.draft.set({ id: d.id, fieldKey: d.fieldKey, label: d.label, helpText: d.helpText ?? '', type: d.type, required: d.required,
      choicesText: (d.choices ?? []).join('\n'), minLength: r.minLength ?? null, maxLength: r.maxLength ?? null, min: r.min ?? null, max: r.max ?? null,
      pattern: r.pattern ?? '', displayOrder: d.displayOrder, readRoles: [...(d.readRoles ?? [])], writeRoles: [...(d.writeRoles ?? [])],
      active: d.active, sensitive: d.sensitive, printable: d.printable });
  }

  /** @param list liste de rôles du brouillon @param role rôle à cocher ou décocher */
  toggleRole(list: string[], role: string): void {
    const i = list.indexOf(role);
    if (i >= 0) {
      list.splice(i, 1);
    } else {
      list.push(role);
    }
  }

  /** @param d brouillon @returns les choix saisis, un par ligne, sans doublon ni ligne vide */
  choices(d: FieldDraft): string[] {
    return [...new Set(d.choicesText.split('\n').map(c => c.trim()).filter(c => c.length > 0))];
  }

  /** @param d brouillon @returns le premier problème bloquant, ou null */
  draftError(d: FieldDraft): string | null {
    if (!d.label.trim()) {
      return 'Le libellé est obligatoire';
    }
    if (!d.id && !FIELD_KEY_PATTERN.test(d.fieldKey)) {
      return 'Clé technique : minuscules, chiffres et _ (2 à 50 caractères, commence par une lettre)';
    }
    if (this.hasChoices(d) && this.choices(d).length < 2) {
      return 'Indiquez au moins deux choix';
    }
    if (d.pattern) {
      try { new RegExp(d.pattern); } catch { return 'Format imposé : expression régulière invalide'; }
    }
    if (d.minLength != null && d.maxLength != null && d.minLength > d.maxLength) {
      return 'La longueur minimale dépasse la maximale';
    }
    if (d.min != null && d.max != null && d.min > d.max) {
      return 'Le minimum dépasse le maximum';
    }
    return null;
  }

  /** Enregistre le brouillon (création ou modification). */
  save(): void {
    const d = this.draft();
    if (!d || this.draftError(d)) {
      return;
    }
    const rules = this.rules(d);
    const common = { label: d.label.trim(), helpText: d.helpText.trim() || null, required: d.required,
      choices: this.hasChoices(d) ? this.choices(d) : null, rules, displayOrder: d.displayOrder ?? 0,
      readRoles: d.readRoles, writeRoles: d.writeRoles, sensitive: d.sensitive,
      printable: this.printableSupported() && d.printable && !d.sensitive };
    const objectType = this.selected();
    this.busy.set(true);
    const call = d.id
      ? this.api.update(objectType, d.id, { ...common, active: d.active })
      : this.api.create({ ...common, objectType, fieldKey: d.fieldKey, type: d.type });
    call.subscribe({
      next: () => { this.busy.set(false); this.draft.set(null); this.show('Champ enregistré', false); this.select(objectType); },
      error: (e: HttpErrorResponse) => { this.busy.set(false); this.show(e.error?.detail ?? 'Enregistrement impossible', true); },
    });
  }

  /** @param d champ à désactiver (après confirmation ; les valeurs sont conservées) */
  deactivate(d: FieldDefinition): void {
    if (!window.confirm(`Désactiver le champ « ${d.label} » ? Les valeurs déjà saisies sont conservées.`)) {
      return;
    }
    this.api.deactivate(this.selected(), d.id).subscribe({
      next: () => { this.show('Champ désactivé', false); this.select(this.selected()); },
      error: (e: HttpErrorResponse) => this.show(e.error?.detail ?? 'Désactivation impossible', true),
    });
  }

  private rules(d: FieldDraft): FieldRules | null {
    const r: FieldRules = {};
    if (d.type === 'TEXT' || d.type === 'LONG_TEXT') {
      r.minLength = d.minLength; r.maxLength = d.maxLength; r.pattern = d.pattern.trim() || null;
    } else if (d.type === 'NUMBER') {
      r.min = d.min; r.max = d.max;
    } else {
      return null;
    }
    return r;
  }

  private show(text: string, error: boolean): void {
    this.message.set(text);
    this.isError.set(error);
  }
}
