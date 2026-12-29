import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GdsButton, GdsCard, GdsIcon, GdsInput } from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { TenantLinksService } from '../../../core/services/tenant-links.service';

/**
 * Administration des liens externes de l'établissement (ADMIN_TENANT, SUPER_ADMIN) : adresse de DataCollect, affichée dans
 * le menu latéral dès qu'elle est renseignée. Enregistrer ou effacer met le menu à jour sans rechargement ; le message du
 * serveur (adresse refusée) est affiché tel quel.
 */
@Component({
  selector: 'app-links-admin',
  standalone: true,
  imports: [FormsModule, GdsButton, GdsCard, GdsIcon, GdsInput, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-2xl flex-col gap-6">
      <gt-page-header heading="Liens externes" subtitle="Raccourcis affichés dans le menu de tous les utilisateurs de l'établissement." />

      <gds-card variant="outlined">
        <form class="flex flex-col gap-4" (submit)="$event.preventDefault(); save()">
          <gds-input
            label="Adresse de DataCollect" type="url" name="dataCollectUrl" [maxLength]="500"
            placeholder="https://datacollect.exemple.be"
            hint="https uniquement (http seulement vers localhost), sans identifiants, 500 caractères au plus. Laisser vide pour retirer le lien du menu."
            [error]="error() ?? ''"
            [ngModel]="value()" (ngModelChange)="value.set($event)"
          />
          @if (notice()) { <p class="m-0 text-sm text-accent-green" role="status" data-testid="notice">{{ notice() }}</p> }
          <div class="flex gap-2">
            <gds-button type="submit" [loading]="busy()" [disabled]="busy() || !dirty()">
              <gds-icon gdsIconLeading name="check" [size]="18" />
              Enregistrer
            </gds-button>
            <gds-button type="button" variant="secondary" [disabled]="busy() || !links.dataCollectUrl()" (click)="clear()">Effacer</gds-button>
          </div>
        </form>
      </gds-card>
    </div>
  `,
})
export class LinksAdminComponent implements OnInit {
  protected readonly links = inject(TenantLinksService);

  readonly value = signal('');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  /** Vrai si la saisie diffère de la valeur enregistrée. */
  readonly dirty = computed(() => this.value().trim() !== (this.links.dataCollectUrl() ?? ''));

  /** Charge la valeur enregistrée. */
  ngOnInit(): void {
    this.value.set(this.links.dataCollectUrl() ?? '');
    this.links.load(v => this.value.set(v ?? ''));
  }

  /** Enregistre la saisie. */
  save(): void { this.persist(this.value()); }

  /** Efface le lien. */
  clear(): void { this.persist(null); }

  private persist(url: string | null): void {
    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.links.saveDataCollectUrl(url).subscribe({
      next: l => {
        this.busy.set(false);
        this.value.set(l.dataCollectUrl ?? '');
        this.notice.set(l.dataCollectUrl ? 'Adresse enregistrée : le lien apparaît dans le menu.' : 'Lien retiré du menu.');
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(e.error?.detail ?? (e.status === 403 ? 'Droits insuffisants.' : 'Enregistrement impossible.'));
      },
    });
  }
}
