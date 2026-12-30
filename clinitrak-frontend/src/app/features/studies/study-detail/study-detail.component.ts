import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsModal, GdsSelect,
  GdsTab, GdsTabList, GdsTabPanel, GdsTabPanels, GdsTabs, GdsTextarea, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader, GtProgress, GtSpinner, GtTooltip } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { DynamicFieldsComponent } from '../../../shared/components/dynamic-fields/dynamic-fields.component';
import { StudyService } from '../../../core/services/study.service';
import { hasAnyRole } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';
import {
  ContactRequest,
  ContactResponse,
  CONTACT_TYPE_OPTIONS,
  ContactType,
  PatientRequest,
  PatientResponse,
  PATIENT_STATUS_OPTIONS,
  PatientStatus,
  StatusUpdateRequest,
  StudyResponse,
  StudyStatus,
  STUDY_STATUS_OPTIONS,
  StudyStatusHistory,
  SubmissionRequest,
  SubmissionResponse,
  SUBMISSION_TYPE_OPTIONS,
  SubmissionType,
} from '../../../core/models/study.model';
import { StudyStatusBadgeComponent } from '../../../shared/components/study-status-badge/study-status-badge.component';

/** Variantes de badge des statuts de soumission. */
const SUBMISSION_STATUS_SEVERITY: Record<string, GdsBadgeVariant> = {
  PENDING:      'warning',
  SUBMITTED:    'info',
  ACKNOWLEDGED: 'info',
  APPROVED:     'success',
  REJECTED:     'danger',
  WITHDRAWN:    'neutral',
};

/** Libellés français des statuts de soumission. */
const SUBMISSION_STATUS_LABELS: Record<string, string> = {
  PENDING:      'En attente',
  SUBMITTED:    'Soumis',
  ACKNOWLEDGED: 'Accusé réception',
  APPROVED:     'Approuvé',
  REJECTED:     'Rejeté',
  WITHDRAWN:    'Retiré',
};

/** Libellés français des statuts patient. */
const PATIENT_STATUS_LABELS: Record<string, string> = {
  SCREENED:      'Screené',
  ENROLLED:      'Inscrit',
  ONGOING:       'En cours',
  COMPLETED:     'Terminé',
  WITHDRAWN:     'Retiré',
  SCREEN_FAILED: 'Échec screening',
};

/**
 * Composant de détail d'une étude clinique.
 *
 * <p>Affiche toutes les informations d'une étude dans 6 onglets :
 * Général, Contacts, Soumissions, Patients, Historique, Documents.
 * Les données sont chargées en parallèle au démarrage du composant.
 *
 * <p>Les dialogues de saisie (statut, contact, soumission, patient) sont
 * contrôlés via des signals booléens.
 */
@Component({
  selector: 'app-study-detail',
  standalone: true,
  imports: [
    DynamicFieldsComponent,
    DatePipe,
    FormsModule,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsCheckbox,
    GdsDatePicker,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsSelect,
    GdsTab,
    GdsTabList,
    GdsTabPanel,
    GdsTabPanels,
    GdsTabs,
    GdsTable,
    GdsTableCell,
    GdsTextarea,
    GtPageHeader,
    GtProgress,
    GtSpinner,
    GtTooltip,
    StudyStatusBadgeComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (isLoading()) {
      <div class="flex min-h-64 items-center justify-center">
        <gt-spinner [size]="40" />
      </div>
    }

    @if (!isLoading() && study()) {
      <div class="flex flex-col gap-6">

        <!-- En-tête -->
        <gt-page-header [heading]="study()!.acronym ?? study()!.studyNumber" [subtitle]="study()!.title">
          <gds-button variant="secondary" (click)="goBack()">
            <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
            Retour
          </gds-button>
          @if (canEdit()) {
            <gds-button (click)="goToEdit()">
              <gds-icon gdsIconLeading name="pencil" [size]="18" />
              Modifier
            </gds-button>
          }
        </gt-page-header>

        <div class="-mt-3 flex items-center gap-3">
          <ct-study-status-badge [status]="study()!.currentStatus" />
          <span class="font-mono text-xs text-ink-faint">{{ study()!.studyNumber }}</span>
        </div>

        <!-- Onglets -->
        <gds-tabs [(value)]="activeTab">
          <gds-tab-list ariaLabel="Sections de l'étude">
            <gds-tab value="general">Général</gds-tab>
            <gds-tab value="contacts" [count]="contacts().length">Contacts</gds-tab>
            <gds-tab value="submissions" [count]="submissions().length">Soumissions</gds-tab>
            <gds-tab value="patients" [count]="patients().length">Patients</gds-tab>
            <gds-tab value="history">Historique</gds-tab>
            <gds-tab value="documents">Documents</gds-tab>
          </gds-tab-list>

          <gds-tab-panels>

            <!-- ─── Onglet 1 : Général ─── -->
            <gds-tab-panel value="general">
              <div class="grid grid-cols-1 gap-6 pt-4 lg:grid-cols-2">

                <gds-card variant="outlined" padding="p-5">
                  <h2 class="mb-4 text-lg font-semibold text-ink">Numéros réglementaires</h2>
                  <dl class="m-0 flex flex-col gap-3">
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">N° étude</dt>
                      <dd class="m-0 text-sm text-ink font-mono font-medium">{{ study()!.studyNumber }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">N° éthique</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.ethicsNumber ?? '—' }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">EudraCT</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.eudractNumber ?? '—' }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">CTIS</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.ctisNumber ?? '—' }}</dd>
                    </div>
                  </dl>
                </gds-card>
                <gds-card variant="outlined" padding="p-5">
                  <h2 class="mb-4 text-lg font-semibold text-ink">Classification</h2>
                  <dl class="m-0 flex flex-col gap-3">
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Type</dt>
                      <dd class="m-0 text-sm text-ink font-medium">{{ study()!.studyTypeLabel }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Phase</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.phaseLabel }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Aire thérapeutique</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.therapeuticArea ?? '—' }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Sponsor CUSL</dt>
                      <dd class="m-0">
                        @if (study()!.isSponsorCusl) {
                          <gds-icon name="check-circle" [size]="18" class="text-success" />
                          <span class="sr-only">Oui</span>
                        } @else {
                          <gds-icon name="x" [size]="18" class="text-ink-faint" />
                          <span class="sr-only">Non</span>
                        }
                      </dd>
                    </div>
                  </dl>
                </gds-card>
                <gds-card variant="outlined" padding="p-5">
                  <h2 class="mb-4 text-lg font-semibold text-ink">Sponsor et investigateur</h2>
                  <dl class="m-0 flex flex-col gap-3">
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Type de sponsor</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.sponsorTypeLabel }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Sponsor</dt>
                      <dd class="m-0 text-sm text-ink font-medium">{{ study()!.sponsor }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Investigateur principal</dt>
                      <dd class="m-0 text-sm text-ink font-medium">{{ study()!.principalInvestigator }}</dd>
                    </div>
                  </dl>
                </gds-card>
                <gds-card variant="outlined" padding="p-5">
                  <h2 class="mb-4 text-lg font-semibold text-ink">Dates clés</h2>
                  <dl class="m-0 flex flex-col gap-3">
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Date de début</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.startDate ? (study()!.startDate | date:'dd/MM/yyyy') : '—' }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Date de fin</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.endDate ? (study()!.endDate | date:'dd/MM/yyyy') : '—' }}</dd>
                    </div>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-sm text-ink-faint">Date d'approbation</dt>
                      <dd class="m-0 text-sm text-ink">{{ study()!.approvalDate ? (study()!.approvalDate | date:'dd/MM/yyyy') : '—' }}</dd>
                    </div>
                  </dl>
                </gds-card>

                <!-- Inclusion patients -->
                <gds-card variant="outlined" padding="p-5" class="lg:col-span-2">
                  <h2 class="mb-4 text-lg font-semibold text-ink">Inclusion patients</h2>
                  <div class="flex flex-col gap-3">
                    <div class="flex items-center justify-between">
                      <span class="text-sm text-ink-faint">Progression</span>
                      <span class="text-sm font-medium text-ink">
                        {{ study()!.currentEnrollment }}
                        @if (study()!.targetEnrollment) {
                          / {{ study()!.targetEnrollment }} patients
                        }
                      </span>
                    </div>
                    @if (study()!.targetEnrollment && study()!.targetEnrollment! > 0) {
                      <gt-progress [value]="enrollmentPercent()" showValue label="Progression des inclusions" />
                    }
                  </div>
                </gds-card>

                <!-- Description -->
                @if (study()!.description) {
                  <gds-card variant="outlined" padding="p-5" class="lg:col-span-2">
                    <h2 class="mb-4 text-lg font-semibold text-ink">Description</h2>
                    <p class="m-0 whitespace-pre-wrap text-sm text-ink-soft">{{ study()!.description }}</p>
                  </gds-card>
                }

                <!-- Champs configurables -->
                @if (study()!.customFields) {
                  <gds-card variant="outlined" padding="p-5" class="lg:col-span-2" data-testid="custom-fields">
                    <app-dynamic-fields objectType="STUDY" [values]="study()!.customFields!" [readonly]="true" />
                  </gds-card>
                }

                <!-- Statut et transition -->
                <gds-card variant="outlined" padding="p-5" class="lg:col-span-2">
                  <h2 class="mb-4 text-lg font-semibold text-ink">Statut de l'étude</h2>
                  <div class="flex flex-wrap items-center gap-4">
                    <ct-study-status-badge [status]="study()!.currentStatus" />
                    <span class="text-sm text-ink-faint">{{ study()!.currentStatusLabel }}</span>
                    @if (canEdit()) {
                      <gds-button variant="secondary" size="sm" (click)="showStatusDialog.set(true)">
                        <gds-icon gdsIconLeading name="refresh-cw" [size]="16" />
                        Modifier le statut
                      </gds-button>
                    }
                  </div>
                </gds-card>

              </div>
            </gds-tab-panel>

            <!-- ─── Onglet 2 : Contacts ─── -->
            <gds-tab-panel value="contacts">
              <div class="flex flex-col gap-4 pt-4">
                @if (canEdit()) {
                  <div class="flex justify-end">
                    <gds-button (click)="showContactDialog.set(true)">
                      <gds-icon gdsIconLeading name="user-plus" [size]="18" />
                      Ajouter un contact
                    </gds-button>
                  </div>
                }

                <gds-card variant="outlined" padding="p-0 overflow-x-auto">
                  <gds-table
                    [value]="contacts()"
                    [columns]="contactColumns()"
                    dataKey="id"
                    [sortable]="false"
                    size="sm"
                    striped
                    ariaLabel="Contacts de l'étude"
                    emptyMessage="Aucun contact enregistré."
                  >
                    <ng-template gdsCell="contactType" let-row="row">
                      <gds-badge variant="info">{{ row.contactTypeLabel }}</gds-badge>
                    </ng-template>
                    <ng-template gdsCell="lastName" let-row="row">
                      <span class="font-medium text-ink">{{ row.lastName }}</span>
                    </ng-template>
                    <ng-template gdsCell="email" let-row="row">
                      @if (row.email) {
                        <a [href]="'mailto:' + row.email" class="text-brand-700 hover:underline">{{ row.email }}</a>
                      } @else { — }
                    </ng-template>
                    <ng-template gdsCell="phone" let-row="row">{{ row.phone ?? '—' }}</ng-template>
                    <ng-template gdsCell="organization" let-row="row">{{ row.organization ?? '—' }}</ng-template>
                    <ng-template gdsCell="isPrimary" let-row="row">
                      @if (row.isPrimary) {
                        <gds-icon name="star" [size]="18" class="text-warning" />
                        <span class="sr-only">Contact principal</span>
                      }
                    </ng-template>
                    <ng-template gdsCell="actions" let-row="row">
                      <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Supprimer le contact" gtTooltip="Supprimer" (click)="removeContact(row.id)">
                        <gds-icon name="trash-2" [size]="18" class="text-danger" />
                      </gds-button>
                    </ng-template>
                  </gds-table>
                </gds-card>
              </div>
            </gds-tab-panel>

            <!-- ─── Onglet 3 : Soumissions ─── -->
            <gds-tab-panel value="submissions">
              <div class="flex flex-col gap-4 pt-4">
                @if (canEdit()) {
                  <div class="flex justify-end">
                    <gds-button (click)="showSubmissionDialog.set(true)">
                      <gds-icon gdsIconLeading name="arrow-right" [size]="18" />
                      Ajouter une soumission
                    </gds-button>
                  </div>
                }

                <gds-card variant="outlined" padding="p-0 overflow-x-auto">
                  <gds-table
                    [value]="submissions()"
                    [columns]="submissionColumns"
                    dataKey="id"
                    paginator
                    [rows]="10"
                    [sortable]="false"
                    size="sm"
                    striped
                    ariaLabel="Soumissions réglementaires"
                    emptyMessage="Aucune soumission enregistrée."
                    rowsPerPageLabel="Lignes par page"
                    paginationLabel="Pagination"
                    firstPageLabel="Première page"
                    previousPageLabel="Page précédente"
                    nextPageLabel="Page suivante"
                    lastPageLabel="Dernière page"
                    pageLinkLabel="Page {page}"
                    currentPageReportTemplate="{first} – {last} sur {totalRecords}"
                  >
                    <ng-template gdsCell="submissionType" let-row="row">{{ submissionTypeLabel(row.submissionType) }}</ng-template>
                    <ng-template gdsCell="submissionDate" let-row="row">{{ row.submissionDate | date:'dd/MM/yyyy' }}</ng-template>
                    <ng-template gdsCell="dueDate" let-row="row">{{ row.dueDate ? (row.dueDate | date:'dd/MM/yyyy') : '—' }}</ng-template>
                    <ng-template gdsCell="status" let-row="row">
                      <gds-badge [variant]="submissionStatusSeverity(row.status)">{{ submissionStatusLabel(row.status) }}</gds-badge>
                    </ng-template>
                    <ng-template gdsCell="submittedBy" let-row="row">{{ row.submittedBy ?? '—' }}</ng-template>
                    <ng-template gdsCell="referenceNumber" let-row="row">
                      <span class="font-mono">{{ row.referenceNumber ?? '—' }}</span>
                    </ng-template>
                  </gds-table>
                </gds-card>
              </div>
            </gds-tab-panel>

            <!-- ─── Onglet 4 : Patients ─── -->
            <gds-tab-panel value="patients">
              <div class="flex flex-col gap-4 pt-4">
                @if (canEdit()) {
                  <div class="flex justify-end">
                    <gds-button (click)="showPatientDialog.set(true)">
                      <gds-icon gdsIconLeading name="user-plus" [size]="18" />
                      Ajouter un patient
                    </gds-button>
                  </div>
                }

                <gds-card variant="outlined" padding="p-0 overflow-x-auto">
                  <gds-table
                    [value]="patients()"
                    [columns]="patientColumns"
                    dataKey="id"
                    paginator
                    [rows]="10"
                    [sortable]="false"
                    size="sm"
                    striped
                    ariaLabel="Patients de l'étude"
                    emptyMessage="Aucun patient inscrit."
                    rowsPerPageLabel="Lignes par page"
                    paginationLabel="Pagination"
                    firstPageLabel="Première page"
                    previousPageLabel="Page précédente"
                    nextPageLabel="Page suivante"
                    lastPageLabel="Dernière page"
                    pageLinkLabel="Page {page}"
                    currentPageReportTemplate="{first} – {last} sur {totalRecords}"
                  >
                    <ng-template gdsCell="patientCode" let-row="row">
                      <span class="font-mono">{{ row.patientCode }}</span>
                    </ng-template>
                    <ng-template gdsCell="siteCode" let-row="row">{{ row.siteCode ?? '—' }}</ng-template>
                    <ng-template gdsCell="inclusionDate" let-row="row">
                      {{ row.inclusionDate ? (row.inclusionDate | date:'dd/MM/yyyy') : '—' }}
                    </ng-template>
                    <ng-template gdsCell="status" let-row="row">
                      <gds-badge variant="info">{{ patientStatusLabel(row.status) }}</gds-badge>
                    </ng-template>
                  </gds-table>
                </gds-card>

                <p class="m-0 flex items-center justify-center gap-1 text-center text-xs text-ink-faint">
                  <gds-icon name="lock" [size]="14" />
                  Données pseudonymisées — conformité RGPD
                </p>
              </div>
            </gds-tab-panel>

            <!-- ─── Onglet 5 : Historique ─── -->
            <gds-tab-panel value="history">
              <div class="pt-4">
                @if (statusHistory().length === 0) {
                  <p class="py-8 text-center text-ink-faint">Aucun historique disponible.</p>
                } @else {
                  <ol class="m-0 max-w-2xl list-none p-0">
                    @for (item of statusHistory(); track item.id; let last = $last) {
                      <li class="relative flex gap-4">
                        <div class="flex flex-col items-center">
                          <span class="mt-1.5 block size-3 shrink-0 rounded-full bg-brand-600"></span>
                          @if (!last) {
                            <span class="w-px grow bg-border"></span>
                          }
                        </div>
                        <div class="flex flex-col gap-1 pb-6">
                          <div class="flex items-center gap-2">
                            <ct-study-status-badge [status]="item.status" />
                            <span class="text-sm text-ink-faint">{{ item.statusDate | date:'dd/MM/yyyy' }}</span>
                          </div>
                          @if (item.comment) {
                            <p class="m-0 mt-1 text-sm text-ink-soft">{{ item.comment }}</p>
                          }
                          <p class="m-0 text-xs text-ink-faint">Par {{ item.changedBy }}</p>
                        </div>
                      </li>
                    }
                  </ol>
                }
              </div>
            </gds-tab-panel>

            <!-- ─── Onglet 6 : Documents ─── -->
            <gds-tab-panel value="documents">
              <div class="flex flex-col items-center justify-center gap-3 py-16 text-ink-faint">
                <gds-icon name="inbox" [size]="48" />
                <p class="m-0 text-lg font-medium text-ink-soft">Module documents en développement</p>
                <p class="m-0 text-sm">La gestion documentaire sera disponible dans une prochaine version.</p>
              </div>
            </gds-tab-panel>

          </gds-tab-panels>
        </gds-tabs>
      </div>
    }

    @if (!isLoading() && !study()) {
      <div class="flex flex-col items-center justify-center gap-4 py-16 text-ink-faint">
        <gds-icon name="triangle-alert" [size]="48" class="text-warning" />
        <p class="m-0 text-lg font-medium text-ink-soft">Étude introuvable</p>
        <gds-button (click)="goBack()">
          <gds-icon gdsIconLeading name="chevron-left" [size]="18" />
          Retour à la liste
        </gds-button>
      </div>
    }

    <!-- ─── Dialogue : changement de statut ─── -->
    <gds-modal [open]="showStatusDialog()" heading="Modifier le statut de l'étude" closeLabel="Fermer" (dismiss)="closeStatusDialog()">
      <div class="flex flex-col gap-4">
        <gds-select
          label="Nouveau statut *"
          [options]="studyStatusOptions"
          optionLabel="label"
          optionValue="value"
          placeholder="Sélectionner un statut"
          [(ngModel)]="statusForm.status"
        />
        <gds-date-picker
          label="Date de changement *"
          locale="fr-BE"
          placeholder="jj/mm/aaaa"
          [ngModel]="toDate(statusForm.statusDate)"
          (ngModelChange)="statusForm.statusDate = toIso($event)"
        />
        <gds-textarea label="Commentaire" [rows]="3" placeholder="Motif du changement…" [(ngModel)]="statusForm.comment" />
      </div>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeStatusDialog()">Annuler</gds-button>
        <gds-button [disabled]="!statusForm.status || !statusForm.statusDate" (click)="submitStatusChange()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Enregistrer
        </gds-button>
      </div>
    </gds-modal>

    <!-- ─── Dialogue : ajout de contact ─── -->
    <gds-modal [open]="showContactDialog()" heading="Ajouter un contact" closeLabel="Fermer" (dismiss)="closeContactDialog()">
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <gds-select
          label="Type *"
          [options]="contactTypeOptions"
          optionLabel="label"
          optionValue="value"
          placeholder="Type de contact"
          [(ngModel)]="contactForm.contactType"
        />
        <div class="flex items-end pb-2">
          <gds-checkbox label="Contact principal" [(ngModel)]="contactForm.isPrimary" />
        </div>
        <gds-input label="Prénom" required [(ngModel)]="contactForm.firstName" />
        <gds-input label="Nom" required [(ngModel)]="contactForm.lastName" />
        <gds-input label="Email" type="email" [(ngModel)]="contactForm.email" />
        <gds-input label="Téléphone" type="tel" [(ngModel)]="contactForm.phone" />
        <gds-input class="sm:col-span-2" label="Organisation" [(ngModel)]="contactForm.organization" />
      </div>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeContactDialog()">Annuler</gds-button>
        <gds-button [disabled]="!contactForm.contactType || !contactForm.firstName || !contactForm.lastName" (click)="submitContact()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Ajouter
        </gds-button>
      </div>
    </gds-modal>

    <!-- ─── Dialogue : ajout de soumission ─── -->
    <gds-modal [open]="showSubmissionDialog()" heading="Ajouter une soumission" closeLabel="Fermer" (dismiss)="closeSubmissionDialog()">
      <div class="flex flex-col gap-4">
        <gds-select
          label="Type de soumission *"
          [options]="submissionTypeOptions"
          optionLabel="label"
          optionValue="value"
          placeholder="Type…"
          [(ngModel)]="submissionForm.submissionType"
        />
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <gds-date-picker
            label="Date de soumission *"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [ngModel]="toDate(submissionForm.submissionDate)"
            (ngModelChange)="submissionForm.submissionDate = toIso($event)"
          />
          <gds-date-picker
            label="Date limite"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [ngModel]="toDate(submissionForm.dueDate)"
            (ngModelChange)="submissionForm.dueDate = toIso($event)"
          />
          <gds-input label="Soumis par" [(ngModel)]="submissionForm.submittedBy" />
          <gds-input label="N° de référence" [(ngModel)]="submissionForm.referenceNumber" />
        </div>
        <gds-textarea label="Commentaires" [rows]="3" [(ngModel)]="submissionForm.comments" />
      </div>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeSubmissionDialog()">Annuler</gds-button>
        <gds-button [disabled]="!submissionForm.submissionType || !submissionForm.submissionDate" (click)="submitSubmission()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Ajouter
        </gds-button>
      </div>
    </gds-modal>

    <!-- ─── Dialogue : ajout de patient ─── -->
    <gds-modal [open]="showPatientDialog()" heading="Ajouter un patient" closeLabel="Fermer" (dismiss)="closePatientDialog()">
      <div class="flex flex-col gap-4">
        <gds-input label="Code patient (pseudonymisé)" required placeholder="Ex : P001" [(ngModel)]="patientForm.patientCode" />
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <gds-input label="Code site" [(ngModel)]="patientForm.siteCode" />
          <gds-date-picker
            label="Date d'inclusion"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [ngModel]="toDate(patientForm.inclusionDate)"
            (ngModelChange)="patientForm.inclusionDate = toIso($event)"
          />
        </div>
        <gds-select
          label="Statut"
          [options]="patientStatusOptions"
          optionLabel="label"
          optionValue="value"
          placeholder="Statut patient"
          [(ngModel)]="patientForm.status"
        />
        <gds-textarea label="Notes" [rows]="3" [(ngModel)]="patientForm.notes" />
      </div>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closePatientDialog()">Annuler</gds-button>
        <gds-button [disabled]="!patientForm.patientCode" (click)="submitPatient()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Ajouter
        </gds-button>
      </div>
    </gds-modal>
  `,
})
export class StudyDetailComponent implements OnInit {

  private readonly studyService   = inject(StudyService);
  private readonly route          = inject(ActivatedRoute);
  private readonly router         = inject(Router);
  private readonly toasts         = inject(GdsToastService);

  /** ID de l'étude extrait des paramètres de route. */
  private studyId!: string;

  // ─── Permissions RBAC ───────────────────────────────────────
  protected readonly canEdit = hasAnyRole(
    SystemRole.CTC_PM, SystemRole.CTC_CRA, SystemRole.CTC_MANAGER, SystemRole.CTC_COORDINATOR, SystemRole.ADMIN_TENANT, SystemRole.SUPER_ADMIN
  );

  // ─── Options de dropdowns ───────────────────────────────────
  protected readonly studyStatusOptions    = STUDY_STATUS_OPTIONS;
  protected readonly contactTypeOptions    = CONTACT_TYPE_OPTIONS;
  protected readonly submissionTypeOptions = SUBMISSION_TYPE_OPTIONS;
  protected readonly patientStatusOptions  = PATIENT_STATUS_OPTIONS;

  // ─── État réactif (signals) ──────────────────────────────────
  /** Étude courante chargée depuis l'API. */
  protected readonly study          = signal<StudyResponse | null>(null);
  /** Indicateur de chargement principal. */
  protected readonly isLoading      = signal(false);
  /** Onglet actif. */
  protected readonly activeTab      = signal<string>('general');
  /** Liste des contacts de l'étude. */
  protected readonly contacts       = signal<ContactResponse[]>([]);
  /** Liste des soumissions de l'étude. */
  protected readonly submissions    = signal<SubmissionResponse[]>([]);
  /** Liste des patients de l'étude. */
  protected readonly patients       = signal<PatientResponse[]>([]);
  /** Historique des statuts de l'étude. */
  protected readonly statusHistory  = signal<StudyStatusHistory[]>([]);

  // ─── Visibilité des dialogues ────────────────────────────────
  protected readonly showStatusDialog     = signal(false);
  protected readonly showContactDialog    = signal(false);
  protected readonly showSubmissionDialog = signal(false);
  protected readonly showPatientDialog    = signal(false);

  // ─── Colonnes des tableaux ──────────────────────────────────
  /** Colonnes du tableau des contacts (colonne d'actions réservée aux éditeurs). */
  protected readonly contactColumns = computed<GdsTableColumn[]>(() => [
    { field: 'contactType', header: 'Type' },
    { field: 'firstName', header: 'Prénom' },
    { field: 'lastName', header: 'Nom' },
    { field: 'email', header: 'Email' },
    { field: 'phone', header: 'Téléphone' },
    { field: 'organization', header: 'Organisation' },
    { field: 'isPrimary', header: 'Principal', align: 'center' },
    ...(this.canEdit() ? [{ field: 'actions', header: '', align: 'end' } as GdsTableColumn] : []),
  ]);

  /** Colonnes du tableau des soumissions. */
  protected readonly submissionColumns: GdsTableColumn[] = [
    { field: 'submissionType', header: 'Type' },
    { field: 'submissionDate', header: 'Date soumission' },
    { field: 'dueDate', header: 'Date limite' },
    { field: 'status', header: 'Statut' },
    { field: 'submittedBy', header: 'Soumis par' },
    { field: 'referenceNumber', header: 'Référence' },
  ];

  /** Colonnes du tableau des patients. */
  protected readonly patientColumns: GdsTableColumn[] = [
    { field: 'patientCode', header: 'Code patient' },
    { field: 'siteCode', header: 'Site' },
    { field: 'inclusionDate', header: 'Date inclusion' },
    { field: 'status', header: 'Statut' },
  ];

  // ─── Formulaires de saisie ──────────────────────────────────
  private readonly dateCache = new Map<string, Date>();
  protected statusForm:     Partial<StatusUpdateRequest>  = {};
  protected contactForm:    Partial<ContactRequest>       = { isPrimary: false };
  protected submissionForm: Partial<SubmissionRequest>    = {};
  protected patientForm:    Partial<PatientRequest>       = {};

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.studyId = this.route.snapshot.paramMap.get('id')!;
    this.loadAll();
  }

  /**
   * Charge l'étude, les contacts, les soumissions, les patients et l'historique
   * en parallèle pour minimiser le temps de chargement. Seule l'étude est indispensable : un refus (403) sur une
   * liste annexe (patients pour un rôle sans accès, par exemple) laisse la liste vide au lieu de bloquer la fiche.
   */
  private loadAll(): void {
    this.isLoading.set(true);

    Promise.all([
      this.studyService.getStudy(this.studyId).toPromise(),
      this.studyService.getContacts(this.studyId).pipe(catchError(() => of(undefined))).toPromise(),
      this.studyService.getSubmissions(this.studyId).pipe(catchError(() => of(undefined))).toPromise(),
      this.studyService.getPatients(this.studyId).pipe(catchError(() => of(undefined))).toPromise(),
      this.studyService.getStatusHistory(this.studyId).pipe(catchError(() => of(undefined))).toPromise(),
    ]).then(([study, contacts, submissionsPage, patientsPage, history]) => {
      if (study)            this.study.set(study);
      if (contacts)         this.contacts.set(contacts);
      if (submissionsPage)  this.submissions.set(submissionsPage.content);
      if (patientsPage)     this.patients.set(patientsPage.content);
      if (history)          this.statusHistory.set(history);
    }).catch((err) => {
      console.error('Erreur chargement étude', err);
      this.toasts.error('Impossible de charger les données de l\'étude.');
    }).finally(() => {
      this.isLoading.set(false);
    });
  }

  /**
   * Calcule le pourcentage d'enrollment pour la barre de progression.
   *
   * @returns pourcentage entre 0 et 100
   */
  protected enrollmentPercent(): number {
    const s = this.study();
    if (!s || !s.targetEnrollment || s.targetEnrollment === 0) return 0;
    return Math.min(100, Math.round((s.currentEnrollment / s.targetEnrollment) * 100));
  }

  /**
   * Retourne le libellé français du statut de soumission.
   *
   * @param status statut brut
   */
  protected submissionStatusLabel(status: string): string {
    return SUBMISSION_STATUS_LABELS[status] ?? status;
  }

  /**
   * Retourne la variante de badge pour un statut de soumission.
   *
   * @param status statut brut
   */
  protected submissionStatusSeverity(status: string): GdsBadgeVariant {
    return SUBMISSION_STATUS_SEVERITY[status] ?? 'neutral';
  }

  /**
   * Retourne le libellé français du type de soumission.
   *
   * @param type type brut
   */
  protected submissionTypeLabel(type: string): string {
    return SUBMISSION_TYPE_OPTIONS.find(o => o.value === type)?.label ?? type;
  }

  /**
   * Convertit une date ISO yyyy-MM-dd (format de l'API) en Date locale pour gds-date-picker.
   *
   * @param iso chaîne ISO ou vide
   */
  protected toDate(iso: string | undefined | null): Date | null {
    if (!iso) return null;
    // Même instance tant que la chaîne ne change pas : une nouvelle Date à chaque détection de changement
    // relancerait writeValue sur le sélecteur de date en boucle (la fiche se figerait au choix d'une date).
    const cached = this.dateCache.get(iso);
    if (cached) return cached;
    const [y, m, d] = iso.split('-').map(Number);
    const date = new Date(y, (m ?? 1) - 1, d ?? 1);
    this.dateCache.set(iso, date);
    return date;
  }

  /**
   * Convertit une Date du sélecteur en chaîne ISO yyyy-MM-dd (format envoyé à l'API).
   *
   * @param date date choisie ou null
   */
  protected toIso(date: Date | null): string | undefined {
    if (!date) return undefined;
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  /**
   * Retourne le libellé français du statut patient.
   *
   * @param status statut brut
   */
  protected patientStatusLabel(status: string): string {
    return PATIENT_STATUS_LABELS[status] ?? status;
  }

  // ─── Navigation ─────────────────────────────────────────────

  protected goBack(): void {
    this.router.navigate(['/studies']);
  }

  protected goToEdit(): void {
    this.router.navigate(['/studies', this.studyId, 'edit']);
  }

  // ─── Réinitialisation des formulaires ───────────────────────

  protected closeStatusDialog(): void {
    this.showStatusDialog.set(false);
    this.resetStatusForm();
  }

  protected resetStatusForm(): void {
    this.statusForm = {};
  }

  protected closeContactDialog(): void {
    this.showContactDialog.set(false);
    this.resetContactForm();
  }

  protected resetContactForm(): void {
    this.contactForm = { isPrimary: false };
  }

  protected closeSubmissionDialog(): void {
    this.showSubmissionDialog.set(false);
    this.resetSubmissionForm();
  }

  protected resetSubmissionForm(): void {
    this.submissionForm = {};
  }

  protected closePatientDialog(): void {
    this.showPatientDialog.set(false);
    this.resetPatientForm();
  }

  protected resetPatientForm(): void {
    this.patientForm = {};
  }

  // ─── Soumissions des formulaires ────────────────────────────

  /**
   * Soumet un changement de statut via PATCH /status.
   */
  protected submitStatusChange(): void {
    if (!this.statusForm.status || !this.statusForm.statusDate) return;

    const request: StatusUpdateRequest = {
      status:     this.statusForm.status,
      statusDate: this.statusForm.statusDate,
      comment:    this.statusForm.comment,
    };

    this.studyService.updateStatus(this.studyId, request).subscribe({
      next: (updated) => {
        this.study.set(updated);
        this.studyService.getStatusHistory(this.studyId).subscribe(h => this.statusHistory.set(h));
        this.closeStatusDialog();
        this.toasts.success('Statut mis à jour.');
      },
      error: () => {
        this.toasts.error('Impossible de mettre à jour le statut.');
      },
    });
  }

  /**
   * Ajoute un contact à l'étude.
   */
  protected submitContact(): void {
    if (!this.contactForm.contactType || !this.contactForm.firstName || !this.contactForm.lastName) return;

    const request: ContactRequest = {
      contactType:  this.contactForm.contactType,
      firstName:    this.contactForm.firstName,
      lastName:     this.contactForm.lastName,
      email:        this.contactForm.email,
      phone:        this.contactForm.phone,
      organization: this.contactForm.organization,
      isPrimary:    this.contactForm.isPrimary ?? false,
    };

    this.studyService.addContact(this.studyId, request).subscribe({
      next: (contact) => {
        this.contacts.update(list => [...list, contact]);
        this.closeContactDialog();
        this.toasts.success('Contact ajouté.');
      },
      error: () => {
        this.toasts.error('Impossible d\'ajouter le contact.');
      },
    });
  }

  /**
   * Supprime un contact de l'étude.
   *
   * @param contactId UUID du contact à supprimer
   */
  protected removeContact(contactId: string): void {
    this.studyService.removeContact(this.studyId, contactId).subscribe({
      next: () => {
        this.contacts.update(list => list.filter(c => c.id !== contactId));
        this.toasts.success('Contact supprimé.');
      },
      error: () => {
        this.toasts.error('Impossible de supprimer le contact.');
      },
    });
  }

  /**
   * Ajoute une soumission réglementaire à l'étude.
   */
  protected submitSubmission(): void {
    if (!this.submissionForm.submissionType || !this.submissionForm.submissionDate) return;

    const request: SubmissionRequest = {
      submissionType: this.submissionForm.submissionType,
      submissionDate: this.submissionForm.submissionDate,
      dueDate:        this.submissionForm.dueDate,
      submittedBy:    this.submissionForm.submittedBy,
      referenceNumber: this.submissionForm.referenceNumber,
      comments:       this.submissionForm.comments,
    };

    this.studyService.addSubmission(this.studyId, request).subscribe({
      next: (sub) => {
        this.submissions.update(list => [...list, sub]);
        this.closeSubmissionDialog();
        this.toasts.success('Soumission ajoutée.');
      },
      error: () => {
        this.toasts.error('Impossible d\'ajouter la soumission.');
      },
    });
  }

  /**
   * Inscrit un nouveau patient dans l'étude.
   */
  protected submitPatient(): void {
    if (!this.patientForm.patientCode) return;

    const request: PatientRequest = {
      patientCode:   this.patientForm.patientCode,
      inclusionDate: this.patientForm.inclusionDate,
      status:        this.patientForm.status,
      siteCode:      this.patientForm.siteCode,
      notes:         this.patientForm.notes,
    };

    this.studyService.addPatient(this.studyId, request).subscribe({
      next: (patient) => {
        this.patients.update(list => [...list, patient]);
        this.closePatientDialog();
        this.toasts.success('Patient ajouté.');
      },
      error: () => {
        this.toasts.error('Impossible d\'ajouter le patient.');
      },
    });
  }
}
