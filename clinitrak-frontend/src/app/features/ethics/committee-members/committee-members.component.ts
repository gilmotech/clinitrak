import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { EthicsService } from '../../../core/services/ethics.service';
import { LabelPipe } from '../../../core/labels/labels.service';
import { registerEthicsLabels } from '../../../core/labels/ethics.labels';
import {
  COMMITTEE_MEMBER_ROLE_OPTIONS,
  CommitteeMemberRequest,
  CommitteeMemberResponse,
  CommitteeMemberRole,
} from '../../../core/models/ethics.model';
import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import { canManageCommittee } from '../ethics.permissions';

/**
 * Écran « Membres du comité » : liste des membres et experts, création et modification par dialogue.
 *
 * <p>Le dialogue porte les champs personnalisés ({@code ETHICS_COMMITTEE_MEMBER}) : après une création,
 * le dialogue reste ouvert en mode édition sur le membre retourné par le serveur afin de les saisir avec son identifiant.
 * Seuls la coordination et les administrateurs écrivent ({@link canManageCommittee}) ; le secrétariat ne peut que lister.
 * Le serveur reste juge.
 */
@Component({
  selector: 'app-committee-members',
  standalone: true,
  imports: [
    FormsModule, LabelPipe, CustomValuesPanelComponent,
    ButtonModule, DialogModule, DropdownModule, InputTextModule, TableModule, TagModule, ToastModule,
  ],
  providers: [MessageService],
  template: `
    <p-toast />
    <div class="tw-space-y-6">
      <div class="tw-flex tw-items-center tw-justify-between">
        <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">{{ 'ethics.committeeMember.title' | t }}</h2>
        <div class="tw-flex tw-items-center tw-gap-4">
          <label class="tw-text-sm tw-text-gray-600 tw-flex tw-items-center tw-gap-2">
            <input type="checkbox" [ngModel]="includeInactive()" (ngModelChange)="toggleInactive($event)" />
            Afficher les inactifs
          </label>
          @if (canWrite()) {
            <p-button label="Ajouter un membre" icon="pi pi-plus" (onClick)="openCreate()" />
          }
        </div>
      </div>

      @if (isLoading()) {
        <div class="tw-flex tw-justify-center tw-py-12">
          <i class="pi pi-spin pi-spinner tw-text-4xl tw-text-blue-500"></i>
        </div>
      } @else {
        <div class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-shadow-sm">
          <p-table [value]="members()" styleClass="p-datatable-sm">
            <ng-template pTemplate="header">
              <tr>
                <th>{{ 'ethics.committeeMember.fullName' | t }}</th>
                <th>{{ 'ethics.committeeMember.role' | t }}</th>
                <th>{{ 'ethics.committeeMember.specialty' | t }}</th>
                <th>{{ 'ethics.committeeMember.email' | t }}</th>
                <th>{{ 'ethics.committeeMember.active' | t }}</th>
                <th></th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-m>
              <tr>
                <td class="tw-font-medium">{{ m.fullName }}</td>
                <td>{{ roleLabel(m.memberRole) }}</td>
                <td>{{ m.specialty || '—' }}</td>
                <td>{{ m.email || '—' }}</td>
                <td><p-tag [value]="m.active ? 'Actif' : 'Inactif'" [severity]="m.active ? 'success' : 'secondary'" /></td>
                <td class="tw-text-right">
                  <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" severity="secondary"
                            [ariaLabel]="canWrite() ? 'Modifier le membre' : 'Consulter le membre'" (onClick)="openEdit(m)" />
                </td>
              </tr>
            </ng-template>
            <ng-template pTemplate="emptymessage">
              <tr><td colspan="6" class="tw-text-center tw-py-8 tw-text-gray-400">Aucun membre</td></tr>
            </ng-template>
          </p-table>
        </div>
      }
    </div>

    <p-dialog [header]="editing() ? 'Membre du comité' : 'Nouveau membre'" [(visible)]="dialogVisible"
              [modal]="true" [style]="{ width: '640px' }" [draggable]="false">
      <div class="tw-space-y-4 tw-pt-2">
        <div class="tw-flex tw-flex-col tw-gap-1">
          <label class="tw-text-sm tw-font-medium tw-text-gray-700" for="cm-name">
            {{ 'ethics.committeeMember.fullName' | t }} <span class="tw-text-red-500">*</span>
          </label>
          <input pInputText id="cm-name" [(ngModel)]="fullName" [disabled]="!canWrite()" class="tw-w-full" />
        </div>
        <div class="tw-flex tw-flex-col tw-gap-1">
          <label class="tw-text-sm tw-font-medium tw-text-gray-700">{{ 'ethics.committeeMember.role' | t }}</label>
          <p-dropdown [options]="roleOptions" optionLabel="label" optionValue="value" [(ngModel)]="memberRole"
                      [disabled]="!canWrite()" styleClass="tw-w-full" />
        </div>
        <div class="tw-flex tw-flex-col tw-gap-1">
          <label class="tw-text-sm tw-font-medium tw-text-gray-700" for="cm-specialty">{{ 'ethics.committeeMember.specialty' | t }}</label>
          <input pInputText id="cm-specialty" [(ngModel)]="specialty" [disabled]="!canWrite()" class="tw-w-full" />
        </div>
        <div class="tw-flex tw-flex-col tw-gap-1">
          <label class="tw-text-sm tw-font-medium tw-text-gray-700" for="cm-email">{{ 'ethics.committeeMember.email' | t }}</label>
          <input pInputText id="cm-email" type="email" [(ngModel)]="email" [disabled]="!canWrite()" class="tw-w-full" />
        </div>
        <label class="tw-text-sm tw-text-gray-700 tw-flex tw-items-center tw-gap-2">
          <input type="checkbox" [(ngModel)]="active" [disabled]="!canWrite()" />
          {{ 'ethics.committeeMember.active' | t }}
        </label>
        @if (formError()) {
          <p class="tw-text-sm tw-text-red-600" role="alert">{{ formError() }}</p>
        }
        @if (editing(); as member) {
          <app-custom-values-panel objectType="ETHICS_COMMITTEE_MEMBER" [objectId]="member.id" [editable]="canWrite()" />
        }
      </div>
      <ng-template pTemplate="footer">
        <p-button label="Fermer" severity="secondary" (onClick)="dialogVisible = false" />
        @if (canWrite()) {
          <p-button [label]="editing() ? 'Enregistrer' : 'Créer'" icon="pi pi-check" [loading]="isSaving()"
                    [disabled]="!fullName.trim()" (onClick)="save()" />
        }
      </ng-template>
    </p-dialog>
  `,
})
export class CommitteeMembersComponent implements OnInit {
  private readonly ethics = inject(EthicsService);
  private readonly toast = inject(MessageService);

  /** Libellés du module (clés {@code ethics.committeeMember.*}). */
  protected readonly labels = registerEthicsLabels();
  /** Vrai si l'utilisateur peut créer et modifier (coordination, administrateurs). */
  protected readonly canWrite = canManageCommittee();
  protected readonly roleOptions = COMMITTEE_MEMBER_ROLE_OPTIONS;

  protected readonly members = signal<CommitteeMemberResponse[]>([]);
  protected readonly isLoading = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly includeInactive = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** Membre en cours d'édition ; null pour une création non encore enregistrée. */
  protected readonly editing = signal<CommitteeMemberResponse | null>(null);

  protected dialogVisible = false;
  protected fullName = '';
  protected email = '';
  protected specialty = '';
  protected memberRole: CommitteeMemberRole = 'MEMBER';
  protected active = true;

  ngOnInit(): void {
    this.load();
  }

  /** @param value afficher aussi les membres inactifs */
  protected toggleInactive(value: boolean): void {
    this.includeInactive.set(value);
    this.load();
  }

  /** @param role rôle @returns libellé français */
  protected roleLabel(role: CommitteeMemberRole): string {
    return this.roleOptions.find(o => o.value === role)?.label ?? role;
  }

  /** Ouvre le dialogue de création. */
  protected openCreate(): void {
    this.editing.set(null);
    this.fill({ fullName: '', email: null, specialty: null, memberRole: 'MEMBER', active: true });
    this.dialogVisible = true;
  }

  /** @param member membre à ouvrir en édition */
  protected openEdit(member: CommitteeMemberResponse): void {
    this.editing.set(member);
    this.fill(member);
    this.dialogVisible = true;
  }

  /** Crée ou modifie le membre ; après une création, le dialogue passe en édition pour les champs personnalisés. */
  protected save(): void {
    const body: CommitteeMemberRequest = {
      fullName: this.fullName.trim(),
      email: this.email.trim() || null,
      specialty: this.specialty.trim() || null,
      memberRole: this.memberRole,
      userId: this.editing()?.userId ?? null,
      active: this.active,
    };
    const current = this.editing();
    const call = current ? this.ethics.updateCommitteeMember(current.id, body) : this.ethics.createCommitteeMember(body);
    this.isSaving.set(true);
    this.formError.set(null);
    call.subscribe({
      next: saved => {
        this.isSaving.set(false);
        this.editing.set(saved);
        this.toast.add({ severity: 'success', summary: current ? 'Membre modifié' : 'Membre créé' });
        this.load();
      },
      error: e => {
        this.isSaving.set(false);
        this.formError.set(e?.error?.detail ?? 'Enregistrement impossible');
      },
    });
  }

  private fill(m: Pick<CommitteeMemberResponse, 'fullName' | 'email' | 'specialty' | 'memberRole' | 'active'>): void {
    this.fullName = m.fullName;
    this.email = m.email ?? '';
    this.specialty = m.specialty ?? '';
    this.memberRole = m.memberRole;
    this.active = m.active;
    this.formError.set(null);
  }

  private load(): void {
    this.isLoading.set(true);
    this.ethics.getCommitteeMembers(this.includeInactive()).subscribe({
      next: list => { this.members.set(list); this.isLoading.set(false); },
      error: () => {
        this.isLoading.set(false);
        this.toast.add({ severity: 'error', summary: 'Chargement des membres impossible' });
      },
    });
  }
}
