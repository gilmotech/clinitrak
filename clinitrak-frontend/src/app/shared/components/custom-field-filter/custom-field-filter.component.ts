import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { CustomFieldsApiService } from '../../../core/custom-fields/custom-fields-api.service';
import { FieldDefinition } from '../../../core/custom-fields/custom-fields.model';
import { CustomValuesApiService } from '../../../core/custom-fields/custom-values-api.service';

/** Résultat d'un filtre par champ personnalisé : les ids des objets dont le champ égale la valeur. */
export interface CustomFieldFilterResult {
  ids: string[];
}

/** Sélection d'un champ et d'une valeur (égalité exacte), pour un filtrage fait par le serveur. */
export interface CustomFieldSelection {
  key: string;
  value: string;
}

/** Taille d'une page de recherche (plafond serveur). */
const PAGE_SIZE = 100;
/** Nombre maximal de pages lues (garde-fou : 2 000 ids). */
const MAX_PAGES = 20;

/**
 * Filtre par champ personnalisé : liste les champs actifs, non système et lisibles du type d'objet, laisse choisir un champ
 * et une valeur, interroge la recherche générique (égalité exacte) et émet les ids correspondants. Rien n'est affiché si le
 * type n'a pas d'API de valeurs ou aucun champ filtrable. L'écran hôte filtre ses lignes avec les ids reçus ({@code null} =
 * filtre retiré).
 */
@Component({
  selector: 'app-custom-field-filter',
  standalone: true,
  template: `
    @if (fields().length > 0) {
      <div class="tw-flex tw-flex-wrap tw-items-center tw-gap-2" aria-label="Filtre par champ personnalisé">
        <select class="tw-border tw-rounded tw-p-1.5 tw-text-sm" aria-label="Champ personnalisé"
                (change)="selectField($any($event.target).value)">
          <option value="">Champ personnalisé…</option>
          @for (f of fields(); track f.fieldKey) {
            <option [value]="f.fieldKey" [selected]="f.fieldKey === key()">{{ f.label }}</option>
          }
        </select>
        @if (selected(); as f) {
          @if (f.type === 'BOOLEAN') {
            <select class="tw-border tw-rounded tw-p-1.5 tw-text-sm" aria-label="Valeur" (change)="value.set($any($event.target).value)">
              <option value="">Valeur…</option>
              <option value="true" [selected]="value() === 'true'">Oui</option>
              <option value="false" [selected]="value() === 'false'">Non</option>
            </select>
          } @else if ((f.type === 'SELECT' || f.type === 'MULTI_SELECT') && f.choices) {
            <select class="tw-border tw-rounded tw-p-1.5 tw-text-sm" aria-label="Valeur" (change)="value.set($any($event.target).value)">
              <option value="">Valeur…</option>
              @for (c of f.choices; track c) {
                <option [value]="c" [selected]="value() === c">{{ c }}</option>
              }
            </select>
          } @else {
            <input class="tw-border tw-rounded tw-p-1.5 tw-text-sm" aria-label="Valeur"
                   [type]="f.type === 'DATE' ? 'date' : f.type === 'NUMBER' ? 'number' : 'text'"
                   [value]="value()" (input)="value.set($any($event.target).value)" (keydown.enter)="apply()" />
          }
          <button type="button" class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50"
                  [disabled]="value() === '' || busy()" (click)="apply()">Filtrer</button>
        }
        @if (active()) {
          <button type="button" class="tw-px-3 tw-py-1.5 tw-rounded tw-border tw-text-sm" (click)="clear()">Effacer le filtre</button>
        }
        @if (error()) {
          <span class="tw-text-sm tw-text-red-600" role="alert">{{ error() }}</span>
        }
      </div>
    }
  `,
})
export class CustomFieldFilterComponent {
  private readonly definitions = inject(CustomFieldsApiService);
  private readonly values = inject(CustomValuesApiService);

  /** Type d'objet déclaré au registre (doit avoir un {@code valuesPath}). */
  readonly objectType = input.required<string>();
  /** Émet les ids correspondants, ou {@code null} quand le filtre est retiré. */
  readonly filtered = output<CustomFieldFilterResult | null>();
  /**
   * Mode serveur : si vrai, {@link apply} n'interroge pas la recherche générique et n'émet que {@link selection}
   * (l'écran hôte envoie {@code customKey}/{@code customValue} à son API). Faux par défaut : comportement par ids.
   */
  readonly serverSide = input(false);
  /** Émet le champ et la valeur choisis à l'application du filtre, ou {@code null} quand il est retiré. */
  readonly selection = output<CustomFieldSelection | null>();

  /** Champs filtrables du type. */
  readonly fields = signal<FieldDefinition[]>([]);
  /** Clé du champ choisi. */
  readonly key = signal('');
  /** Valeur saisie. */
  readonly value = signal('');
  readonly busy = signal(false);
  readonly active = signal(false);
  readonly error = signal<string | null>(null);
  /** Définition du champ choisi. */
  readonly selected = computed(() => this.fields().find(f => f.fieldKey === this.key()) ?? null);

  constructor() {
    effect(() => {
      const type = this.objectType();
      untracked(() => this.loadFields(type));
    });
  }

  /** @param key clé du champ choisi ({@code ''} = aucun) */
  selectField(key: string): void {
    this.key.set(key);
    this.value.set('');
    if (!key && this.active()) {
      this.clear();
    }
  }

  /** Lance la recherche (toutes les pages, dans la limite du garde-fou) et émet les ids. */
  apply(): void {
    const key = this.key();
    const value = this.value();
    if (!key || value === '') {
      return;
    }
    this.error.set(null);
    if (this.serverSide()) {
      this.active.set(true);
      this.selection.emit({ key, value });
      return;
    }
    this.busy.set(true);
    const ids: string[] = [];
    const next = (page: number): void => {
      this.values.search(this.objectType(), key, value, page, PAGE_SIZE).subscribe({
        next: r => {
          ids.push(...r.ids);
          if (r.hasMore && page + 1 < MAX_PAGES) {
            next(page + 1);
          } else {
            this.busy.set(false);
            this.active.set(true);
            this.filtered.emit({ ids });
            this.selection.emit({ key, value });
          }
        },
        error: () => {
          this.busy.set(false);
          this.error.set('Filtre indisponible pour ce champ.');
        },
      });
    };
    next(0);
  }

  /** Retire le filtre. */
  clear(): void {
    this.key.set('');
    this.value.set('');
    this.error.set(null);
    this.active.set(false);
    this.filtered.emit(null);
    this.selection.emit(null);
  }

  private loadFields(type: string): void {
    this.fields.set([]);
    if (!this.values.supports(type)) {
      return;
    }
    this.definitions.definitions(type).subscribe({
      next: defs => this.fields.set(defs.filter(d => d.active && !d.systemField).sort((a, b) => a.displayOrder - b.displayOrder)),
      error: () => this.fields.set([]),
    });
  }
}
