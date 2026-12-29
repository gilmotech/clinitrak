import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy } from '@angular/core';
import { GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect, GdsTextarea } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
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
 * ses valeurs. Les champs natifs des objets ne sont pas listés. Le formulaire s'ouvre dans une modale.
 */
@Component({
  selector: 'app-custom-fields-admin',
  standalone: true,
  imports: [FormsModule, GdsBadge, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect, GdsTextarea, GtAlert, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-4xl flex-col gap-4">
      <gt-page-header
        heading="Champs configurables"
        subtitle="Ajoutez des champs à vos objets (études, avis, médicaments…). Ils apparaissent dans les formulaires et les fiches. Désactiver un champ le masque sans supprimer les valeurs déjà saisies."
      />
      @if (!canWrite()) {
        <gt-alert variant="warning">
          Lecture seule : la création de champs demande l’option « Champs configurables » et un rôle d’administrateur.
        </gt-alert>
      }
      @if (message()) {
        <gt-alert [variant]="isError() ? 'danger' : 'success'" role="status">{{ message() }}</gt-alert>
      }

      <div class="flex items-end gap-3">
        <gds-select
          class="w-72" label="Objet" [options]="typeOptionsList()" optionLabel="title" optionValue="objectType"
          [ngModel]="selected()" (ngModelChange)="select($event)"
        />
        @if (canWrite() && selected()) {
          <gds-button variant="secondary" (click)="newField()">
            <gds-icon gdsIconLeading name="plus" [size]="18" />
            Nouveau champ
          </gds-button>
        }
      </div>

      <gds-card variant="outlined">
        <ul class="m-0 flex list-none flex-col p-0">
          @for (d of added(); track d.id) {
            <li class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0">
              <span [class]="d.active ? 'text-ink' : 'text-ink-faint'">
                <b>{{ d.label }}</b>
                <span class="text-xs text-ink-soft">
                  ({{ typeLabel(d.type) }}{{ d.required ? ', obligatoire' : '' }}{{ d.active ? '' : ', désactivé' }}) — clé {{ d.fieldKey }}
                </span>
                @if (d.sensitive) { <gds-badge variant="danger" class="ms-2">Sensible</gds-badge> }
                @if (d.printable) { <gds-badge variant="info" class="ms-1">Imprimable</gds-badge> }
              </span>
              @if (canWrite()) {
                <span class="flex gap-1">
                  <gds-button variant="ghost" size="sm" (click)="edit(d)">Modifier</gds-button>
                  @if (d.active) { <gds-button variant="ghost" size="sm" (click)="askDeactivate(d)">Désactiver</gds-button> }
                </span>
              }
            </li>
          } @empty {
            <li class="py-2 text-sm text-ink-soft">Aucun champ ajouté pour cet objet.</li>
          }
        </ul>
      </gds-card>
    </div>

    <gds-modal [open]="!!draft()" size="lg" closeLabel="Fermer" (dismiss)="draft.set(null)" [heading]="draft()?.id ? 'Modifier le champ' : 'Nouveau champ'">
      @if (draft(); as d) {
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <gds-input label="Libellé" required [maxLength]="150" [ngModel]="d.label" (ngModelChange)="d.label = $event ?? ''" />
          <gds-input
            [label]="'Clé technique' + (d.id ? ' (non modifiable)' : '')" required [maxLength]="50" placeholder="ex. numero_interne"
            [disabled]="!!d.id" [ngModel]="d.fieldKey" (ngModelChange)="d.fieldKey = $event ?? ''"
          />
          <gds-select
            [label]="'Type' + (d.id ? ' (non modifiable)' : '')" [options]="typeOptions" optionLabel="label" optionValue="value"
            [disabled]="!!d.id" [ngModel]="d.type" (ngModelChange)="d.type = $event"
          />
          <gds-input-number label="Ordre d’affichage" [ngModel]="d.displayOrder" (ngModelChange)="d.displayOrder = $event ?? 0" />
          <gds-input class="md:col-span-2" label="Aide (affichée sous le champ)" [maxLength]="500" [ngModel]="d.helpText" (ngModelChange)="d.helpText = $event ?? ''" />
          @if (hasChoices(d)) {
            <gds-textarea class="md:col-span-2" label="Choix (un par ligne, 2 au moins)" required [rows]="4" [ngModel]="d.choicesText" (ngModelChange)="d.choicesText = $event ?? ''" />
          }
          @if (d.type === 'TEXT' || d.type === 'LONG_TEXT') {
            <gds-input-number label="Longueur minimale" [min]="0" [ngModel]="d.minLength" (ngModelChange)="d.minLength = $event" />
            <gds-input-number label="Longueur maximale" [min]="1" [ngModel]="d.maxLength" (ngModelChange)="d.maxLength = $event" />
            <gds-input class="md:col-span-2" label="Format imposé (expression régulière, optionnel)" [maxLength]="200" [ngModel]="d.pattern" (ngModelChange)="d.pattern = $event ?? ''" />
          }
          @if (d.type === 'NUMBER') {
            <gds-input-number label="Minimum" [ngModel]="d.min" (ngModelChange)="d.min = $event" />
            <gds-input-number label="Maximum" [ngModel]="d.max" (ngModelChange)="d.max = $event" />
          }
          <gds-checkbox label="Obligatoire" [ngModel]="d.required" (ngModelChange)="d.required = !!$event" />
          @if (d.id) {
            <gds-checkbox label="Actif" [ngModel]="d.active" (ngModelChange)="d.active = !!$event" />
          }
          <fieldset class="m-0 rounded-control border border-border p-3 md:col-span-2" role="group">
            <legend class="px-1 text-sm font-medium text-ink">Qui peut lire ce champ ? (aucun coché = tous les rôles internes{{ externalHint() }})</legend>
            <div class="flex flex-wrap gap-x-4 gap-y-1">
              @for (r of availableRoles(); track r) {
                <gds-checkbox [label]="roleLabel(r)" [ngModel]="d.readRoles.includes(r)" (ngModelChange)="toggleRole(d.readRoles, r)" />
              }
            </div>
          </fieldset>
          <fieldset class="m-0 rounded-control border border-border p-3 md:col-span-2" role="group">
            <legend class="px-1 text-sm font-medium text-ink">Qui peut le modifier ? (aucun coché = tous les rôles internes{{ externalHint() }})</legend>
            <div class="flex flex-wrap gap-x-4 gap-y-1">
              @for (r of availableRoles(); track r) {
                <gds-checkbox [label]="roleLabel(r)" [ngModel]="d.writeRoles.includes(r)" (ngModelChange)="toggleRole(d.writeRoles, r)" />
              }
            </div>
          </fieldset>
          <div class="flex flex-col gap-2 md:col-span-2">
            <gds-checkbox label="Champ sensible" [ngModel]="d.sensitive" (ngModelChange)="setSensitive(d, !!$event)" />
            <p class="m-0 text-xs text-ink-soft">
              Un champ sensible n’est visible et modifiable que par les administrateurs et par les rôles explicitement listés ; il n’est jamais
              exporté dans les envois automatiques.
            </p>
            @if (printableSupported()) {
              <gds-checkbox label="Imprimable (PDF et e-mails)" [disabled]="d.sensitive" [ngModel]="d.printable" (ngModelChange)="setPrintable(d, !!$event)" />
              <p class="m-0 text-xs text-ink-soft">
                Le champ apparaît dans le bloc « Informations complémentaires » du PDF de facture et des e-mails concernés. Jamais pour un champ sensible.
              </p>
            }
            @if (sensitiveWithoutReaders(d)) {
              <gt-alert variant="warning">Aucun rôle de lecture n’est coché : ce champ sensible sera limité aux administrateurs.</gt-alert>
            }
          </div>
          @if (draftError(d); as e) { <p class="m-0 text-sm text-accent-red md:col-span-2" role="alert">{{ e }}</p> }
        </div>
      }
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="draft.set(null)">Annuler</gds-button>
        <gds-button [disabled]="!draft() || !!draftError(draft()!) || busy()" [loading]="busy()" (click)="save()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Enregistrer
        </gds-button>
      </div>
    </gds-modal>

    <gds-modal [open]="!!toDeactivate()" size="sm" heading="Désactiver le champ" closeLabel="Fermer" (dismiss)="toDeactivate.set(null)">
      @if (toDeactivate(); as t) {
        <p class="m-0 text-sm text-ink">Désactiver le champ « {{ t.label }} » ? Les valeurs déjà saisies sont conservées.</p>
      }
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="toDeactivate.set(null)">Annuler</gds-button>
        <gds-button (click)="deactivate()">Désactiver</gds-button>
      </div>
    </gds-modal>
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
  /** Champ en attente de confirmation de désactivation. */
  readonly toDeactivate = signal<FieldDefinition | null>(null);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly isError = signal(false);
  private readonly canWriteRoles = hasAnyRole(SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN);

  /** Types d'objets proposés : ceux dont le module vendable est actif pour l'établissement. */
  readonly types = computed<CustomObjectType[]>(() => this.registry.all().filter(t => !t.module || hasModule(t.module)));
  /** Types proposés dans la liste « Objet ». */
  readonly typeOptionsList = computed(() => this.types());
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

  /** @param d champ à désactiver : demande confirmation (les valeurs sont conservées) */
  askDeactivate(d: FieldDefinition): void {
    this.toDeactivate.set(d);
  }

  /** Désactive le champ confirmé. */
  deactivate(): void {
    const d = this.toDeactivate();
    if (!d) {
      return;
    }
    this.toDeactivate.set(null);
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
