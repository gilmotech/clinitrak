import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { switchMap, tap } from 'rxjs';
import {
  GdsButton, GdsCard, GdsIcon, GdsInput, GdsModal, GdsSelect, GdsTextarea,
} from '@gilmotech/design-system';
import { GtAlert, GtSpinner } from '@gilmotech/design-system/app';
import {
  EXCHANGE_INTERNAL_TRANSITIONS, EXCHANGE_MESSAGING_OPEN, ExchangeMessage, ExchangeRequest, ExchangeRequestType, ExchangeStatus, SenderType,
} from '../../../core/models/exchange.model';
import { StudySummaryResponse } from '../../../core/models/study.model';
import { ExchangeRequestsService } from '../../../core/services/exchange-requests.service';
import { StudyService } from '../../../core/services/study.service';
import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import { hasAnyRole } from '../../../core/store/auth.store';
import {
  AssignableUser, ExchangeOpinion, OPINION_COMMENT_MAX, OPINION_VERDICT_LABEL, OPINION_VERDICTS, OpinionVerdict,
} from '../../../core/models/exchange.model';
import { SYSTEM_ROLE_LABEL, SystemRole } from '../../../core/models/user.model';
import {
  EXCHANGE_ASSIGNEE_ROLES, EXCHANGE_COMMITTEE_ROLES, EXCHANGE_CREATE_STUDY_ROLES, EXCHANGE_CUSTOM_FIELDS_ROLES, EXCHANGE_OPINION_READER_ROLES,
} from '../exchange-requests.permissions';
import { ExchangeStatusTagComponent } from '../exchange-status-tag.component';
import { exchangeReference } from '../exchange-request-list/exchange-request-list.component';

/** Action de traitement affichée comme bouton : statut cible, libellé, et texte obligatoire éventuel. */
export interface ProcessingAction {
  target: ExchangeStatus;
  label: string;
  /** Titre de la confirmation. */
  confirmTitle: string;
  /** Texte demandé au personnel (envoyé au demandeur dans la messagerie), absent si aucune saisie. */
  textLabel?: string;
  /** Préfixe ajouté au texte dans le message envoyé. */
  textPrefix?: string;
  /** Style du bouton. */
  tone: 'primary' | 'warn' | 'danger';
}

/** Actions possibles selon le statut cible (le serveur n'a pas de motif : il est transmis par la messagerie). */
const ACTIONS: Partial<Record<ExchangeStatus, ProcessingAction>> = {
  [ExchangeStatus.UNDER_REVIEW]: { target: ExchangeStatus.UNDER_REVIEW, label: 'Prendre en charge', confirmTitle: 'Prendre cette demande en charge ?', tone: 'primary' },
  [ExchangeStatus.MORE_INFO]: { target: ExchangeStatus.MORE_INFO, label: 'Demander des informations', confirmTitle: 'Demander des informations au demandeur',
    textLabel: 'Message au demandeur (obligatoire)', tone: 'warn' },
  [ExchangeStatus.ACCEPTED]: { target: ExchangeStatus.ACCEPTED, label: 'Accepter', confirmTitle: 'Accepter cette demande ?', tone: 'primary' },
  [ExchangeStatus.REJECTED]: { target: ExchangeStatus.REJECTED, label: 'Rejeter', confirmTitle: 'Rejeter cette demande',
    textLabel: 'Motif du rejet (obligatoire)', textPrefix: 'Motif du rejet : ', tone: 'danger' },
};

/** Ordre d'affichage des boutons. */
const ACTION_ORDER = [ExchangeStatus.UNDER_REVIEW, ExchangeStatus.ACCEPTED, ExchangeStatus.MORE_INFO, ExchangeStatus.REJECTED];

/**
 * Détail d'une demande d'échange pour le personnel : données, documents, messagerie, champs configurables, traitement
 * (transitions autorisées par le serveur) et lien avec une étude.
 *
 * <p>Le serveur n'enregistre pas de motif avec le changement de statut : le message obligatoire de « Demander des
 * informations » et le motif de « Rejeter » sont envoyés dans la messagerie (avant le changement de statut, car elle se
 * ferme une fois la demande rejetée). Les documents sont listés mais ne peuvent pas être téléchargés : aucun point d'accès
 * interne n'existe.
 */
@Component({
  selector: 'app-exchange-request-detail',
  standalone: true,
  imports: [
    DatePipe, FormsModule, RouterLink, GdsButton, GdsCard, GdsIcon, GdsInput, GdsModal, GdsSelect, GdsTextarea,
    GtAlert, GtSpinner, ExchangeStatusTagComponent, CustomValuesPanelComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-4">
      <a routerLink="/exchange-requests" class="text-sm text-brand-700 underline">← Retour aux demandes</a>

      @if (loading()) {
        <div class="flex items-center gap-2 py-8 text-ink-soft" role="status"><gt-spinner /> Chargement de la demande…</div>
      } @else if (loadError()) {
        <gt-alert variant="danger">
          {{ loadError() }}
          <gds-button variant="secondary" size="sm" (click)="load()">Réessayer</gds-button>
        </gt-alert>
      } @else if (request(); as r) {
        <header class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="m-0 font-mono text-sm text-ink-faint">{{ reference() }}</p>
            <h2 class="m-0 text-2xl font-bold text-ink">{{ r.title }}</h2>
            <p class="m-0 mt-1 text-sm text-ink-soft">{{ r.requestTypeLabel }} · entité <span data-testid="destination">{{ r.destinationLabel || r.targetModule }}</span></p>
          </div>
          <app-exchange-status-tag [status]="r.status" />
        </header>

        @if (actionError()) {
          <gt-alert variant="danger">{{ actionError() }}</gt-alert>
        }
        @if (notice()) {
          <gt-alert variant="success">{{ notice() }}</gt-alert>
        }
        @if (externalReplied()) {
          <div data-testid="replied">
            <gt-alert variant="info">Le demandeur a répondu depuis votre dernière demande d'informations.</gt-alert>
          </div>
        }

        <gds-card variant="outlined" padding="p-4">
          <dl class="m-0 grid gap-3 text-sm sm:grid-cols-2" aria-label="Informations de la demande">
            <div><dt class="text-xs text-ink-faint">Demandeur</dt><dd class="m-0 text-ink">{{ r.externalUserName }}</dd></div>
            <div>
              <dt class="text-xs text-ink-faint">Propriétaire</dt>
              <dd class="m-0 text-ink" data-testid="owner">{{ r.assignedToName || 'Non attribuée' }}
                @if (r.assignedByName && !(r.assignedBy && r.assignedBy === r.assignedTo)) {
                  <span class="text-ink-faint" data-testid="forwarded-by"> · Transmise par {{ r.assignedByName }}</span>
                }
              </dd>
            </div>
            <div><dt class="text-xs text-ink-faint">Soumise le</dt><dd class="m-0 text-ink">{{ r.submissionDate ? (r.submissionDate | date:'dd/MM/yyyy HH:mm') : '—' }}</dd></div>
            <div class="sm:col-span-2"><dt class="text-xs text-ink-faint">Description</dt><dd class="m-0 whitespace-pre-wrap text-ink">{{ r.description || '—' }}</dd></div>
          </dl>
        </gds-card>

        <!-- Traitement : uniquement ce que le serveur autorise (canAssign / canProcess) -->
        @if (canAssign() && r.status !== draftStatus) {
          <div class="flex flex-wrap gap-2" aria-label="Attribution">
            <gds-button variant="secondary" (click)="openAssign('assign')">
              <gds-icon gdsIconLeading name="user-plus" [size]="18" />
              Attribuer à…
            </gds-button>
            @if (canForward()) {
              <gds-button variant="secondary" (click)="openAssign('committee')">
                <gds-icon gdsIconLeading name="send" [size]="18" />
                Transmettre au CE
              </gds-button>
            }
          </div>
        }
        @if (actions().length > 0 && !pending()) {
          <div class="flex flex-wrap gap-2" aria-label="Traitement de la demande">
            @for (a of actions(); track a.target) {
              <gds-button [variant]="a.tone === 'danger' ? 'danger' : a.tone === 'primary' ? 'primary' : 'secondary'" [disabled]="busy()" (click)="askConfirmation(a)">{{ a.label }}</gds-button>
            }
          </div>
        }

        <!-- Étude liée -->
        @if (r.status === accepted && canProcess()) {
          <gds-card variant="outlined" padding="p-4">
            <section class="flex flex-col gap-3" aria-label="Étude liée">
              <h3 class="m-0 text-base font-semibold text-ink">Étude liée</h3>
              @if (r.internalStudyId) {
                <p class="m-0 text-sm text-ink">
                  Cette demande est liée à une étude :
                  <a [routerLink]="['/studies', r.internalStudyId]" class="text-brand-700 underline">Voir la fiche de l'étude</a>
                </p>
                <p class="m-0 text-sm text-ink-soft" data-testid="next-step">
                  Étape suivante : soumettre l'étude (onglet « Soumissions » de la
                  <a [routerLink]="['/studies', r.internalStudyId]" class="underline">fiche de l'étude</a>).
                </p>
              } @else {
                <p class="m-0 text-sm text-ink-soft">Aucune étude n'est encore liée à cette demande.</p>
                <div class="flex flex-wrap gap-2">
                  @if (r.requestType === newStudyType && canCreateStudy()) {
                    <a [routerLink]="['/studies/new']" [queryParams]="{ fromRequest: r.id }" class="no-underline">
                      <gds-button><gds-icon gdsIconLeading name="plus" [size]="18" /> Créer l'étude</gds-button>
                    </a>
                  }
                  <gds-button variant="secondary" [attr.aria-expanded]="linking()" (click)="linking.set(!linking())">
                    <gds-icon gdsIconLeading name="link" [size]="18" />
                    Lier à une étude existante
                  </gds-button>
                </div>
                @if (linking()) {
                  <div class="flex flex-col gap-2" data-testid="link-panel">
                    <div class="flex items-end gap-2">
                      <gds-input
                        class="flex-1" type="search" label="Rechercher une étude (titre)" inputId="xr-study-q"
                        [(ngModel)]="studyQueryText" (keydown.enter)="searchStudies()"
                      />
                      <gds-button variant="secondary" (click)="searchStudies()">Rechercher</gds-button>
                    </div>
                    @if (studySearched() && studyResults().length === 0) { <p class="m-0 text-sm text-ink-soft">Aucune étude trouvée.</p> }
                    <ul class="m-0 flex list-none flex-col gap-1 p-0">
                      @for (s of studyResults(); track s.id) {
                        <li class="flex items-center justify-between gap-2 border-b border-border py-1 text-sm text-ink">
                          <span>{{ s.studyNumber }} — {{ s.title }}</span>
                          <gds-button size="sm" [disabled]="busy()" (click)="linkExisting(s)">Lier cette étude</gds-button>
                        </li>
                      }
                    </ul>
                  </div>
                }
              }
            </section>
          </gds-card>
        }

        <!-- Avis du comité -->
        @if (canReadOpinions()) {
          <gds-card variant="outlined" padding="p-4">
            <section class="flex flex-col gap-3" aria-label="Avis du comité">
              <h3 class="m-0 text-base font-semibold text-ink">Avis du comité</h3>
              @if (opinionsError()) { <gt-alert variant="danger">{{ opinionsError() }}</gt-alert> }
              @if (opinions().length === 0 && !opinionsError()) { <p class="m-0 text-sm text-ink-soft">Aucun avis rendu.</p> }
              <ul class="m-0 flex list-none flex-col gap-2 p-0" data-testid="opinions">
                @for (o of opinions(); track o.id) {
                  <li class="rounded-control bg-muted p-3 text-sm">
                    <p class="m-0 text-xs text-ink-faint">{{ o.authorName }} · {{ o.createdAt | date:'dd/MM/yyyy HH:mm' }}</p>
                    <p class="m-0 font-semibold text-ink">{{ verdictLabel(o.verdict) }}</p>
                    <p class="m-0 whitespace-pre-wrap text-ink">{{ o.comment }}</p>
                  </li>
                }
              </ul>
              @if (canGiveOpinion()) {
                <form class="flex flex-col gap-3" data-testid="opinion-form" (submit)="$event.preventDefault(); submitOpinion()">
                  <h4 class="m-0 text-sm font-semibold text-ink">Rendre un avis</h4>
                  <gds-select
                    label="Verdict" [options]="verdictOptions" optionLabel="label" optionValue="value" placeholder="— Choisir —"
                    [ngModel]="verdict()" (ngModelChange)="verdict.set($event ?? '')" [ngModelOptions]="{ standalone: true }"
                  />
                  <gds-textarea
                    label="Commentaire (obligatoire)" [rows]="4" [maxLength]="opinionMax" showCount
                    [ngModel]="opinionComment()" (ngModelChange)="opinionComment.set($event ?? '')" [ngModelOptions]="{ standalone: true }"
                  />
                  <div>
                    <gds-button type="submit" [disabled]="!opinionValid() || opinionBusy()" [loading]="opinionBusy()">Rendre l'avis</gds-button>
                  </div>
                </form>
              }
            </section>
          </gds-card>
        }

        <!-- Documents -->
        <gds-card variant="outlined" padding="p-4">
          <section aria-label="Documents">
            <h3 class="m-0 mb-2 text-base font-semibold text-ink">Documents</h3>
            @if ((r.documents ?? []).length === 0) {
              <p class="m-0 text-sm text-ink-soft">Aucun document joint.</p>
            } @else {
              <ul class="m-0 flex list-none flex-col gap-1 p-0 text-sm text-ink">
                @for (d of r.documents; track d.id) {
                  <li>{{ d.fileName }} <span class="text-ink-faint">({{ sizeLabel(d.fileSize) }}, {{ d.uploadedAt | date:'dd/MM/yyyy' }})</span></li>
                }
              </ul>
              <p class="m-0 mt-2 text-xs text-ink-faint">Le téléchargement n'est pas encore disponible pour le personnel.</p>
            }
          </section>
        </gds-card>

        <!-- Messagerie -->
        <gds-card variant="outlined" padding="p-4">
          <section class="flex flex-col gap-3" aria-label="Messagerie">
            <h3 class="m-0 text-base font-semibold text-ink">Messagerie avec le demandeur</h3>
            @if (messagesError()) { <gt-alert variant="danger">{{ messagesError() }}</gt-alert> }
            @if (messages().length === 0 && !messagesError()) { <p class="m-0 text-sm text-ink-soft">Aucun message.</p> }
            <ul class="m-0 flex list-none flex-col gap-2 p-0" data-testid="messages">
              @for (m of messages(); track m.id) {
                <li class="rounded-control p-3 text-sm" [class]="m.senderType === internal ? 'bg-accent-blue-soft' : 'bg-muted'">
                  <p class="m-0 text-xs text-ink-faint">{{ m.senderType === internal ? 'Personnel' : r.externalUserName }} · {{ m.sentAt | date:'dd/MM/yyyy HH:mm' }}</p>
                  <p class="m-0 whitespace-pre-wrap text-ink">{{ m.content }}</p>
                </li>
              }
            </ul>
            @if (messagingOpen()) {
              <gds-textarea label="Votre message" [rows]="3" [ngModel]="draft()" (ngModelChange)="draft.set($event ?? '')" />
              <div>
                <gds-button [disabled]="!draft().trim() || sending()" [loading]="sending()" (click)="send()">
                  <gds-icon gdsIconLeading name="send" [size]="18" />
                  Envoyer
                </gds-button>
              </div>
            } @else {
              <p class="m-0 text-xs text-ink-faint">La messagerie est fermée (demande clôturée ou non soumise).</p>
            }
          </section>
        </gds-card>

        @if (canReadCustomFields()) {
          <app-custom-values-panel objectType="EXCHANGE_REQUEST" [objectId]="r.id" [editable]="canProcess()" />
        }
      }
    </div>

    <!-- Attribution / transmission au comité -->
    <gds-modal
      [open]="assigning()" size="md" closeLabel="Fermer" (dismiss)="closeAssign()"
      [heading]="assignMode() === 'committee' ? 'Transmettre au comité d’éthique' : 'Attribuer la demande'"
    >
      @if (assigning()) {
        <div class="flex flex-col gap-3" data-testid="assign-panel">
          @if (usersLoading()) {
            <p class="m-0 flex items-center gap-2 text-sm text-ink-soft" role="status"><gt-spinner /> Chargement des utilisateurs…</p>
          } @else if (usersError()) {
            <gt-alert variant="danger">
              {{ usersError() }}
              <gds-button variant="secondary" size="sm" (click)="loadAssignable()">Réessayer</gds-button>
            </gt-alert>
          } @else {
            <gds-select
              [label]="assignMode() === 'committee' ? 'Membre du comité' : 'Attribuer à'"
              [options]="userOptions()" optionLabel="label" optionValue="value" filter
              filterPlaceholder="Filtrer par nom ou rôle…" filterLabel="Filtrer par nom ou rôle" emptyMessage="Aucun utilisateur ne correspond."
              placeholder="— Choisir —" ariaLabel="Utilisateur à qui attribuer la demande"
              [ngModel]="assigneeId()" (ngModelChange)="assigneeId.set($event ?? '')"
            />
          }
        </div>
      }
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeAssign()">Annuler</gds-button>
        <gds-button [disabled]="!assigneeId().trim() || busy()" [loading]="busy()" (click)="assign()">
          {{ assignMode() === 'committee' ? 'Transmettre' : 'Attribuer' }}
        </gds-button>
      </div>
    </gds-modal>

    <!-- Confirmation d'une action de traitement -->
    <gds-modal
      [open]="!!pending()" size="md" closeLabel="Fermer" [persistent]="busy()" (dismiss)="cancel()"
      [heading]="pending()?.confirmTitle ?? ''"
    >
      @if (pending(); as p) {
        <div class="flex flex-col gap-3" data-testid="confirm">
          @if (p.textLabel) {
            <gds-textarea
              [label]="p.textLabel" [rows]="3" hint="Ce texte est envoyé au demandeur dans la messagerie de la demande."
              [ngModel]="confirmText()" (ngModelChange)="confirmText.set($event ?? '')"
            />
          } @else {
            <p class="m-0 text-sm text-ink-soft">Cette action modifie le statut de la demande.</p>
          }
        </div>
      }
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" [disabled]="busy()" (click)="cancel()">Annuler</gds-button>
        <gds-button [disabled]="busy() || textMissing()" [loading]="busy()" (click)="confirm()">Confirmer</gds-button>
      </div>
    </gds-modal>
  `,
})
export class ExchangeRequestDetailComponent implements OnInit {
  private readonly api = inject(ExchangeRequestsService);
  private readonly studies = inject(StudyService);

  /** Identifiant de la demande (paramètre de route). */
  readonly id = input.required<string>();

  protected readonly newStudyType = ExchangeRequestType.NEW_STUDY;
  protected readonly accepted = ExchangeStatus.ACCEPTED;
  protected readonly internal = SenderType.INTERNAL;
  protected readonly draftStatus = ExchangeStatus.DRAFT;

  /** Le serveur autorise à prendre en charge, changer le statut et lier une étude (faux sur un brouillon). */
  readonly canProcess = computed(() => !!this.request()?.canProcess);
  /** Le serveur autorise à attribuer la demande ou à la transmettre au comité. */
  readonly canAssign = computed(() => !!this.request()?.canAssign);
  readonly assigning = signal(false);
  readonly assigneeId = signal('');
  /** Mode du panneau : attribution générale ou transmission au comité d'éthique (filtrée sur ses rôles). */
  readonly assignMode = signal<'assign' | 'committee'>('assign');
  /** « Créer l'étude » : demande traitable par l'appelant et rôle CTC. */
  private readonly hasCtcRole = hasAnyRole(...EXCHANGE_CREATE_STUDY_ROLES);
  /** Les champs configurables ne sont lisibles que par certains rôles (sinon 401 et fermeture de session). */
  protected readonly canReadCustomFields = hasAnyRole(...EXCHANGE_CUSTOM_FIELDS_ROLES);
  readonly canCreateStudy = computed(() => this.canProcess() && this.hasCtcRole());
  /** « Transmettre au CE » suit le droit d'attribuer. */
  readonly canForward = this.canAssign;
  readonly canReadOpinions = hasAnyRole(...EXCHANGE_OPINION_READER_ROLES);
  protected readonly verdicts = OPINION_VERDICTS;
  protected readonly opinionMax = OPINION_COMMENT_MAX;
  readonly opinions = signal<ExchangeOpinion[]>([]);
  readonly opinionsError = signal<string | null>(null);
  readonly verdict = signal<OpinionVerdict | ''>('');
  readonly opinionComment = signal('');
  readonly opinionBusy = signal(false);
  /** Le serveur autorise à rendre un avis (visibilité et statut déjà pris en compte). */
  readonly canGiveOpinion = computed(() => !!this.request()?.canOpine);
  /** Avis valide : verdict choisi, commentaire non vide et dans la limite. */
  readonly opinionValid = computed(() => !!this.verdict() && !!this.opinionComment().trim() && this.opinionComment().length <= OPINION_COMMENT_MAX);
  readonly users = signal<AssignableUser[]>([]);
  readonly usersLoading = signal(false);
  readonly usersError = signal<string | null>(null);
  /** Utilisateurs proposés : personnel pertinent (jamais le super administrateur), filtrés par le texte saisi. */
  readonly filteredUsers = computed(() => {
    const allowed = this.assignMode() === 'committee' ? EXCHANGE_COMMITTEE_ROLES : EXCHANGE_ASSIGNEE_ROLES;
    return this.users().filter(u => allowed.includes(u.role as SystemRole));
  });
  /** Options du sélecteur (la recherche porte sur le nom et le rôle affichés). */
  readonly userOptions = computed(() => this.filteredUsers().map(u => ({ value: u.id, label: u.displayName + ' (' + this.roleLabel(u.role) + ')' })));
  /** Options du verdict de l'avis. */
  protected readonly verdictOptions = OPINION_VERDICTS.map(v => ({ value: v, label: OPINION_VERDICT_LABEL[v] }));

  readonly request = signal<ExchangeRequest | null>(null);
  readonly messages = signal<ExchangeMessage[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly messagesError = signal<string | null>(null);
  readonly actionError = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly busy = signal(false);
  readonly sending = signal(false);
  readonly draft = signal('');
  readonly pending = signal<ProcessingAction | null>(null);
  readonly confirmText = signal('');
  readonly linking = signal(false);
  readonly studyQuery = signal('');
  /** Texte saisi (liaison ngModel) pour la recherche d'étude. */
  protected get studyQueryText(): string { return this.studyQuery(); }
  protected set studyQueryText(v: string) { this.studyQuery.set(v ?? ''); }
  readonly studyResults = signal<StudySummaryResponse[]>([]);
  readonly studySearched = signal(false);

  /** Référence lisible de la demande. */
  readonly reference = computed(() => exchangeReference(this.id()));
  /** Boutons de traitement : uniquement les transitions que le serveur accepte depuis le statut courant. */
  readonly actions = computed<ProcessingAction[]>(() => {
    const r = this.request();
    if (!r || !this.canProcess()) { return []; }
    const allowed = EXCHANGE_INTERNAL_TRANSITIONS[r.status] ?? [];
    return ACTION_ORDER.filter(s => allowed.includes(s)).map(s => ACTIONS[s]!);
  });
  readonly messagingOpen = computed(() => !!this.request() && EXCHANGE_MESSAGING_OPEN.includes(this.request()!.status));
  /** Vrai si la dernière parole est celle du demandeur alors que des informations lui ont été demandées. */
  readonly externalReplied = computed(() => {
    const last = this.messages().at(-1);
    return this.request()?.status === ExchangeStatus.MORE_INFO && last?.senderType === SenderType.EXTERNAL;
  });
  /** Vrai si la confirmation exige un texte et qu'il est vide. */
  readonly textMissing = computed(() => !!this.pending()?.textLabel && !this.confirmText().trim());

  ngOnInit(): void { this.load(); }

  /** Charge la demande puis son fil de messages. */
  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.get(this.id()).subscribe({
      next: r => { this.request.set(r); this.loading.set(false); this.loadMessages(); this.loadOpinions(); },
      error: e => {
        this.loading.set(false);
        this.loadError.set(e?.status === 404 ? 'Demande introuvable.' : 'Impossible de charger la demande.');
      },
    });
  }

  /** Charge les avis du comité (rôles autorisés seulement ; un refus 403/404 est affiché sans bloquer l'écran). */
  loadOpinions(): void {
    if (!this.canReadOpinions()) { return; }
    this.opinionsError.set(null);
    this.api.opinions(this.id()).subscribe({
      next: o => this.opinions.set(o),
      error: () => this.opinionsError.set('Impossible de charger les avis du comité.'),
    });
  }

  /** @param v verdict @returns son libellé français */
  verdictLabel(v: OpinionVerdict): string { return OPINION_VERDICT_LABEL[v] ?? v; }

  /** Enregistre l'avis saisi puis l'ajoute à l'historique et rafraîchit la demande (compteurs). */
  submitOpinion(): void {
    if (!this.opinionValid() || this.opinionBusy()) { return; }
    this.opinionBusy.set(true);
    this.actionError.set(null);
    this.api.postOpinion(this.id(), this.verdict() as OpinionVerdict, this.opinionComment().trim()).subscribe({
      next: o => {
        this.opinionBusy.set(false);
        this.opinions.update(all => [...all, o]);
        this.verdict.set(''); this.opinionComment.set('');
        this.notice.set('Avis enregistré.');
      },
      error: e => { this.opinionBusy.set(false); this.actionError.set('Avis non enregistré : ' + this.reason(e)); },
    });
  }

  private loadMessages(): void {
    this.messagesError.set(null);
    this.api.messages(this.id()).subscribe({
      next: m => this.messages.set([...m].sort((a, b) => (a.sentAt ?? '').localeCompare(b.sentAt ?? ''))),
      error: () => this.messagesError.set('Impossible de charger les messages.'),
    });
  }

  /** Ouvre la confirmation d'une action de traitement. */
  askConfirmation(action: ProcessingAction): void {
    this.actionError.set(null);
    this.notice.set(null);
    this.confirmText.set('');
    this.pending.set(action);
  }

  /** Ferme la confirmation sans rien changer. */
  cancel(): void { this.pending.set(null); this.confirmText.set(''); }

  /**
   * Exécute l'action confirmée : envoie d'abord le texte obligatoire au demandeur (si l'action en demande un), puis change le
   * statut. Si le message est parti mais pas le statut, un nouvel essai ne renvoie pas le message.
   */
  confirm(): void {
    const action = this.pending();
    if (!action || this.textMissing() || this.busy()) { return; }
    this.busy.set(true);
    this.actionError.set(null);
    const text = this.confirmText().trim();
    const send$ = action.textLabel && !this.messageAlreadySent
      ? this.api.sendMessage(this.id(), (action.textPrefix ?? '') + text).pipe(tap(() => { this.messageAlreadySent = true; }))
      : null;
    const changeStatus = () => this.api.updateStatus(this.id(), action.target);
    const run$ = send$ ? send$.pipe(switchMap(() => changeStatus())) : changeStatus();
    run$.subscribe({
      next: r => {
        this.busy.set(false);
        this.messageAlreadySent = false;
        this.pending.set(null);
        this.request.set(r);
        this.notice.set('Statut mis à jour : ' + action.label.toLowerCase() + '.');
        this.loadMessages();
      },
      error: e => {
        this.busy.set(false);
        this.actionError.set(this.messageAlreadySent
          ? 'Le message a été envoyé mais le statut n’a pas pu être modifié (' + this.reason(e) + '). Confirmez de nouveau pour réessayer sans renvoyer le message.'
          : 'Action impossible : ' + this.reason(e));
      },
    });
  }

  private messageAlreadySent = false;

  /** Envoie le brouillon de message au demandeur. */
  send(): void {
    const content = this.draft().trim();
    if (!content || this.sending()) { return; }
    this.sending.set(true);
    this.messagesError.set(null);
    this.api.sendMessage(this.id(), content).subscribe({
      next: m => { this.sending.set(false); this.draft.set(''); this.messages.update(all => [...all, m]); },
      error: e => { this.sending.set(false); this.messagesError.set('Message non envoyé : ' + this.reason(e)); },
    });
  }

  /** @param role code `ROLE_…` @returns son libellé français (le code brut si inconnu) */
  roleLabel(role: string): string { return SYSTEM_ROLE_LABEL[role as SystemRole] ?? role; }

  /** Ouvre la fenêtre d'attribution ou de transmission ; charge la liste à la première ouverture. */
  openAssign(mode: 'assign' | 'committee' = 'assign'): void {
    this.assignMode.set(mode);
    this.assigneeId.set('');
    this.assigning.set(true);
    if (this.users().length === 0) { this.loadAssignable(); }
  }

  /** Ferme la fenêtre d'attribution sans rien changer. */
  closeAssign(): void { this.assigning.set(false); this.assigneeId.set(''); }

  /** Charge les utilisateurs internes attribuables. */
  loadAssignable(): void {
    this.usersLoading.set(true);
    this.usersError.set(null);
    this.api.assignableUsers().subscribe({
      next: u => { this.users.set(u); this.usersLoading.set(false); },
      error: () => { this.usersLoading.set(false); this.usersError.set('Impossible de charger les utilisateurs.'); },
    });
  }

  /** Attribue la demande à l'utilisateur dont l'identifiant est saisi. */
  assign(): void {
    const userId = this.assigneeId().trim();
    if (!userId || this.busy()) { return; }
    this.busy.set(true);
    this.actionError.set(null);
    this.api.assign(this.id(), userId).subscribe({
      next: r => {
        this.busy.set(false); this.request.set(r); this.assigning.set(false); this.assigneeId.set('');
        this.notice.set((this.assignMode() === 'committee' ? 'Demande transmise à ' : 'Demande attribuée à ') + (r.assignedToName ?? 'l’utilisateur') + '.');
      },
      error: e => {
        this.busy.set(false);
        this.actionError.set('Attribution impossible : ' + (e?.status === 400 ? (e.error?.detail ?? 'utilisateur inconnu, inactif ou d’un autre établissement') : this.reason(e)));
      },
    });
  }

  /** Recherche des études par titre pour la liaison. */
  searchStudies(): void {
    this.studySearched.set(false);
    this.studies.searchStudies({ titleKeyword: this.studyQuery().trim() || undefined, size: 10 }).subscribe({
      next: page => { this.studyResults.set(page.content); this.studySearched.set(true); },
      error: () => { this.studyResults.set([]); this.actionError.set('Recherche d’études impossible.'); },
    });
  }

  /** Lie la demande acceptée à l'étude choisie. */
  linkExisting(study: StudySummaryResponse): void {
    this.busy.set(true);
    this.actionError.set(null);
    this.api.linkStudy(this.id(), study.id).subscribe({
      next: r => { this.busy.set(false); this.request.set(r); this.linking.set(false); this.notice.set('Étude liée à la demande.'); },
      error: e => { this.busy.set(false); this.actionError.set('Liaison impossible : ' + this.reason(e)); },
    });
  }

  /** @param bytes taille en octets @returns taille lisible */
  sizeLabel(bytes: number): string {
    if (bytes >= 1048576) { return (bytes / 1048576).toFixed(1) + ' Mo'; }
    return Math.max(1, Math.round(bytes / 1024)) + ' Ko';
  }

  private reason(e: { status?: number; error?: { detail?: string } }): string {
    if (e?.status === 409) { return e.error?.detail ?? 'transition ou état non autorisé (409)'; }
    if (e?.status === 403) { return 'droits insuffisants'; }
    return e?.error?.detail ?? 'erreur serveur';
  }
}
