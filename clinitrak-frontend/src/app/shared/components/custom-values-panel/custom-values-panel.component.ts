import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { GdsButton, GdsCard, GdsIcon } from '@gilmotech/design-system';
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
  imports: [DynamicFieldsComponent, GdsButton, GdsCard, GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (visible()) {
      <gds-card variant="outlined">
        <section class="flex flex-col gap-4" aria-label="Champs personnalisés">
          <h3 class="m-0 text-base font-semibold text-ink">Champs personnalisés</h3>
          <app-dynamic-fields [objectType]="objectType()" [(values)]="values" [readonly]="!editable()"
                              (validChange)="valid.set($event)" />
          @if (error()) {
            <p class="m-0 text-sm text-accent-red" role="alert">{{ error() }}</p>
          }
          @if (editable()) {
            <div class="flex items-center gap-3">
              <gds-button [disabled]="!valid()" [loading]="busy()" (click)="save()">
                <gds-icon gdsIconLeading name="check" [size]="18" />
                Enregistrer
              </gds-button>
              @if (saved()) { <span class="text-sm text-accent-green" role="status">Enregistré</span> }
            </div>
          }
        </section>
      </gds-card>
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

  /** Valeurs courantes (liaison bidirectionnelle avec les champs dynamiques). */
  readonly values = signal<CustomFieldValues>({});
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
    this.api.write(this.objectType(), this.objectId(), this.values()).subscribe({
      next: v => { this.values.set(v); this.busy.set(false); this.saved.set(true); },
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
          next: v => { this.values.set(v); this.visible.set(true); },
          error: () => this.visible.set(false),
        });
      },
      error: () => this.visible.set(false),
    });
  }
}
