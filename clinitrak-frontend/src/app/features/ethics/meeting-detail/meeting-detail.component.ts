import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { TimelineModule } from 'primeng/timeline';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService } from 'primeng/api';
import { EthicsService } from '../../../core/services/ethics.service';
import {
  DECISION_SEVERITY,
  MEETING_STATUS_SEVERITY,
  AgendaItemResponse,
  MeetingResponse,
  MeetingStatus,
} from '../../../core/models/ethics.model';

/**
 * Composant de détail d'une réunion CE.
 *
 * <p>Affiche les informations complètes d'une réunion (date, lieu, statut, notes),
 * l'ordre du jour avec les items et leurs décisions éventuelles, ainsi que les
 * boutons d'action pour faire évoluer le statut de la réunion.
 *
 * <p>Les données sont chargées via {@link EthicsService} au moment de l'initialisation.
 * L'identifiant de la réunion est extrait de la route {@code /ethics/meetings/:id}.
 */
@Component({
  selector: 'app-meeting-detail',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    RouterLink,
    ButtonModule,
    CardModule,
    DialogModule,
    DropdownModule,
    InputTextModule,
    TableModule,
    TagModule,
    InputTextareaModule,
    TimelineModule,
    ToastModule,
    TooltipModule,
  ],
  providers: [MessageService],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p-toast />

    <div class="space-y-6">

      <!-- En-tête navigation -->
      <div class="flex items-center gap-3">
        <p-button
          icon="pi pi-arrow-left"
          severity="secondary"
          [text]="true"
          [rounded]="true"
          (onClick)="router.navigate(['/ethics/meetings'])"
          pTooltip="Retour au calendrier"
        />
        <h2 class="text-2xl font-bold text-gray-900">Détail de la réunion</h2>
      </div>

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="flex justify-center py-16">
          <i class="pi pi-spin pi-spinner text-4xl text-blue-500"></i>
        </div>
      }

      @if (!isLoading() && meeting()) {

        <!-- Section 1 : Informations de la réunion -->
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm">
          <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <h3 class="font-semibold text-gray-800 text-lg">Informations</h3>
            <div class="flex gap-2">
              <p-tag
                [value]="meeting()!.meetingTypeLabel"
                severity="info"
              />
              <p-tag
                [value]="meeting()!.statusLabel"
                [severity]="getMeetingStatusSeverity(meeting()!.status)"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-6">
            <div>
              <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">Date</p>
              <p class="mt-1 font-semibold text-gray-800">
                {{ meeting()!.meetingDate | date:'EEEE d MMMM yyyy':'':'fr' }}
              </p>
            </div>
            <div>
              <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">Heure</p>
              <p class="mt-1 font-semibold text-gray-800">
                {{ meeting()!.meetingTime ?? '—' }}
              </p>
            </div>
            <div>
              <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">Lieu</p>
              <p class="mt-1 font-semibold text-gray-800">{{ meeting()!.location }}</p>
            </div>
            <div>
              <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">Points à l'ordre du jour</p>
              <p class="mt-1 font-semibold text-gray-800">{{ meeting()!.agendaItemCount }}</p>
            </div>
          </div>

          @if (meeting()!.notes) {
            <div class="px-6 pb-4">
              <p class="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Notes</p>
              <p class="text-sm text-gray-700 bg-gray-50 rounded-lg p-3">{{ meeting()!.notes }}</p>
            </div>
          }

          <!-- Boutons d'action sur le statut -->
          <div class="flex gap-2 px-6 pb-5 flex-wrap">
            @if (meeting()!.status === MeetingStatus.PLANNED) {
              <p-button
                label="Marquer En cours"
                icon="pi pi-play"
                severity="warning"
                size="small"
                [loading]="isUpdatingStatus()"
                (onClick)="updateStatus('IN_PROGRESS')"
              />
              <p-button
                label="Annuler la réunion"
                icon="pi pi-times"
                severity="danger"
                size="small"
                [loading]="isUpdatingStatus()"
                (onClick)="updateStatus('CANCELLED')"
              />
            }
            @if (meeting()!.status === MeetingStatus.IN_PROGRESS) {
              <p-button
                label="Clôturer la réunion"
                icon="pi pi-check-circle"
                severity="success"
                size="small"
                [loading]="isUpdatingStatus()"
                (onClick)="updateStatus('COMPLETED')"
              />
            }
          </div>
        </div>

        <!-- Section 2 : Ordre du jour -->
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm">
          <div class="flex items-center justify-between px-6 py-4 border-b border-gray-100">
            <h3 class="font-semibold text-gray-800 text-lg">Ordre du jour</h3>
            <p-button
              label="Ajouter un item"
              icon="pi pi-plus"
              size="small"
              severity="secondary"
              (onClick)="openAddAgendaDialog()"
            />
          </div>

          @if (agendaItems().length === 0) {
            <div class="py-10 text-center text-gray-400">
              <i class="pi pi-list text-3xl block mb-2"></i>
              <p class="text-sm">Aucun item dans l'ordre du jour.</p>
            </div>
          } @else {
            <p-table
              [value]="agendaItems()"
              styleClass="text-sm"
              [scrollable]="true"
            >
              <ng-template pTemplate="header">
                <tr class="bg-gray-50">
                  <th class="font-semibold text-xs text-gray-600 px-4 py-2 w-12">#</th>
                  <th class="font-semibold text-xs text-gray-600 px-4 py-2">Étude</th>
                  <th class="font-semibold text-xs text-gray-600 px-4 py-2">Type</th>
                  <th class="font-semibold text-xs text-gray-600 px-4 py-2 w-24">Durée (min)</th>
                  <th class="font-semibold text-xs text-gray-600 px-4 py-2">Décision</th>
                  <th class="font-semibold text-xs text-gray-600 px-4 py-2">Commentaires</th>
                </tr>
              </ng-template>
              <ng-template pTemplate="body" let-item>
                <tr class="hover:bg-gray-50">
                  <td class="px-4 py-2 text-gray-500 font-mono">{{ item.itemOrder }}</td>
                  <td class="px-4 py-2 font-mono text-blue-600 text-xs">
                    @if (item.studyId) {
                      {{ item.studyId | slice:0:8 }}...
                    } @else {
                      <span class="text-gray-400">—</span>
                    }
                  </td>
                  <td class="px-4 py-2 text-gray-700">{{ item.itemType ?? '—' }}</td>
                  <td class="px-4 py-2 text-center font-semibold">{{ item.durationMinutes }}</td>
                  <td class="px-4 py-2">
                    @if (item.decision) {
                      <p-tag
                        [value]="item.decisionLabel ?? item.decision"
                        [severity]="getDecisionSeverity(item.decision)"
                      />
                    } @else {
                      <span class="text-gray-400 text-xs">—</span>
                    }
                  </td>
                  <td class="px-4 py-2 text-gray-600 text-xs max-w-xs truncate">
                    {{ item.comments ?? '—' }}
                  </td>
                </tr>
              </ng-template>
            </p-table>
          }
        </div>

      }

      @if (!isLoading() && !meeting()) {
        <div class="text-center py-20 text-gray-400">
          <i class="pi pi-exclamation-circle text-4xl block mb-3"></i>
          <p class="text-lg font-medium">Réunion introuvable</p>
          <p class="text-sm mt-1">L'identifiant de réunion n'existe pas ou vous n'y avez pas accès.</p>
          <p-button
            label="Retour au calendrier"
            severity="secondary"
            styleClass="mt-4"
            (onClick)="router.navigate(['/ethics/meetings'])"
          />
        </div>
      }

    </div>

    <!-- Dialog ajout item ordre du jour -->
    <p-dialog
      header="Ajouter un item à l'ordre du jour"
      [(visible)]="showAgendaDialog"
      [modal]="true"
      [style]="{ width: '480px' }"
      [closable]="true"
      [draggable]="false"
    >
      <div class="space-y-4 pt-2">

        <!-- Étude (optionnel) -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">ID Étude (optionnel)</label>
          <input
            pInputText
            [(ngModel)]="newAgendaItem.studyId"
            placeholder="UUID de l'étude"
            class="w-full font-mono"
          />
        </div>

        <!-- Type d'item -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">Type</label>
          <input
            pInputText
            [(ngModel)]="newAgendaItem.itemType"
            placeholder="Ex: Présentation initiale, Amendement..."
            class="w-full"
          />
        </div>

        <!-- Durée -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">
            Durée (minutes) <span class="text-red-500">*</span>
          </label>
          <input
            pInputText
            type="number"
            [(ngModel)]="newAgendaItem.durationMinutes"
            placeholder="15"
            min="1"
            class="w-full"
          />
        </div>

        <!-- Commentaires -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">Commentaires</label>
          <textarea
            pTextarea
            [(ngModel)]="newAgendaItem.comments"
            rows="3"
            placeholder="Informations sur cet item..."
            class="w-full"
          ></textarea>
        </div>

      </div>

      <ng-template pTemplate="footer">
        <div class="flex gap-2 justify-end">
          <p-button
            label="Annuler"
            severity="secondary"
            (onClick)="showAgendaDialog = false"
          />
          <p-button
            label="Ajouter"
            icon="pi pi-plus"
            [loading]="isSavingAgenda()"
            [disabled]="!newAgendaItem.durationMinutes"
            (onClick)="addAgendaItem()"
          />
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class MeetingDetailComponent implements OnInit {

  protected readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly ethicsService = inject(EthicsService);
  private readonly messageService = inject(MessageService);

  /** Expose l'enum MeetingStatus au template. */
  protected readonly MeetingStatus = MeetingStatus;

  // ─── État réactif ──────────────────────────────────────────
  /** Réunion chargée, null si non trouvée ou en chargement. */
  protected readonly meeting = signal<MeetingResponse | null>(null);
  /** Items de l'ordre du jour. */
  protected readonly agendaItems = signal<AgendaItemResponse[]>([]);
  /** Indicateur de chargement initial. */
  protected readonly isLoading = signal(false);
  /** Indicateur de mise à jour du statut. */
  protected readonly isUpdatingStatus = signal(false);
  /** Indicateur de sauvegarde d'un item. */
  protected readonly isSavingAgenda = signal(false);

  /** Visibilité du dialog d'ajout d'item. */
  protected showAgendaDialog = false;
  /** Données du nouvel item de l'ordre du jour. */
  protected newAgendaItem: {
    studyId?: string;
    itemType?: string;
    durationMinutes: number | null;
    comments?: string;
  } = { durationMinutes: null };

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadMeetingData(id);
    }
  }

  /**
   * Charge les données de la réunion et son ordre du jour depuis l'API.
   *
   * <p>Utilise {@link EthicsService#getMeetings} puis filtre par id car
   * l'endpoint {@code GET /meetings/{id}} n'est pas encore disponible.
   *
   * @param id identifiant UUID de la réunion
   */
  private loadMeetingData(id: string): void {
    this.isLoading.set(true);
    this.ethicsService.getMeetings().subscribe({
      next: (meetings) => {
        const found = meetings.find(m => m.id === id) ?? null;
        this.meeting.set(found);
        this.isLoading.set(false);
        if (found) {
          this.loadAgendaItems(id);
        }
      },
      error: (err) => {
        console.error('Erreur chargement réunions', err);
        this.isLoading.set(false);
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger la réunion.' });
      },
    });
  }

  /**
   * Charge les items de l'ordre du jour d'une réunion.
   *
   * @param meetingId identifiant UUID de la réunion
   */
  private loadAgendaItems(meetingId: string): void {
    this.ethicsService.getAgendaItems(meetingId).subscribe({
      next: (items) => this.agendaItems.set(items),
      error: (err) => console.error('Erreur chargement ordre du jour', err),
    });
  }

  /**
   * Met à jour le statut de la réunion courante.
   *
   * @param status nouveau statut (PLANNED, IN_PROGRESS, COMPLETED, CANCELLED)
   */
  protected updateStatus(status: string): void {
    const m = this.meeting();
    if (!m) return;

    this.isUpdatingStatus.set(true);
    this.ethicsService.updateMeetingStatus(m.id, status).subscribe({
      next: () => {
        const statusLabel = this.getStatusLabel(status);
        this.meeting.update(curr => curr ? { ...curr, status: status as MeetingStatus, statusLabel } : null);
        this.messageService.add({ severity: 'success', summary: 'Succès', detail: `Statut mis à jour : ${statusLabel}` });
        this.isUpdatingStatus.set(false);
      },
      error: (err) => {
        console.error('Erreur mise à jour statut', err);
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de mettre à jour le statut.' });
        this.isUpdatingStatus.set(false);
      },
    });
  }

  /** Ouvre le dialog d'ajout d'item. */
  protected openAddAgendaDialog(): void {
    this.newAgendaItem = { durationMinutes: null };
    this.showAgendaDialog = true;
  }

  /**
   * Ajoute un item à l'ordre du jour de la réunion courante.
   */
  protected addAgendaItem(): void {
    const m = this.meeting();
    if (!m || !this.newAgendaItem.durationMinutes) return;

    this.isSavingAgenda.set(true);
    this.ethicsService.addAgendaItem(m.id, {
      studyId:         this.newAgendaItem.studyId || undefined,
      itemType:        this.newAgendaItem.itemType || undefined,
      durationMinutes: this.newAgendaItem.durationMinutes,
      comments:        this.newAgendaItem.comments || undefined,
    }).subscribe({
      next: (item) => {
        this.agendaItems.update(list => [...list, item]);
        this.meeting.update(curr => curr ? { ...curr, agendaItemCount: curr.agendaItemCount + 1 } : null);
        this.messageService.add({ severity: 'success', summary: 'Succès', detail: 'Item ajouté à l\'ordre du jour.' });
        this.isSavingAgenda.set(false);
        this.showAgendaDialog = false;
      },
      error: (err) => {
        console.error('Erreur ajout item', err);
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible d\'ajouter l\'item.' });
        this.isSavingAgenda.set(false);
      },
    });
  }

  /**
   * Retourne la severité PrimeNG Tag pour un statut de réunion donné.
   *
   * @param status clé du statut
   * @returns severité PrimeNG
   */
  protected getMeetingStatusSeverity(status: string): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return MEETING_STATUS_SEVERITY[status] ?? 'info';
  }

  /**
   * Retourne la severité PrimeNG Tag pour une décision CE donnée.
   *
   * @param decision clé de la décision
   * @returns severité PrimeNG
   */
  protected getDecisionSeverity(decision: string): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return DECISION_SEVERITY[decision] ?? 'info';
  }

  /**
   * Retourne le libellé d'un statut de réunion.
   *
   * @param status clé du statut
   * @returns libellé affiché
   */
  private getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      PLANNED:     'Planifiée',
      IN_PROGRESS: 'En cours',
      COMPLETED:   'Terminée',
      CANCELLED:   'Annulée',
    };
    return labels[status] ?? status;
  }
}
