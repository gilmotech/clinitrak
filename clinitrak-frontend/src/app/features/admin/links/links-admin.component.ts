import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { TenantLinksService } from '../../../core/services/tenant-links.service';

/**
 * Administration des liens externes de l'établissement (ADMIN_TENANT, SUPER_ADMIN) : adresse de DataCollect, affichée dans
 * le menu latéral dès qu'elle est renseignée. Enregistrer ou effacer met le menu à jour sans rechargement ; le message du
 * serveur (adresse refusée) est affiché tel quel.
 */
@Component({
  selector: 'app-links-admin',
  standalone: true,
  template: `
    <div class="tw-space-y-4 tw-max-w-2xl">
      <div>
        <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Liens externes</h2>
        <p class="tw-text-sm tw-text-gray-600 tw-mt-1">Raccourcis affichés dans le menu de tous les utilisateurs de l'établissement.</p>
      </div>

      <form class="tw-bg-white tw-border tw-border-gray-200 tw-rounded-xl tw-p-4 tw-space-y-3" (submit)="$event.preventDefault(); save()">
        <label for="dc-url" class="tw-block tw-text-sm tw-font-medium">Adresse de DataCollect</label>
        <input id="dc-url" type="url" [value]="value()" (input)="value.set($any($event.target).value)" maxlength="500"
               placeholder="https://datacollect.exemple.be"
               class="tw-w-full tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm" />
        <p class="tw-text-xs tw-text-gray-600">https uniquement (http seulement vers localhost), sans identifiants, 500 caractères au plus. Laisser vide pour retirer le lien du menu.</p>
        @if (error()) { <p class="tw-text-sm tw-text-red-700" role="alert" data-testid="error">{{ error() }}</p> }
        @if (notice()) { <p class="tw-text-sm tw-text-green-700" role="status" data-testid="notice">{{ notice() }}</p> }
        <div class="tw-flex tw-gap-2">
          <button type="submit" [disabled]="busy() || !dirty()" class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50">Enregistrer</button>
          <button type="button" (click)="clear()" [disabled]="busy() || !links.dataCollectUrl()" class="tw-px-3 tw-py-1.5 tw-rounded tw-border tw-text-sm disabled:tw-opacity-50">Effacer</button>
        </div>
      </form>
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
