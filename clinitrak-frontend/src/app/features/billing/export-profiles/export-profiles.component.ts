import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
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

/**
 * Profils d'export comptable : le métier choisit et ordonne les colonnes, renomme les en-têtes, règle le format et les
 * séparateurs, sauvegarde le profil sous un nom, puis télécharge un export sur une période. Le serveur revalide tout.
 */
/** Préfixe des codes de colonnes « champ personnalisé » (contrat du billing-service : {@code custom:<clé>}). */
const CUSTOM_COLUMN_PREFIX = 'custom:';

/** @param code code de colonne @returns vrai pour une colonne de champ personnalisé */
function isCustomColumn(code: string): boolean {
  return code.startsWith(CUSTOM_COLUMN_PREFIX) && code.length > CUSTOM_COLUMN_PREFIX.length;
}

@Component({
  selector: 'app-export-profiles',
  standalone: true,
  imports: [CommonModule, DatePipe, FormsModule, RouterLink, ButtonModule],
  template: `
    <div class="tw-space-y-6 tw-max-w-5xl">
      <div class="tw-flex tw-items-center tw-justify-between">
        <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Profils d'export comptable</h2>
        <a routerLink="/billing" class="tw-text-sm tw-text-blue-600">← Retour à la liste</a>
      </div>

      @if (message()) {
        <div class="tw-p-3 tw-rounded-lg tw-text-sm" [class]="isError() ? 'tw-bg-red-50 tw-text-red-700' : 'tw-bg-green-50 tw-text-green-700'">{{ message() }}</div>
      }

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <div class="tw-flex tw-items-center tw-justify-between">
          <h3 class="tw-font-semibold tw-text-gray-700">Profils sauvegardés</h3>
          <p-button label="Nouveau profil" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true" (onClick)="newProfile()" />
        </div>
        @for (p of profiles(); track p.id) {
          <div class="tw-flex tw-items-center tw-justify-between tw-border-b tw-py-2 tw-text-sm">
            <span><b>{{ p.name }}</b> — {{ p.format }}, {{ p.columns.length }} colonne(s){{ p.description ? ' — ' + p.description : '' }}</span>
            <span class="tw-flex tw-gap-1">
              <p-button label="Modifier" size="small" severity="secondary" [text]="true" (onClick)="edit(p)" />
              <p-button label="Supprimer" size="small" severity="danger" [text]="true" (onClick)="remove(p)" />
            </span>
          </div>
        } @empty {
          <p class="tw-text-sm tw-text-gray-500">Aucun profil : créez-en un pour choisir vos colonnes.</p>
        }
      </section>

      @if (draft(); as d) {
        <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-4">
          <h3 class="tw-font-semibold tw-text-gray-700">{{ d.id ? 'Modifier le profil' : 'Nouveau profil' }}</h3>
          <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-3 tw-gap-3">
            <div class="md:tw-col-span-2">
              <label class="tw-text-sm tw-font-medium">Nom *</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="d.name" />
            </div>
            <div>
              <label class="tw-text-sm tw-font-medium">Format</label>
              <select class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="d.format">
                <option value="csv">CSV</option><option value="json">JSON</option>
              </select>
            </div>
            <div class="md:tw-col-span-3">
              <label class="tw-text-sm tw-font-medium">Description</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="d.description" />
            </div>
            <div>
              <label class="tw-text-sm tw-font-medium">Une ligne par</label>
              <select class="tw-w-full tw-border tw-rounded tw-p-2" [ngModel]="d.granularity" (ngModelChange)="setGranularity($event)">
                <option value="LINE">ligne de facture</option><option value="DOCUMENT">document</option>
              </select>
            </div>
            @if (d.format === 'csv') {
              <div>
                <label class="tw-text-sm tw-font-medium">Séparateur de colonnes</label>
                <select class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="d.delimiter">
                  @for (o of delimiters; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
                </select>
              </div>
              <div>
                <label class="tw-text-sm tw-font-medium">Séparateur décimal</label>
                <select class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="d.decimalSeparator">
                  <option value=".">Point .</option><option value=",">Virgule ,</option>
                </select>
              </div>
            }
            <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm md:tw-col-span-3">
              <input type="checkbox" [(ngModel)]="d.creditNoteNegative" />
              Montants des notes de crédit en négatif
            </label>
          </div>

          <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-4">
            <div>
              <h4 class="tw-text-sm tw-font-semibold tw-mb-2">Colonnes disponibles</h4>
              <div class="tw-max-h-80 tw-overflow-auto tw-border tw-rounded tw-p-2 tw-space-y-1">
                @for (c of availableFixed(); track c.code) {
                  <div class="tw-flex tw-items-center tw-justify-between tw-text-sm">
                    <span>{{ c.label }} <span class="tw-text-xs tw-text-gray-400">{{ c.level === 'LINE' ? '(ligne)' : '' }}</span></span>
                    <p-button icon="pi pi-plus" size="small" [text]="true" (onClick)="add(c)" />
                  </div>
                }
                @if (availableCustom().length > 0) {
                  <h5 class="tw-text-xs tw-font-semibold tw-uppercase tw-text-gray-500 tw-pt-2">Champs personnalisés</h5>
                  @for (c of availableCustom(); track c.code) {
                    <div class="tw-flex tw-items-center tw-justify-between tw-text-sm">
                      <span>{{ c.label }}</span>
                      <p-button icon="pi pi-plus" size="small" [text]="true" (onClick)="add(c)" />
                    </div>
                  }
                }
              </div>
            </div>
            <div>
              <h4 class="tw-text-sm tw-font-semibold tw-mb-2">Colonnes exportées (dans l'ordre)</h4>
              <div class="tw-max-h-80 tw-overflow-auto tw-border tw-rounded tw-p-2 tw-space-y-1">
                @for (col of d.columns; track col.code; let i = $index) {
                  <div class="tw-flex tw-items-center tw-gap-1 tw-text-sm">
                    <span class="tw-w-40 tw-truncate" [title]="label(col.code)">{{ label(col.code) }}</span>
                    <input class="tw-flex-1 tw-border tw-rounded tw-p-1" placeholder="En-tête (par défaut : libellé)" [(ngModel)]="col.header" />
                    <p-button icon="pi pi-arrow-up" size="small" [text]="true" [disabled]="i === 0" (onClick)="move(i, -1)" />
                    <p-button icon="pi pi-arrow-down" size="small" [text]="true" [disabled]="i === d.columns.length - 1" (onClick)="move(i, 1)" />
                    <p-button icon="pi pi-times" size="small" severity="danger" [text]="true" (onClick)="removeColumn(i)" />
                  </div>
                } @empty {
                  <p class="tw-text-xs tw-text-gray-500">Ajoutez des colonnes depuis la liste de gauche.</p>
                }
              </div>
            </div>
          </div>

          <div class="tw-flex tw-justify-end tw-gap-2">
            <p-button label="Annuler" severity="secondary" [text]="true" (onClick)="draft.set(null)" />
            <p-button label="Enregistrer le profil" icon="pi pi-save" [loading]="busy()" [disabled]="!valid() || busy()" (onClick)="save()" />
          </div>
        </section>
      }

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <h3 class="tw-font-semibold tw-text-gray-700">Exporter une période</h3>
        <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-4 tw-gap-3 tw-items-end">
          <div>
            <label class="tw-text-sm tw-font-medium">Profil</label>
            <select class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="runProfileId">
              <option value="">— choisir —</option>
              @for (p of profiles(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }
            </select>
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">Du</label>
            <input type="date" class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="from" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">Au</label>
            <input type="date" class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="to" />
          </div>
          <p-button label="Télécharger" icon="pi pi-download" [disabled]="!runProfileId || !from || !to || busy()" (onClick)="run()" />
        </div>
        <p class="tw-text-xs tw-text-gray-500">Documents numérotés dont la date d'émission est dans la période (un an maximum).</p>
      </section>

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <div class="tw-flex tw-items-center tw-justify-between">
          <h3 class="tw-font-semibold tw-text-gray-700">Destinations (webhook HTTPS)</h3>
          @if (isAdmin()) {
            <p-button label="Nouvelle destination" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true" (onClick)="newDestination()" />
          }
        </div>
        <p class="tw-text-xs tw-text-gray-500">
          Le fichier est envoyé en POST vers l'adresse indiquée. Le jeton est chiffré côté serveur et ne s'affiche plus après enregistrement.
          Seules les adresses https publiques sont acceptées (réseau interne refusé sauf réglage serveur).
        </p>
        @for (d of destinations(); track d.id) {
          <div class="tw-flex tw-items-center tw-justify-between tw-border-b tw-py-2 tw-text-sm">
            <span><b>{{ d.name }}</b> — {{ d.url }} <span class="tw-text-xs tw-text-gray-500">({{ d.hasToken ? 'jeton enregistré' : 'sans jeton' }})</span></span>
            @if (isAdmin()) {
              <span class="tw-flex tw-gap-1">
                <p-button label="Modifier" size="small" severity="secondary" [text]="true" (onClick)="editDestination(d)" />
                <p-button label="Supprimer" size="small" severity="danger" [text]="true" (onClick)="removeDestination(d)" />
              </span>
            }
          </div>
        } @empty {
          <p class="tw-text-sm tw-text-gray-500">Aucune destination.</p>
        }

        @if (destDraft(); as dd) {
          <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-3 tw-border tw-rounded tw-p-3">
            <div>
              <label class="tw-text-sm tw-font-medium">Nom *</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="dd.name" />
            </div>
            <div>
              <label class="tw-text-sm tw-font-medium">URL (https) *</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" placeholder="https://…" [(ngModel)]="dd.url" />
            </div>
            <div>
              <label class="tw-text-sm tw-font-medium">En-tête d'authentification</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="dd.headerName" />
            </div>
            <div>
              <label class="tw-text-sm tw-font-medium">Valeur / jeton {{ dd.id && dd.hasToken ? '(laisser vide = conserver)' : '' }}</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" type="password" autocomplete="off" placeholder="Bearer …" [(ngModel)]="destToken" />
            </div>
            @if (dd.id && dd.hasToken) {
              <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm md:tw-col-span-2">
                <input type="checkbox" [(ngModel)]="destClearToken" /> Supprimer le jeton enregistré
              </label>
            }
            <div class="md:tw-col-span-2">
              <label class="tw-text-sm tw-font-medium">Secret de signature (optionnel, 16 caractères minimum) {{ dd.id && dd.hasSigningSecret ? '(laisser vide = conserver)' : '' }}</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" type="password" autocomplete="off" [(ngModel)]="destSigningSecret" />
              <p class="tw-text-xs tw-text-gray-500">Le destinataire peut vérifier l'origine du fichier avec l'en-tête X-CliniTrak-Signature (HMAC-SHA256 de « horodatage.contenu »).</p>
            </div>
            @if (dd.id && dd.hasSigningSecret) {
              <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm md:tw-col-span-2">
                <input type="checkbox" [(ngModel)]="destClearSigning" /> Supprimer le secret de signature enregistré
              </label>
            }
            <div class="md:tw-col-span-2 tw-flex tw-justify-end tw-gap-2">
              <p-button label="Annuler" severity="secondary" [text]="true" (onClick)="destDraft.set(null)" />
              <p-button label="Enregistrer" icon="pi pi-save" [disabled]="!dd.name.trim() || !dd.url.trim() || busy()" (onClick)="saveDestination()" />
            </div>
          </div>
        }

        <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-4 tw-gap-3 tw-items-end tw-pt-2">
          <div class="md:tw-col-span-3">
            <label class="tw-text-sm tw-font-medium">Envoyer le profil et la période ci-dessus vers</label>
            <select class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="sendDestinationId">
              <option value="">— choisir une destination —</option>
              @for (d of destinations(); track d.id) { <option [value]="d.id">{{ d.name }}</option> }
            </select>
          </div>
          <p-button label="Envoyer" icon="pi pi-send" [disabled]="!runProfileId || !sendDestinationId || !from || !to || busy()" (onClick)="send()" />
        </div>
      </section>

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <div class="tw-flex tw-items-center tw-justify-between">
          <h3 class="tw-font-semibold tw-text-gray-700">Envois planifiés</h3>
          @if (isAdmin()) {
            <p-button label="Planifier un envoi" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true" (onClick)="newSchedule()" />
          }
        </div>
        <p class="tw-text-xs tw-text-gray-500">
          Chaque mois, à partir du jour choisi, le profil est envoyé pour le mois précédent complet (traitement quotidien à 4 h 30).
          Un envoi réussi n'est jamais rejoué le même mois ; un échec est retenté le lendemain. Un jour dépassé à la création ne déclenche pas d'envoi immédiat.
        </p>
        @for (s of schedules(); track s.id) {
          <div class="tw-flex tw-items-center tw-justify-between tw-border-b tw-py-2 tw-text-sm">
            <span>
              <b>{{ s.profileName ?? 'Profil supprimé' }}</b> → {{ s.destinationName ?? 'destination supprimée' }}, le {{ s.dayOfMonth }} du mois
              @if (!s.enabled) { <span class="tw-text-xs tw-text-amber-700">(suspendu)</span> }
              <span class="tw-text-xs tw-text-gray-500">{{ s.lastRunOn ? '— dernier envoi réussi le ' + s.lastRunOn : '' }}</span>
            </span>
            @if (isAdmin()) {
              <span class="tw-flex tw-gap-1">
                <p-button label="Modifier" size="small" severity="secondary" [text]="true" (onClick)="editSchedule(s)" />
                <p-button label="Supprimer" size="small" severity="danger" [text]="true" (onClick)="removeSchedule(s)" />
              </span>
            }
          </div>
        } @empty {
          <p class="tw-text-sm tw-text-gray-500">Aucun envoi planifié.</p>
        }
        @if (scheduleDraft(); as sd) {
          <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-4 tw-gap-3 tw-items-end tw-border tw-rounded tw-p-3">
            <div>
              <label class="tw-text-sm tw-font-medium">Profil *</label>
              <select class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="sd.profileId">
                <option value="">—</option>
                @for (p of profiles(); track p.id) { <option [value]="p.id">{{ p.name }}</option> }
              </select>
            </div>
            <div>
              <label class="tw-text-sm tw-font-medium">Destination *</label>
              <select class="tw-w-full tw-border tw-rounded tw-p-2" [(ngModel)]="sd.destinationId">
                <option value="">—</option>
                @for (d of destinations(); track d.id) { <option [value]="d.id">{{ d.name }}</option> }
              </select>
            </div>
            <div>
              <label class="tw-text-sm tw-font-medium">Jour du mois (1–28)</label>
              <input class="tw-w-full tw-border tw-rounded tw-p-2" type="number" min="1" max="28" [(ngModel)]="sd.dayOfMonth" />
            </div>
            <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm"><input type="checkbox" [(ngModel)]="sd.enabled" /> Actif</label>
            <div class="md:tw-col-span-4 tw-flex tw-justify-end tw-gap-2">
              <p-button label="Annuler" severity="secondary" [text]="true" (onClick)="scheduleDraft.set(null)" />
              <p-button label="Enregistrer" icon="pi pi-save" [disabled]="!scheduleValid() || busy()" (onClick)="saveSchedule()" />
            </div>
          </div>
        }
      </section>

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-2">
        <h3 class="tw-font-semibold tw-text-gray-700">Derniers envois</h3>
        @for (x of deliveries(); track x.id) {
          <div class="tw-text-sm tw-flex tw-justify-between tw-border-b tw-py-1">
            <span>{{ x.createdAt | date:'dd/MM/yyyy HH:mm' }} — {{ x.profileName }} → {{ x.destinationName }} ({{ x.periodFrom }} au {{ x.periodTo }}){{ x.trigger === 'SCHEDULED' ? ' · planifié' : '' }}</span>
            <span [class]="x.status === 'SENT' ? 'tw-text-green-700' : 'tw-text-red-700'">
              {{ x.status === 'SENT' ? 'Envoyé' : 'Échec' }}{{ x.httpStatus ? ' (HTTP ' + x.httpStatus + ')' : '' }}{{ x.attempts > 1 ? ' · ' + x.attempts + ' tentatives' : '' }}{{ x.error ? ' — ' + x.error : '' }}
            </span>
          </div>
        } @empty {
          <p class="tw-text-sm tw-text-gray-500">Aucun envoi pour l'instant.</p>
        }
      </section>
    </div>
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
    if (!p.id || !window.confirm(`Supprimer le profil « ${p.name} » ?`)) {
      return;
    }
    this.billing.deleteExportProfile(p.id).subscribe({
      next: () => { this.show('Profil supprimé', false); this.reload(); },
      error: e => this.fail(e, 'Suppression impossible'),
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
    if (!d.id || !window.confirm(`Supprimer la destination « ${d.name} » ?`)) {
      return;
    }
    this.billing.deleteExportDestination(d.id).subscribe({
      next: () => { this.show('Destination supprimée', false); this.reloadDestinations(); },
      error: e => this.fail(e, 'Suppression impossible'),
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
    if (!s.id || !window.confirm('Supprimer cet envoi planifié ?')) {
      return;
    }
    this.billing.deleteExportSchedule(s.id).subscribe({
      next: () => { this.show('Envoi planifié supprimé', false); this.reloadSchedules(); },
      error: e => this.fail(e, 'Suppression impossible'),
    });
  }

  /** Envoie l'export de la période, après confirmation (les données quittent CliniTrak). */
  send(): void {
    const p = this.profiles().find(x => x.id === this.runProfileId);
    const d = this.destinations().find(x => x.id === this.sendDestinationId);
    if (!p?.id || !d?.id) {
      return;
    }
    if (!window.confirm(`Envoyer l'export « ${p.name} » du ${this.from} au ${this.to} vers « ${d.name} » ?`)) {
      return;
    }
    this.busy.set(true);
    this.billing.sendExport(p.id, d.id, this.from, this.to).subscribe({
      next: r => {
        this.busy.set(false);
        this.show(r.status === 'SENT' ? 'Export envoyé' : `Envoi échoué : ${r.error ?? 'erreur inconnue'}`, r.status !== 'SENT');
        this.reloadDeliveries();
      },
      error: e => { this.busy.set(false); this.fail(e, 'Envoi impossible'); },
    });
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
