import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { switchMap, tap } from 'rxjs';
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
  EXCHANGE_ASSIGNEE_ROLES, EXCHANGE_ASSIGN_ROLES, EXCHANGE_COMMITTEE_ROLES, EXCHANGE_CREATE_STUDY_ROLES, EXCHANGE_FORWARD_ROLES, EXCHANGE_OPINION_AUTHOR_ROLES,
  EXCHANGE_OPINION_READER_ROLES, EXCHANGE_PROCESSING_ROLES,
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
  imports: [DatePipe, RouterLink, ExchangeStatusTagComponent, CustomValuesPanelComponent],
  template: `
    <div class="tw-space-y-4">
      <a routerLink="/exchange-requests" class="tw-text-sm tw-text-blue-700 dark:tw-text-blue-300 tw-underline">← Retour aux demandes</a>

      @if (loading()) {
        <p class="tw-text-sm tw-text-gray-500" role="status">Chargement de la demande…</p>
      } @else if (loadError()) {
        <div class="tw-p-3 tw-rounded tw-bg-red-50 tw-text-red-700 tw-text-sm" role="alert">
          {{ loadError() }} <button type="button" class="tw-underline" (click)="load()">Réessayer</button>
        </div>
      } @else if (request(); as r) {
        <header class="tw-flex tw-flex-wrap tw-items-start tw-justify-between tw-gap-3">
          <div>
            <p class="tw-font-mono tw-text-sm tw-text-gray-500">{{ reference() }}</p>
            <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900 dark:tw-text-gray-100">{{ r.title }}</h2>
            <p class="tw-text-sm tw-text-gray-500 tw-mt-1">{{ r.requestTypeLabel }} · entité <span data-testid="destination">{{ r.destinationLabel || r.targetModule }}</span></p>
          </div>
          <app-exchange-status-tag [status]="r.status" />
        </header>

        @if (actionError()) {
          <div class="tw-p-3 tw-rounded tw-bg-red-50 tw-text-red-700 tw-text-sm" role="alert">{{ actionError() }}</div>
        }
        @if (notice()) {
          <div class="tw-p-3 tw-rounded tw-bg-green-50 tw-text-green-800 tw-text-sm" role="status">{{ notice() }}</div>
        }
        @if (externalReplied()) {
          <div class="tw-p-3 tw-rounded tw-bg-blue-50 tw-text-blue-800 tw-text-sm" role="status" data-testid="replied">
            Le demandeur a répondu depuis votre dernière demande d'informations.
          </div>
        }

        <section class="tw-bg-white dark:tw-bg-gray-800 tw-rounded-xl tw-border tw-border-gray-100 dark:tw-border-gray-700 tw-p-4" aria-label="Informations de la demande">
          <dl class="tw-grid sm:tw-grid-cols-2 tw-gap-3 tw-text-sm">
            <div><dt class="tw-text-xs tw-text-gray-500">Demandeur</dt><dd>{{ r.externalUserName }}</dd></div>
            <div><dt class="tw-text-xs tw-text-gray-500">Propriétaire</dt>
              <dd data-testid="owner">{{ r.assignedToName || 'Non attribuée' }}
                @if (r.assignedByName) { <span class="tw-text-gray-500" data-testid="forwarded-by"> · Transmise par {{ r.assignedByName }}</span> }</dd></div>
            <div><dt class="tw-text-xs tw-text-gray-500">Soumise le</dt><dd>{{ r.submissionDate ? (r.submissionDate | date:'dd/MM/yyyy HH:mm') : '—' }}</dd></div>
            <div class="sm:tw-col-span-2"><dt class="tw-text-xs tw-text-gray-500">Description</dt>
              <dd class="tw-whitespace-pre-wrap">{{ r.description || '—' }}</dd></div>
          </dl>
        </section>

        <!-- Traitement -->
        @if (canAssign() && r.status !== draftStatus) {
          <section class="tw-space-y-2" aria-label="Attribution">
            <div class="tw-flex tw-gap-2">
              <button type="button" (click)="toggleAssign('assign')" [attr.aria-expanded]="assigning() && assignMode() === 'assign'"
                      class="tw-px-3 tw-py-2 tw-rounded tw-border tw-text-sm">Attribuer à…</button>
              @if (canForward()) {
                <button type="button" (click)="toggleAssign('committee')" [attr.aria-expanded]="assigning() && assignMode() === 'committee'"
                        class="tw-px-3 tw-py-2 tw-rounded tw-border tw-text-sm">Transmettre au CE</button>
              }
            </div>
            @if (assigning()) {
              <div class="tw-flex tw-flex-wrap tw-items-end tw-gap-2" data-testid="assign-panel">
                <div class="tw-space-y-1">
                  <label for="xr-assignee-filter" class="tw-block tw-text-sm">{{ assignMode() === 'committee' ? 'Transmettre au comité d\'éthique' : 'Attribuer à' }}</label>
                  <input id="xr-assignee-filter" type="search" placeholder="Filtrer par nom ou rôle…" [value]="assigneeFilter()"
                         (input)="assigneeFilter.set($any($event.target).value)"
                         class="tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm tw-w-80 dark:tw-bg-gray-900 dark:tw-text-gray-100" />
                  @if (usersLoading()) {
                    <p class="tw-text-xs tw-text-gray-500" role="status">Chargement des utilisateurs…</p>
                  } @else if (usersError()) {
                    <p class="tw-text-xs tw-text-red-600" role="alert">{{ usersError() }}
                      <button type="button" class="tw-underline" (click)="loadAssignable()">Réessayer</button></p>
                  } @else {
                    <select id="xr-assignee" aria-label="Utilisateur à qui attribuer la demande" [value]="assigneeId()"
                            (change)="assigneeId.set($any($event.target).value)"
                            class="tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm tw-w-80 dark:tw-bg-gray-900 dark:tw-text-gray-100">
                      <option value="">— Choisir —</option>
                      @for (u of filteredUsers(); track u.id) { <option [value]="u.id">{{ u.displayName }} ({{ roleLabel(u.role) }})</option> }
                    </select>
                    @if (filteredUsers().length === 0) { <p class="tw-text-xs tw-text-gray-500">Aucun utilisateur ne correspond.</p> }
                  }
                </div>
                <button type="button" (click)="assign()" [disabled]="!assigneeId().trim() || busy()"
                        class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50">{{ assignMode() === 'committee' ? 'Transmettre' : 'Attribuer' }}</button>
              </div>
            }
          </section>
        }
        @if (actions().length > 0 && !pending()) {
          <section class="tw-flex tw-flex-wrap tw-gap-2" aria-label="Traitement de la demande">
            @for (a of actions(); track a.target) {
              <button type="button" (click)="askConfirmation(a)" [disabled]="busy()"
                      class="tw-px-3 tw-py-2 tw-rounded tw-text-sm tw-text-white disabled:tw-opacity-50"
                      [class.tw-bg-blue-600]="a.tone === 'primary'" [class.tw-bg-amber-600]="a.tone === 'warn'" [class.tw-bg-red-600]="a.tone === 'danger'">{{ a.label }}</button>
            }
          </section>
        }
        @if (pending(); as p) {
          <section class="tw-border tw-border-blue-200 tw-rounded-xl tw-p-4 tw-space-y-3 tw-bg-blue-50 dark:tw-bg-gray-800" role="alertdialog"
                   aria-labelledby="xr-confirm-title" data-testid="confirm">
            <h3 id="xr-confirm-title" class="tw-font-semibold">{{ p.confirmTitle }}</h3>
            @if (p.textLabel) {
              <label for="xr-confirm-text" class="tw-block tw-text-sm">{{ p.textLabel }}</label>
              <textarea id="xr-confirm-text" rows="3" [value]="confirmText()" (input)="confirmText.set($any($event.target).value)"
                        class="tw-w-full tw-border tw-rounded tw-p-2 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100"
                        [attr.aria-invalid]="textMissing()" aria-describedby="xr-confirm-hint"></textarea>
              <p id="xr-confirm-hint" class="tw-text-xs tw-text-gray-500">Ce texte est envoyé au demandeur dans la messagerie de la demande.</p>
            }
            <div class="tw-flex tw-gap-2">
              <button type="button" (click)="confirm()" [disabled]="busy() || textMissing()"
                      class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50">Confirmer</button>
              <button type="button" (click)="cancel()" [disabled]="busy()" class="tw-px-3 tw-py-1.5 tw-rounded tw-border tw-text-sm">Annuler</button>
            </div>
          </section>
        }

        <!-- Étude liée -->
        @if (r.status === accepted && canProcess()) {
          <section class="tw-bg-white dark:tw-bg-gray-800 tw-rounded-xl tw-border tw-border-gray-100 dark:tw-border-gray-700 tw-p-4 tw-space-y-3" aria-label="Étude liée">
            <h3 class="tw-text-base tw-font-semibold">Étude liée</h3>
            @if (r.internalStudyId) {
              <p class="tw-text-sm">
                Cette demande est liée à une étude :
                <a [routerLink]="['/studies', r.internalStudyId]" class="tw-text-blue-700 dark:tw-text-blue-300 tw-underline">Voir la fiche de l'étude</a>
              </p>
              <p class="tw-text-sm tw-text-gray-600 dark:tw-text-gray-300" data-testid="next-step">
                Étape suivante : soumettre l'étude (onglet « Soumissions » de la
                <a [routerLink]="['/studies', r.internalStudyId]" class="tw-underline">fiche de l'étude</a>).
              </p>
            } @else {
              <p class="tw-text-sm tw-text-gray-500">Aucune étude n'est encore liée à cette demande.</p>
              <div class="tw-flex tw-flex-wrap tw-gap-2">
                @if (r.requestType === newStudyType && canCreateStudy()) {
                  <a [routerLink]="['/studies/new']" [queryParams]="{ fromRequest: r.id }"
                     class="tw-px-3 tw-py-2 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm tw-no-underline">Créer l'étude</a>
                }
                <button type="button" (click)="linking.set(!linking())" [attr.aria-expanded]="linking()"
                        class="tw-px-3 tw-py-2 tw-rounded tw-border tw-text-sm">Lier à une étude existante</button>
              </div>
              @if (linking()) {
                <div class="tw-space-y-2" data-testid="link-panel">
                  <label for="xr-study-q" class="tw-block tw-text-sm">Rechercher une étude (titre)</label>
                  <div class="tw-flex tw-gap-2">
                    <input id="xr-study-q" type="search" [value]="studyQuery()" (input)="studyQuery.set($any($event.target).value)"
                           (keydown.enter)="searchStudies()"
                           class="tw-flex-1 tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100" />
                    <button type="button" (click)="searchStudies()" class="tw-px-3 tw-py-1.5 tw-rounded tw-border tw-text-sm">Rechercher</button>
                  </div>
                  @if (studySearched() && studyResults().length === 0) { <p class="tw-text-sm tw-text-gray-500">Aucune étude trouvée.</p> }
                  <ul class="tw-space-y-1">
                    @for (s of studyResults(); track s.id) {
                      <li class="tw-flex tw-items-center tw-justify-between tw-text-sm tw-border-b tw-py-1">
                        <span>{{ s.studyNumber }} — {{ s.title }}</span>
                        <button type="button" (click)="linkExisting(s)" [disabled]="busy()" class="tw-px-2 tw-py-1 tw-rounded tw-bg-blue-600 tw-text-white tw-text-xs">Lier cette étude</button>
                      </li>
                    }
                  </ul>
                </div>
              }
            }
          </section>
        }

        <!-- Avis du comité -->
        @if (canReadOpinions()) {
          <section class="tw-bg-white dark:tw-bg-gray-800 tw-rounded-xl tw-border tw-border-gray-100 dark:tw-border-gray-700 tw-p-4 tw-space-y-3" aria-label="Avis du comité">
            <h3 class="tw-text-base tw-font-semibold">Avis du comité</h3>
            @if (opinionsError()) { <p class="tw-text-sm tw-text-red-600" role="alert">{{ opinionsError() }}</p> }
            @if (opinions().length === 0 && !opinionsError()) { <p class="tw-text-sm tw-text-gray-500">Aucun avis rendu.</p> }
            <ul class="tw-space-y-2" data-testid="opinions">
              @for (o of opinions(); track o.id) {
                <li class="tw-rounded tw-bg-gray-50 dark:tw-bg-gray-900 tw-p-2 tw-text-sm">
                  <p class="tw-text-xs tw-text-gray-500">{{ o.authorName }} · {{ o.createdAt | date:'dd/MM/yyyy HH:mm' }}</p>
                  <p><span class="tw-font-semibold">{{ verdictLabel(o.verdict) }}</span></p>
                  <p class="tw-whitespace-pre-wrap">{{ o.comment }}</p>
                </li>
              }
            </ul>
            @if (canGiveOpinion()) {
              <form class="tw-space-y-2" data-testid="opinion-form" (submit)="$event.preventDefault(); submitOpinion()">
                <h4 class="tw-text-sm tw-font-semibold">Rendre un avis</h4>
                <label for="xr-verdict" class="tw-block tw-text-sm">Verdict</label>
                <select id="xr-verdict" [value]="verdict()" (change)="verdict.set($any($event.target).value)"
                        class="tw-border tw-rounded tw-px-2 tw-py-1.5 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100">
                  <option value="">— Choisir —</option>
                  @for (v of verdicts; track v) { <option [value]="v">{{ verdictLabel(v) }}</option> }
                </select>
                <label for="xr-opinion" class="tw-block tw-text-sm">Commentaire (obligatoire)</label>
                <textarea id="xr-opinion" rows="4" [attr.maxlength]="opinionMax" [value]="opinionComment()"
                          (input)="opinionComment.set($any($event.target).value)"
                          class="tw-w-full tw-border tw-rounded tw-p-2 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100"></textarea>
                <button type="submit" [disabled]="!opinionValid() || opinionBusy()"
                        class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50">Rendre l'avis</button>
              </form>
            }
          </section>
        }

        <!-- Documents -->
        <section class="tw-bg-white dark:tw-bg-gray-800 tw-rounded-xl tw-border tw-border-gray-100 dark:tw-border-gray-700 tw-p-4" aria-label="Documents">
          <h3 class="tw-text-base tw-font-semibold tw-mb-2">Documents</h3>
          @if ((r.documents ?? []).length === 0) {
            <p class="tw-text-sm tw-text-gray-500">Aucun document joint.</p>
          } @else {
            <ul class="tw-text-sm tw-space-y-1">
              @for (d of r.documents; track d.id) {
                <li>{{ d.fileName }} <span class="tw-text-gray-500">({{ sizeLabel(d.fileSize) }}, {{ d.uploadedAt | date:'dd/MM/yyyy' }})</span></li>
              }
            </ul>
            <p class="tw-text-xs tw-text-gray-500 tw-mt-2">Le téléchargement n'est pas encore disponible pour le personnel.</p>
          }
        </section>

        <!-- Messagerie -->
        <section class="tw-bg-white dark:tw-bg-gray-800 tw-rounded-xl tw-border tw-border-gray-100 dark:tw-border-gray-700 tw-p-4 tw-space-y-3" aria-label="Messagerie">
          <h3 class="tw-text-base tw-font-semibold">Messagerie avec le demandeur</h3>
          @if (messagesError()) { <p class="tw-text-sm tw-text-red-600" role="alert">{{ messagesError() }}</p> }
          @if (messages().length === 0 && !messagesError()) { <p class="tw-text-sm tw-text-gray-500">Aucun message.</p> }
          <ul class="tw-space-y-2" data-testid="messages">
            @for (m of messages(); track m.id) {
              <li class="tw-rounded tw-p-2 tw-text-sm" [class.tw-bg-blue-50]="m.senderType === internal" [class.tw-bg-gray-50]="m.senderType !== internal">
                <p class="tw-text-xs tw-text-gray-500">{{ m.senderType === internal ? 'Personnel' : r.externalUserName }} · {{ m.sentAt | date:'dd/MM/yyyy HH:mm' }}</p>
                <p class="tw-whitespace-pre-wrap">{{ m.content }}</p>
              </li>
            }
          </ul>
          @if (messagingOpen()) {
            <label for="xr-msg" class="tw-block tw-text-sm">Votre message</label>
            <textarea id="xr-msg" rows="3" [value]="draft()" (input)="draft.set($any($event.target).value)"
                      class="tw-w-full tw-border tw-rounded tw-p-2 tw-text-sm dark:tw-bg-gray-900 dark:tw-text-gray-100"></textarea>
            <button type="button" (click)="send()" [disabled]="!draft().trim() || sending()"
                    class="tw-px-3 tw-py-1.5 tw-rounded tw-bg-blue-600 tw-text-white tw-text-sm disabled:tw-opacity-50">Envoyer</button>
          } @else {
            <p class="tw-text-xs tw-text-gray-500">La messagerie est fermée (demande clôturée ou non soumise).</p>
          }
        </section>

        <app-custom-values-panel objectType="EXCHANGE_REQUEST" [objectId]="r.id" [editable]="canProcess()" />
      }
    </div>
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

  /** Vrai si le rôle change le statut et lie une étude (le comité d'éthique restreint ne fait que la messagerie). */
  readonly canProcess = hasAnyRole(...EXCHANGE_PROCESSING_ROLES);
  /** Vrai si le rôle peut attribuer la demande. */
  readonly canAssign = hasAnyRole(...EXCHANGE_ASSIGN_ROLES);
  readonly assigning = signal(false);
  readonly assigneeId = signal('');
  readonly assigneeFilter = signal('');
  /** Mode du panneau : attribution générale ou transmission au comité d'éthique (filtrée sur ses rôles). */
  readonly assignMode = signal<'assign' | 'committee'>('assign');
  /** Vrai si le rôle transmet au comité d'éthique. */
  /** Vrai si le rôle crée une étude depuis la demande (CTC uniquement). */
  readonly canCreateStudy = hasAnyRole(...EXCHANGE_CREATE_STUDY_ROLES);
  readonly canForward = hasAnyRole(...EXCHANGE_FORWARD_ROLES);
  readonly canReadOpinions = hasAnyRole(...EXCHANGE_OPINION_READER_ROLES);
  private readonly isOpinionAuthor = hasAnyRole(...EXCHANGE_OPINION_AUTHOR_ROLES);
  protected readonly verdicts = OPINION_VERDICTS;
  protected readonly opinionMax = OPINION_COMMENT_MAX;
  readonly opinions = signal<ExchangeOpinion[]>([]);
  readonly opinionsError = signal<string | null>(null);
  readonly verdict = signal<OpinionVerdict | ''>('');
  readonly opinionComment = signal('');
  readonly opinionBusy = signal(false);
  /** Le formulaire d'avis n'existe que pour le comité (ou le super administrateur) et sur une demande encore ouverte. */
  readonly canGiveOpinion = computed(() => {
    const r = this.request();
    return this.isOpinionAuthor() && !!r
      && ![ExchangeStatus.DRAFT, ExchangeStatus.ACCEPTED, ExchangeStatus.REJECTED].includes(r.status);
  });
  /** Avis valide : verdict choisi, commentaire non vide et dans la limite. */
  readonly opinionValid = computed(() => !!this.verdict() && !!this.opinionComment().trim() && this.opinionComment().length <= OPINION_COMMENT_MAX);
  readonly users = signal<AssignableUser[]>([]);
  readonly usersLoading = signal(false);
  readonly usersError = signal<string | null>(null);
  /** Utilisateurs proposés : personnel pertinent (jamais le super administrateur), filtrés par le texte saisi. */
  readonly filteredUsers = computed(() => {
    const q = this.assigneeFilter().trim().toLowerCase();
    const allowed = this.assignMode() === 'committee' ? EXCHANGE_COMMITTEE_ROLES : EXCHANGE_ASSIGNEE_ROLES;
    return this.users().filter(u => allowed.includes(u.role as SystemRole)
      && (!q || (u.displayName + ' ' + this.roleLabel(u.role)).toLowerCase().includes(q)));
  });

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

  /** Ouvre ou ferme le panneau d'attribution ; charge la liste à la première ouverture. */
  toggleAssign(mode: 'assign' | 'committee' = 'assign'): void {
    const same = this.assigning() && this.assignMode() === mode;
    this.assignMode.set(mode);
    this.assigneeId.set('');
    this.assigning.set(!same);
    if (this.assigning() && this.users().length === 0) { this.loadAssignable(); }
  }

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
