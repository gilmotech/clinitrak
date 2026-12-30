import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { GdsButton, GdsIcon } from '@gilmotech/design-system';
import { CustomFieldValues, FieldDefinition } from '../../../core/custom-fields/custom-fields.model';
import { ExchangeService } from '../../../core/services/exchange.service';
import { ExchangeStatus } from '../../../core/models/exchange.model';
import { DynamicFieldsComponent } from '../../../shared/components/dynamic-fields/dynamic-fields.component';

/**
 * Champs configurables d'une demande, côté portail externe. Charge les définitions ouvertes au rôle externe de l'appelant et
 * les valeurs de la demande par l'API du portail ({@code /requests/{id}/custom-values}), et n'affiche rien s'il n'y a aucun
 * champ ouvert. Modifiable seulement à l'état brouillon ou « informations demandées » et si au moins un champ est saisissable ;
 * le serveur reste le juge (409 hors de ces états).
 */
@Component({
  selector: 'app-request-custom-fields',
  standalone: true,
  imports: [DynamicFieldsComponent, GdsButton, GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (definitions().length > 0) {
      <section class="mb-4 flex flex-col gap-3" aria-label="Informations complémentaires">
        <p class="m-0 text-xs font-semibold uppercase text-ink-faint">Informations complémentaires</p>
        <app-dynamic-fields objectType="EXCHANGE_REQUEST" [definitions]="definitions()" [(values)]="values"
                            [readonly]="!editable()" (validChange)="valid.set($event)" />
        @if (error()) {
          <p class="m-0 text-sm text-accent-red" role="alert">{{ error() }}</p>
        }
        @if (editable()) {
          <div class="flex items-center gap-3">
            <gds-button size="sm" [disabled]="!valid()" [loading]="busy()" (click)="save()">
              <gds-icon gdsIconLeading name="check" [size]="16" />
              Enregistrer
            </gds-button>
            @if (saved()) { <span class="text-sm text-accent-green" role="status">Enregistré</span> }
          </div>
        }
      </section>
    }
  `,
})
export class RequestCustomFieldsComponent {
  private readonly exchange = inject(ExchangeService);

  /** Identifiant de la demande (la sienne). */
  readonly requestId = input.required<string>();
  /** Statut de la demande : l'écriture n'est offerte qu'en brouillon ou informations demandées. */
  readonly status = input.required<ExchangeStatus>();

  readonly definitions = signal<FieldDefinition[]>([]);
  readonly values = signal<CustomFieldValues>({});
  readonly valid = signal(true);
  readonly busy = signal(false);
  readonly saved = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.requestId();
      untracked(() => this.load(id));
    });
  }

  /** @returns vrai si le statut le permet et qu'au moins un champ est saisissable par ce rôle externe */
  editable(): boolean {
    const open = this.status() === ExchangeStatus.DRAFT || this.status() === ExchangeStatus.MORE_INFO;
    return open && this.definitions().some(d => d.writable === true);
  }

  /** Enregistre les valeurs ; le serveur valide et refuse hors statut modifiable. */
  save(): void {
    this.busy.set(true);
    this.saved.set(false);
    this.error.set(null);
    this.exchange.putCustomValues(this.requestId(), this.values()).subscribe({
      next: v => { this.values.set(v); this.busy.set(false); this.saved.set(true); },
      error: e => { this.busy.set(false); this.error.set(e?.error?.detail ?? 'Enregistrement impossible'); },
    });
  }

  private load(id: string): void {
    this.definitions.set([]);
    this.saved.set(false);
    this.error.set(null);
    this.exchange.getCustomFieldDefinitions().subscribe({
      next: defs => {
        if (defs.length === 0) {
          return;
        }
        this.exchange.getCustomValues(id).subscribe({
          next: v => { this.values.set(v); this.definitions.set(defs); },
          error: () => this.definitions.set([]),
        });
      },
      error: () => this.definitions.set([]),
    });
  }
}
