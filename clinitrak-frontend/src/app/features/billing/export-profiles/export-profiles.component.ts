import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { BillingService } from '../../../core/services/billing.service';
import { hasAnyRole } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';
import {
  ExportColumnInfo, ExportDelivery, ExportDestination, ExportProfile, ExportProfileColumn, ExportSchedule,
} from '../../../core/models/billing.model';

/** Séparateurs de colonnes proposés (le serveur n'en admet pas d'autres). */
export const DELIMITERS = [
  { value: ';', label: 'Point-virgule ;' },
  { value: ',', label: 'Virgule ,' },
  { value: '\t', label: 'Tabulation' },
  { value: '|', label: 'Barre verticale |' },
];

/** Préfixe des codes de colonnes « champ personnalisé » (contrat du billing-service : {@code custom:<clé>}). */
const CUSTOM_COLUMN_PREFIX = 'custom:';

/** @param code code de colonne @returns vrai pour une colonne de champ personnalisé */
function isCustomColumn(code: string): boolean {
  return code.startsWith(CUSTOM_COLUMN_PREFIX) && code.length > CUSTOM_COLUMN_PREFIX.length;
}

/**
 * Profils d'export comptable : le métier choisit et ordonne les colonnes, renomme les en-têtes, règle le format et les
 * séparateurs, sauvegarde le profil sous un nom, puis télécharge un export sur une période, l'envoie vers un webhook
 * ou le planifie. Le serveur revalide tout.
 */
@Component({
  selector: 'app-export-profiles',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect, GtAlert, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-5xl flex-col gap-4">
      <gt-page-header heading="Profils d’export comptable">
        <a routerLink="/billing" class="no-underline"><gds-button variant="ghost">Retour à la liste</gds-button></a>
      </gt-page-header>

      @if (message()) { <gt-alert [variant]="isError() ? 'danger' : 'success'">{{ message() }}</gt-alert> }

      <gds-card variant="outlined">
        <section class="flex flex-col gap-3" aria-label="Profils sauvegardés">
          <div class="flex items-center justify-between">
            <h3 class="m-0 text-base font-semibold text-ink">Profils sauvegardés</h3>
            <gds-button variant="secondary" size="sm" (click)="newProfile()"><gds-icon gdsIconLeading name="plus" [size]="16" />Nouveau profil</gds-button>
          </div>
          @for (p of profiles(); track p.id) {
            <div class="flex items-center justify-between border-b border-border py-2 text-sm text-ink">
              <span><b>{{ p.name }}</b> — {{ p.format }}, {{ p.columns.length }} colonne(s){{ p.description ? ' — ' + p.description : '' }}</span>
              <span class="flex gap-1">
                <gds-button variant="ghost" size="sm" (click)="edit(p)">Modifier</gds-button>
                <gds-button variant="ghost" size="sm" (click)="remove(p)">Supprimer</gds-button>
              </span>
            </div>
          } @empty {
            <p class="m-0 text-sm text-ink-soft">Aucun profil : créez-en un pour choisir vos colonnes.</p>
          }
        </section>
      </gds-card>

      @if (draft(); as d) {
        <gds-card variant="outlined">
          <section class="flex flex-col gap-4" [attr.aria-label]="d.id ? 'Modifier le profil' : 'Nouveau profil'">
            <h3 class="m-0 text-base font-semibold text-ink">{{ d.id ? 'Modifier le profil' : 'Nouveau profil' }}</h3>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
              <gds-input class="md:col-span-2" label="Nom *" [ngModel]="d.name" (ngModelChange)="d.name = $event ?? ''" />
              <gds-select label="Format" [options]="formatOptions" optionLabel="label" optionValue="value" [ngModel]="d.format" (ngModelChange)="d.format = $event" />
              <gds-input class="md:col-span-3" label="Description" [ngModel]="d.description" (ngModelChange)="d.description = $event" />
              <gds-select label="Une ligne par" [options]="granularityOptions" optionLabel="label" optionValue="value" [ngModel]="d.granularity" (ngModelChange)="setGranularity($event)" />
              @if (d.format === 'csv') {
                <gds-select label="Séparateur de colonnes" [options]="delimiters" optionLabel="label" optionValue="value" [ngModel]="d.delimiter" (ngModelChange)="d.delimiter = $event" />
                <gds-select label="Séparateur décimal" [options]="decimalOptions" optionLabel="label" optionValue="value" [ngModel]="d.decimalSeparator" (ngModelChange)="d.decimalSeparator = $event" />
              }
              <gds-checkbox class="md:col-span-3" label="Montants des notes de crédit en négatif" [ngModel]="d.creditNoteNegative" (ngModelChange)="d.creditNoteNegative = !!$event" />
            </div>

            <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h4 class="m-0 mb-2 text-sm font-semibold text-ink">Colonnes disponibles</h4>
                <div class="flex max-h-80 flex-col gap-1 overflow-auto rounded-control border border-border p-2">
                  @for (c of availableFixed(); track c.code) {
                    <div class="flex items-center justify-between text-sm text-ink">
                      {{ c.label }}
                      <gds-button variant="ghost" size="sm" iconOnly [ariaLabel]="'Ajouter ' + c.label" (click)="add(c)"><gds-icon name="plus" [size]="16" /></gds-button>
                    </div>
                  }
                  @if (availableCustom().length > 0) {
                    <h5 class="m-0 pt-2 text-xs font-semibold uppercase text-ink-soft">Champs personnalisés</h5>
                    @for (c of availableCustom(); track c.code) {
                      <div class="flex items-center justify-between text-sm text-ink">
                        {{ c.label }}
                        <gds-button variant="ghost" size="sm" iconOnly [ariaLabel]="'Ajouter ' + c.label" (click)="add(c)"><gds-icon name="plus" [size]="16" /></gds-button>
                      </div>
                    }
                  }
                </div>
              </div>
              <div>
                <h4 class="m-0 mb-2 text-sm font-semibold text-ink">Colonnes exportées (dans l’ordre)</h4>
                <div class="flex max-h-80 flex-col gap-1 overflow-auto rounded-control border border-border p-2">
                  @for (col of d.columns; track col.code; let i = $index) {
                    <div class="flex items-center gap-1 text-sm text-ink">
                      <span class="w-40 truncate" [title]="label(col.code)">{{ label(col.code) }}</span>
                      <gds-input class="flex-1" [ariaLabel]="'En-tête de ' + label(col.code)" placeholder="En-tête (par défaut : libellé)" [ngModel]="col.header" (ngModelChange)="col.header = $event" />
                      <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Monter" [disabled]="i === 0" (click)="move(i, -1)"><gds-icon name="chevron-left" [size]="16" /></gds-button>
                      <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Descendre" [disabled]="i === d.columns.length - 1" (click)="move(i, 1)"><gds-icon name="chevron-right" [size]="16" /></gds-button>
                      <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Retirer la colonne" (click)="removeColumn(i)"><gds-icon name="x" [size]="16" /></gds-button>
                    </div>
                  } @empty {
                    <p class="m-0 text-xs text-ink-soft">Ajoutez des colonnes depuis la liste de gauche.</p>
                  }
                </div>
              </div>
            </div>

            <div class="flex justify-end gap-2">
              <gds-button variant="ghost" (click)="draft.set(null)">Annuler</gds-button>
              <gds-button [loading]="busy()" [disabled]="!valid() || busy()" (click)="save()"><gds-icon gdsIconLeading name="check" [size]="18" />Enregistrer le profil</gds-button>
            </div>
          </section>
        </gds-card>
      }

      <gds-card variant="outlined">
        <section class="flex flex-col gap-3" aria-label="Exporter une période">
          <h3 class="m-0 text-base font-semibold text-ink">Exporter une période</h3>
          <div class="grid grid-cols-1 items-end gap-3 md:grid-cols-4">
            <gds-select label="Profil" [options]="profileOptions()" optionLabel="label" optionValue="value" [ngModel]="runProfileId" (ngModelChange)="runProfileId = $event ?? ''" />
            <gds-input label="Du" type="date" [ngModel]="from" (ngModelChange)="from = $event ?? ''" />
            <gds-input label="Au" type="date" [ngModel]="to" (ngModelChange)="to = $event ?? ''" />
            <gds-button [disabled]="!runProfileId || !from || !to || busy()" (click)="run()"><gds-icon gdsIconLeading name="download" [size]="18" />Télécharger</gds-button>
          </div>
          <p class="m-0 text-xs text-ink-soft">Documents numérotés dont la date d’émission est dans la période (un an maximum).</p>
        </section>
      </gds-card>

      <gds-card variant="outlined">
        <section class="flex flex-col gap-3" aria-label="Destinations">
          <div class="flex items-center justify-between">
            <h3 class="m-0 text-base font-semibold text-ink">Destinations (webhook HTTPS)</h3>
            @if (isAdmin()) {
              <gds-button variant="secondary" size="sm" (click)="newDestination()"><gds-icon gdsIconLeading name="plus" [size]="16" />Nouvelle destination</gds-button>
            }
          </div>
          <p class="m-0 text-xs text-ink-soft">
            Le fichier est envoyé en POST vers l’adresse indiquée. Le jeton est chiffré côté serveur et ne s’affiche plus après enregistrement.
            Seules les adresses https publiques sont acceptées (réseau interne refusé sauf réglage serveur).
          </p>
          @for (d of destinations(); track d.id) {
            <div class="flex items-center justify-between border-b border-border py-2 text-sm text-ink">
              <span><b>{{ d.name }}</b> — {{ d.url }} <span class="text-xs text-ink-soft">({{ d.hasToken ? 'jeton enregistré' : 'sans jeton' }})</span></span>
              @if (isAdmin()) {
                <span class="flex gap-1">
                  <gds-button variant="ghost" size="sm" (click)="editDestination(d)">Modifier</gds-button>
                  <gds-button variant="ghost" size="sm" (click)="removeDestination(d)">Supprimer</gds-button>
                </span>
              }
            </div>
          } @empty {
            <p class="m-0 text-sm text-ink-soft">Aucune destination.</p>
          }

          @if (destDraft(); as dd) {
            <div class="grid grid-cols-1 gap-3 rounded-control border border-border p-3 md:grid-cols-2">
              <gds-input label="Nom *" [ngModel]="dd.name" (ngModelChange)="dd.name = $event ?? ''" />
              <gds-input label="URL (https) *" placeholder="https://…" [ngModel]="dd.url" (ngModelChange)="dd.url = $event ?? ''" />
              <gds-input label="En-tête d’authentification" [ngModel]="dd.headerName" (ngModelChange)="dd.headerName = $event" />
              <gds-input [label]="'Valeur / jeton ' + (dd.id && dd.hasToken ? '(laisser vide = conserver)' : '')" type="password" autocomplete="off" [ngModel]="destToken" (ngModelChange)="destToken = $event ?? ''" />
              @if (dd.id && dd.hasToken) {
                <gds-checkbox class="md:col-span-2" label="Supprimer le jeton enregistré" [ngModel]="destClearToken" (ngModelChange)="destClearToken = !!$event" />
              }
              <div class="md:col-span-2">
                <gds-input [label]="'Secret de signature (optionnel, 16 caractères minimum) ' + (dd.id && dd.hasSigningSecret ? '(laisser vide = conserver)' : '')" type="password" autocomplete="off" [ngModel]="destSigningSecret" (ngModelChange)="destSigningSecret = $event ?? ''" />
                <p class="m-0 mt-1 text-xs text-ink-soft">Le destinataire peut vérifier l’origine du fichier avec l’en-tête X-CliniTrak-Signature (HMAC-SHA256 de « horodatage.contenu »).</p>
              </div>
              @if (dd.id && dd.hasSigningSecret) {
                <gds-checkbox class="md:col-span-2" label="Supprimer le secret de signature enregistré" [ngModel]="destClearSigning" (ngModelChange)="destClearSigning = !!$event" />
              }
              <div class="flex justify-end gap-2 md:col-span-2">
                <gds-button variant="ghost" (click)="destDraft.set(null)">Annuler</gds-button>
                <gds-button [disabled]="!dd.name.trim() || !dd.url.trim() || busy()" (click)="saveDestination()">Enregistrer</gds-button>
              </div>
            </div>
          }

          <div class="grid grid-cols-1 items-end gap-3 pt-2 md:grid-cols-4">
            <gds-select class="md:col-span-3" label="Envoyer le profil et la période ci-dessus vers" [options]="destinationOptions()" optionLabel="label" optionValue="value" [ngModel]="sendDestinationId" (ngModelChange)="sendDestinationId = $event ?? ''" />
            <gds-button [disabled]="!runProfileId || !sendDestinationId || !from || !to || busy()" (click)="send()"><gds-icon gdsIconLeading name="send" [size]="18" />Envoyer</gds-button>
          </div>
        </section>
      </gds-card>

      <gds-card variant="outlined">
        <section class="flex flex-col gap-3" aria-label="Envois planifiés">
          <div class="flex items-center justify-between">
            <h3 class="m-0 text-base font-semibold text-ink">Envois planifiés</h3>
            @if (isAdmin()) {
              <gds-button variant="secondary" size="sm" (click)="newSchedule()"><gds-icon gdsIconLeading name="plus" [size]="16" />Planifier un envoi</gds-button>
            }
          </div>
          <p class="m-0 text-xs text-ink-soft">
            Chaque mois, à partir du jour choisi, le profil est envoyé pour le mois précédent complet (traitement quotidien à 4 h 30).
            Un envoi réussi n’est jamais rejoué le même mois ; un échec est retenté le lendemain. Un jour dépassé à la création ne déclenche pas d’envoi immédiat.
          </p>
          @for (s of schedules(); track s.id) {
            <div class="flex items-center justify-between border-b border-border py-2 text-sm text-ink">
              <span>
                <b>{{ s.profileName ?? 'Profil supprimé' }}</b> → {{ s.destinationName ?? 'destination supprimée' }}, le {{ s.dayOfMonth }} du mois
                @if (!s.enabled) { <span class="text-xs text-accent-amber">(suspendu)</span> }
                <span class="text-xs text-ink-soft">{{ s.lastRunOn ? '— dernier envoi réussi le ' + s.lastRunOn : '' }}</span>
              </span>
              @if (isAdmin()) {
                <span class="flex gap-1">
                  <gds-button variant="ghost" size="sm" (click)="editSchedule(s)">Modifier</gds-button>
                  <gds-button variant="ghost" size="sm" (click)="removeSchedule(s)">Supprimer</gds-button>
                </span>
              }
            </div>
          } @empty {
            <p class="m-0 text-sm text-ink-soft">Aucun envoi planifié.</p>
          }
          @if (scheduleDraft(); as sd) {
            <div class="grid grid-cols-1 items-end gap-3 rounded-control border border-border p-3 md:grid-cols-4">
              <gds-select label="Profil *" [options]="profileOptions()" optionLabel="label" optionValue="value" [ngModel]="sd.profileId" (ngModelChange)="sd.profileId = $event ?? ''" />
              <gds-select label="Destination *" [options]="destinationOptions()" optionLabel="label" optionValue="value" [ngModel]="sd.destinationId" (ngModelChange)="sd.destinationId = $event ?? ''" />
              <gds-input-number label="Jour du mois (1–28)" [min]="1" [max]="28" [ngModel]="sd.dayOfMonth" (ngModelChange)="sd.dayOfMonth = $event" />
              <gds-checkbox label="Actif" [ngModel]="sd.enabled" (ngModelChange)="sd.enabled = !!$event" />
              <div class="flex justify-end gap-2 md:col-span-4">
                <gds-button variant="ghost" (click)="scheduleDraft.set(null)">Annuler</gds-button>
                <gds-button [disabled]="!scheduleValid() || busy()" (click)="saveSchedule()">Enregistrer</gds-button>
              </div>
            </div>
          }
        </section>
      </gds-card>

      <gds-card variant="outlined">
        <section class="flex flex-col gap-2" aria-label="Derniers envois">
          <h3 class="m-0 text-base font-semibold text-ink">Derniers envois</h3>
          @for (x of deliveries(); track x.id) {
            <div class="flex justify-between border-b border-border py-1 text-sm text-ink">
              <span>{{ x.createdAt | date:'dd/MM/yyyy HH:mm' }} — {{ x.profileName }} → {{ x.destinationName }} ({{ x.periodFrom }} au {{ x.periodTo }}){{ x.trigger === 'SCHEDULED' ? ' · planifié' : '' }}</span>
              <span [class]="x.status === 'SENT' ? 'text-accent-green' : 'text-accent-red'">
                {{ x.status === 'SENT' ? 'Envoyé' : 'Échec' }}{{ x.httpStatus ? ' (HTTP ' + x.httpStatus + ')' : '' }}{{ x.attempts > 1 ? ' · ' + x.attempts + ' tentatives' : '' }}{{ x.error ? ' — ' + x.error : '' }}
              </span>
            </div>
          } @empty {
            <p class="m-0 text-sm text-ink-soft">Aucun envoi pour l’instant.</p>
          }
        </section>
      </gds-card>
    </div>

    <gds-modal [open]="!!ask()" [heading]="ask()?.title ?? ''" size="sm" closeLabel="Fermer" (dismiss)="ask.set(null)">
      <p class="m-0 text-sm text-ink">{{ ask()?.message }}</p>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="ask.set(null)">Retour</gds-button>
        <gds-button (click)="confirmAsk()">{{ ask()?.label }}</gds-button>
      </div>
    </gds-modal>
  `,
})
export class ExportProfilesComponent implements OnInit {
  private readonly billing = inject(BillingService);

  readonly delimiters = DELIMITERS;
  readonly catalogue = signal<ExportColumnInfo[]>([]);
  readonly profiles = signal<ExportProfile[]>([]);
  readonly draft = signal<ExportProfile | null>(null);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  readonly isError = signal(false);
  readonly destinations = signal<ExportDestination[]>([]);
  readonly deliveries = signal<ExportDelivery[]>([]);
  readonly destDraft = signal<ExportDestination | null>(null);
  /** La création et la modification des destinations (secret, sortie de données) sont réservées aux administrateurs ; le serveur fait foi. */
  readonly isAdmin = hasAnyRole(SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN);
  readonly schedules = signal<ExportSchedule[]>([]);
  /** Demande de confirmation en cours (suppression ou envoi hors de CliniTrak). */
  readonly ask = signal<{ title: string; message: string; label: string; action: () => void } | null>(null);
  /** Options des listes déroulantes. */
  readonly formatOptions = [{ value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }];
  readonly granularityOptions = [{ value: 'LINE', label: 'ligne de facture' }, { value: 'DOCUMENT', label: 'document' }];
  readonly decimalOptions = [{ value: '.', label: 'Point .' }, { value: ',', label: 'Virgule ,' }];
  readonly profileOptions = computed(() => this.profiles().map(p => ({ value: p.id, label: p.name })));
  readonly destinationOptions = computed(() => this.destinations().map(d => ({ value: d.id, label: d.name })));

  readonly scheduleDraft = signal<ExportSchedule | null>(null);
  destToken = '';
  destClearToken = false;
  destSigningSecret = '';
  destClearSigning = false;
  sendDestinationId = '';
  runProfileId = '';
  from = '';
  to = '';

  /** Colonnes du catalogue pas encore choisies (et compatibles avec la granularité du profil en cours). */
  readonly available = computed(() => {
    const d = this.draft();
    if (!d) {
      return [];
    }
    const chosen = new Set(d.columns.map(c => c.code));
    return this.catalogue().filter(c => !chosen.has(c.code) && (d.granularity === 'LINE' || c.level === 'DOCUMENT'));
  });

  /** Colonnes fixes disponibles. */
  readonly availableFixed = computed(() => this.available().filter(c => !isCustomColumn(c.code)));

  /** Colonnes de champs personnalisés disponibles (code {@code custom:<clé>}, niveau document). */
  readonly availableCustom = computed(() => this.available().filter(c => isCustomColumn(c.code)));

  ngOnInit(): void {
    const year = new Date().getFullYear();
    this.from = `${year}-01-01`;
    this.to = `${year}-12-31`;
    this.billing.exportColumns().subscribe({ next: c => this.catalogue.set(c), error: e => this.fail(e, 'Catalogue indisponible') });
    this.reload();
    this.reloadDestinations();
    this.reloadDeliveries();
    this.reloadSchedules();
  }

  /** Recharge les envois planifiés. */
  reloadSchedules(): void {
    this.billing.exportSchedules().subscribe({ next: s => this.schedules.set(s), error: () => this.schedules.set([]) });
  }

  /** Recharge les destinations. */
  reloadDestinations(): void {
    this.billing.exportDestinations().subscribe({ next: d => this.destinations.set(d), error: e => this.fail(e, 'Destinations indisponibles') });
  }

  /** Recharge l'historique des envois. */
  reloadDeliveries(): void {
    this.billing.exportDeliveries().subscribe({ next: d => this.deliveries.set(d), error: () => this.deliveries.set([]) });
  }

  /** Recharge les profils. */
  reload(): void {
    this.billing.exportProfiles().subscribe({ next: p => this.profiles.set(p), error: e => this.fail(e, 'Chargement impossible') });
  }

  /** Démarre un profil vide. */
  newProfile(): void {
    this.draft.set({
      name: '', description: null, format: 'csv', granularity: 'LINE', delimiter: ';', decimalSeparator: '.',
      creditNoteNegative: true, columns: [],
    });
  }

  /** @param p profil à modifier (copie de travail) */
  edit(p: ExportProfile): void {
    this.draft.set({ ...p, columns: p.columns.map(c => ({ ...c })) });
  }

  /** @param label libellé du catalogue pour un code */
  label(code: string): string {
    const known = this.catalogue().find(c => c.code === code)?.label;
    if (known) {
      return known;
    }
    // champ désactivé ou devenu illisible : on affiche la clé plutôt que le code technique
    return isCustomColumn(code) ? code.substring(CUSTOM_COLUMN_PREFIX.length) : code;
  }

  /** @param c colonne à ajouter en fin de liste */
  add(c: ExportColumnInfo): void {
    this.draft.update(d => (d ? { ...d, columns: [...d.columns, { code: c.code, header: null }] } : d));
  }

  /** @param index rang à retirer */
  removeColumn(index: number): void {
    this.draft.update(d => (d ? { ...d, columns: d.columns.filter((_, i) => i !== index) } : d));
  }

  /** @param index rang @param delta -1 (monter) ou +1 (descendre) */
  move(index: number, delta: number): void {
    this.draft.update(d => {
      if (!d) {
        return d;
      }
      const cols = [...d.columns];
      [cols[index], cols[index + delta]] = [cols[index + delta], cols[index]];
      return { ...d, columns: cols };
    });
  }

  /** Passer en granularité DOCUMENT retire les colonnes de niveau ligne. */
  setGranularity(value: 'LINE' | 'DOCUMENT'): void {
    this.draft.update(d => {
      if (!d) {
        return d;
      }
      const lineCodes = new Set(this.catalogue().filter(c => c.level === 'LINE').map(c => c.code));
      return { ...d, granularity: value, columns: value === 'DOCUMENT' ? d.columns.filter(c => !lineCodes.has(c.code)) : d.columns };
    });
  }

  /** Nom renseigné, au moins une colonne, séparateurs distincts : le serveur revalide. */
  valid(): boolean {
    const d = this.draft();
    return !!d && d.name.trim().length > 0 && d.columns.length > 0 && !(d.format === 'csv' && d.delimiter === d.decimalSeparator);
  }

  /** Enregistre le profil en cours. */
  save(): void {
    const d = this.draft();
    if (!d || !this.valid()) {
      return;
    }
    const body: ExportProfile = {
      ...d, name: d.name.trim(), description: d.description?.trim() || null,
      columns: d.columns.map((c: ExportProfileColumn) => ({ code: c.code, header: c.header?.trim() || null })),
    };
    this.busy.set(true);
    this.billing.saveExportProfile(body).subscribe({
      next: saved => {
        this.busy.set(false);
        this.draft.set(null);
        this.runProfileId = saved.id ?? '';
        this.show('Profil enregistré', false);
        this.reload();
      },
      error: e => { this.busy.set(false); this.fail(e, 'Enregistrement impossible'); },
    });
  }

  /** @param p profil à supprimer */
  remove(p: ExportProfile): void {
    if (!p.id) {
      return;
    }
    const id = p.id;
    this.ask.set({
      title: 'Supprimer le profil', message: `Supprimer le profil « ${p.name} » ?`, label: 'Supprimer',
      action: () => this.billing.deleteExportProfile(id).subscribe({
        next: () => { this.show('Profil supprimé', false); this.reload(); },
        error: e => this.fail(e, 'Suppression impossible'),
      }),
    });
  }

  /** Télécharge l'export de la période selon le profil choisi. */
  run(): void {
    const p = this.profiles().find(x => x.id === this.runProfileId);
    if (!p?.id) {
      return;
    }
    this.busy.set(true);
    this.billing.runExportProfile(p.id, this.from, this.to).subscribe({
      next: blob => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${p.name.replace(/[^A-Za-z0-9._-]+/g, '_')}_${this.from}_${this.to}.${p.format}`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: e => { this.busy.set(false); this.fail(e, 'Export impossible'); },
    });
  }

  /** Démarre une destination vide. */
  newDestination(): void {
    this.destToken = '';
    this.destClearToken = false;
    this.destSigningSecret = '';
    this.destClearSigning = false;
    this.destDraft.set({ name: '', url: '', headerName: 'Authorization' });
  }

  /** @param d destination à modifier (le jeton n'est jamais relu) */
  editDestination(d: ExportDestination): void {
    this.destToken = '';
    this.destClearToken = false;
    this.destSigningSecret = '';
    this.destClearSigning = false;
    this.destDraft.set({ ...d });
  }

  /** Enregistre la destination en cours. */
  saveDestination(): void {
    const d = this.destDraft();
    if (!d) {
      return;
    }
    this.busy.set(true);
    this.billing.saveExportDestination(d.id, {
      name: d.name.trim(), url: d.url.trim(), headerName: d.headerName?.trim() || null,
      token: this.destToken.trim() || null, clearToken: this.destClearToken,
      signingSecret: this.destSigningSecret.trim() || null, clearSigningSecret: this.destClearSigning,
    }).subscribe({
      next: () => {
        this.busy.set(false);
        this.destToken = '';
        this.destSigningSecret = '';
        this.destDraft.set(null);
        this.show('Destination enregistrée', false);
        this.reloadDestinations();
      },
      error: e => { this.busy.set(false); this.fail(e, 'Enregistrement impossible'); },
    });
  }

  /** @param d destination à supprimer */
  removeDestination(d: ExportDestination): void {
    if (!d.id) {
      return;
    }
    const id = d.id;
    this.ask.set({
      title: 'Supprimer la destination', message: `Supprimer la destination « ${d.name} » ?`, label: 'Supprimer',
      action: () => this.billing.deleteExportDestination(id).subscribe({
        next: () => { this.show('Destination supprimée', false); this.reloadDestinations(); },
        error: e => this.fail(e, 'Suppression impossible'),
      }),
    });
  }

  /** Démarre une planification vide (le 5 du mois par défaut). */
  newSchedule(): void {
    this.scheduleDraft.set({ profileId: '', destinationId: '', dayOfMonth: 5, enabled: true });
  }

  /** @param s planification à modifier (copie de travail) */
  editSchedule(s: ExportSchedule): void {
    this.scheduleDraft.set({ ...s });
  }

  /** @returns vrai si la planification en cours est complète et le jour valide */
  scheduleValid(): boolean {
    const s = this.scheduleDraft();
    return !!s && !!s.profileId && !!s.destinationId && Number.isInteger(s.dayOfMonth) && s.dayOfMonth >= 1 && s.dayOfMonth <= 28;
  }

  /** Enregistre la planification en cours. */
  saveSchedule(): void {
    const s = this.scheduleDraft();
    if (!s || !this.scheduleValid()) {
      return;
    }
    this.busy.set(true);
    this.billing.saveExportSchedule(s).subscribe({
      next: () => { this.busy.set(false); this.scheduleDraft.set(null); this.show('Envoi planifié enregistré', false); this.reloadSchedules(); },
      error: e => { this.busy.set(false); this.fail(e, 'Enregistrement impossible'); },
    });
  }

  /** @param s planification à supprimer */
  removeSchedule(s: ExportSchedule): void {
    if (!s.id) {
      return;
    }
    const id = s.id;
    this.ask.set({
      title: 'Supprimer l’envoi planifié', message: 'Supprimer cet envoi planifié ?', label: 'Supprimer',
      action: () => this.billing.deleteExportSchedule(id).subscribe({
        next: () => { this.show('Envoi planifié supprimé', false); this.reloadSchedules(); },
        error: e => this.fail(e, 'Suppression impossible'),
      }),
    });
  }

  /** Envoie l'export de la période, après confirmation (les données quittent CliniTrak). */
  send(): void {
    const p = this.profiles().find(x => x.id === this.runProfileId);
    const d = this.destinations().find(x => x.id === this.sendDestinationId);
    if (!p?.id || !d?.id) {
      return;
    }
    const profileId = p.id;
    const destinationId = d.id;
    this.ask.set({
      title: 'Envoyer l’export', label: 'Envoyer',
      message: `Envoyer l’export « ${p.name} » du ${this.from} au ${this.to} vers « ${d.name} » ? Les données quittent CliniTrak.`,
      action: () => {
        this.busy.set(true);
        this.billing.sendExport(profileId, destinationId, this.from, this.to).subscribe({
          next: r => {
            this.busy.set(false);
            this.show(r.status === 'SENT' ? 'Export envoyé' : `Envoi échoué : ${r.error ?? 'erreur inconnue'}`, r.status !== 'SENT');
            this.reloadDeliveries();
          },
          error: e => { this.busy.set(false); this.fail(e, 'Envoi impossible'); },
        });
      },
    });
  }

  /** Exécute l'action confirmée. */
  confirmAsk(): void {
    const a = this.ask();
    this.ask.set(null);
    a?.action();
  }

  private fail(e: HttpErrorResponse, fallback: string): void {
    if (e.error instanceof Blob) {
      e.error.text().then(t => {
        try { this.show(JSON.parse(t).detail ?? fallback, true); } catch { this.show(fallback, true); }
      });
    } else {
      this.show(e.error?.detail ?? fallback, true);
    }
  }

  private show(text: string, error: boolean): void {
    this.message.set(text);
    this.isError.set(error);
  }
}
