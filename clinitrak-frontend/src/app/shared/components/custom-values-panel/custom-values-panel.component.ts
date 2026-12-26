import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import { CustomFieldsApiService } from '../../../core/custom-fields/custom-fields-api.service';
import { CustomFieldValues } from '../../../core/custom-fields/custom-fields.model';
import { CustomValuesApiService } from '../../../core/custom-fields/custom-values-api.service';
import { DynamicFieldsComponent } from '../dynamic-fields/dynamic-fields.component';

/**
 * Panneau « Champs personnalisés » d'un objet existant : à poser dans n'importe quel écran de détail avec le type d'objet et
 * l'identifiant. Il ne s'affiche que si l'établissement a défini au moins un champ actif pour ce type, charge les valeurs,
 * et enregistre par l'API générique du module (déclarée dans le registre). Aucun code propre à l'objet.
 */
@Component({
  selector: 'app-custom-values-panel',
  standalone: true,
  imports: [DynamicFieldsComponent],
  template: `
    @if (visible()) {
      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-100 tw-p-4 tw-space-y-3" aria-label="Champs personnalisés">
        <h3 class="tw-text-base tw-font-semibold tw-text-gray-900">Champs personnalisés</h3>
        <app-dynamic-fields [objectType]="objectType()" [(values)]="values" [readonly]="!editable()"
                            (validChange)="valid.set($event)" />
        @if (error()) {
          <p class="tw-text-sm tw-text-red-600" role="alert">{{ error() }}</p>
        }
        @if (editable()) {
          <button type="button" class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50"
                  [disabled]="!valid() || busy()" (click)="save()">Enregistrer</button>
          @if (saved()) { <span class="tw-text-sm tw-text-green-700 tw-ml-2" role="status">Enregistré</span> }
        }
      </section>
    }
  `,
})
export class CustomValuesPanelComponent {
  private readonly definitions = inject(CustomFieldsApiService);
  private readonly api = inject(CustomValuesApiService);

  /** Type d'objet déclaré au registre (doit avoir un {@code valuesPath}). */
  readonly objectType = input.required<string>();
  /** Identifiant de l'objet. */
  readonly objectId = input.required<string>();
  /** Vrai si l'utilisateur peut modifier l'objet dans son état actuel (le serveur reste juge). */
  readonly editable = input(false);

  values: CustomFieldValues = {};
  readonly visible = signal(false);
  readonly valid = signal(true);
  readonly busy = signal(false);
  readonly saved = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const type = this.objectType();
      const id = this.objectId();
      untracked(() => this.load(type, id));
    });
  }

  /** Enregistre les valeurs ; le serveur valide, vérifie le rôle et l'état de l'objet. */
  save(): void {
    this.busy.set(true);
    this.saved.set(false);
    this.error.set(null);
    this.api.write(this.objectType(), this.objectId(), this.values).subscribe({
      next: v => { this.values = v; this.busy.set(false); this.saved.set(true); },
      error: e => { this.busy.set(false); this.error.set(e?.error?.detail ?? 'Enregistrement impossible'); },
    });
  }

  private load(type: string, id: string): void {
    this.visible.set(false);
    if (!this.api.supports(type)) {
      return;
    }
    this.definitions.definitions(type).subscribe({
      next: defs => {
        if (!defs.some(d => d.active && !d.systemField)) {
          return;
        }
        this.api.read(type, id).subscribe({
          next: v => { this.values = v; this.visible.set(true); },
          error: () => this.visible.set(false),
        });
      },
      error: () => this.visible.set(false),
    });
  }
}
