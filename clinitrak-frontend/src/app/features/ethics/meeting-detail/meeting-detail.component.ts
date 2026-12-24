import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsTextarea, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner, GtTooltip } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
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
    DatePipe,
    SlicePipe,
    FormsModule,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsInput,
    GdsInputNumber,
    GdsModal,
    GdsTable,
    GdsTableCell,
    GdsTextarea,
    GtPageHeader,
    GtSpinner,
    GtTooltip,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <!-- En-tête navigation -->
      <div class="flex items-center gap-3">
        <gds-button
          variant="ghost"
          iconOnly
          ariaLabel="Retour au calendrier"
          gtTooltip="Retour au calendrier"
          (click)="router.navigate(['/ethics/meetings'])"
        >
          <gds-icon name="chevron-left" [size]="20" />
        </gds-button>
        <div class="flex-1">
          <gt-page-header heading="Détail de la réunion" />
        </div>
      </div>

      @if (isLoading()) {
        <div class="flex justify-center py-16">
          <gt-spinner />
        </div>
      }

      @if (!isLoading() && meeting(); as m) {

        <!-- Section 1 : Informations de la réunion -->
        <gds-card variant="outlined" padding="p-0">
          <div class="flex items-center justify-between px-6 py-4 border-b border-border">
            <h2 class="text-lg font-semibold text-ink">Informations</h2>
            <div class="flex gap-2">
              <gds-badge variant="info">{{ m.meetingTypeLabel }}</gds-badge>
              <gds-badge [variant]="getMeetingStatusVariant(m.status)" dot>{{ m.statusLabel }}</gds-badge>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-6">
            <div>
              <p class="text-xs font-medium text-ink-faint uppercase tracking-wide">Date</p>
              <p class="mt-1 font-semibold text-ink">{{ m.meetingDate | date:'EEEE d MMMM yyyy':'':'fr' }}</p>
            </div>
            <div>
              <p class="text-xs font-medium text-ink-faint uppercase tracking-wide">Heure</p>
              <p class="mt-1 font-semibold text-ink">{{ m.meetingTime ?? '—' }}</p>
            </div>
            <div>
              <p class="text-xs font-medium text-ink-faint uppercase tracking-wide">Lieu</p>
              <p class="mt-1 font-semibold text-ink">{{ m.location }}</p>
            </div>
            <div>
              <p class="text-xs font-medium text-ink-faint uppercase tracking-wide">Points à l'ordre du jour</p>
              <p class="mt-1 font-semibold text-ink">{{ m.agendaItemCount }}</p>
            </div>
          </div>

          @if (m.notes) {
            <div class="px-6 pb-4">
              <p class="text-xs font-medium text-ink-faint uppercase tracking-wide mb-1">Notes</p>
              <p class="text-sm text-ink-soft bg-muted rounded-control p-3">{{ m.notes }}</p>
            </div>
          }

          <!-- Boutons d'action sur le statut -->
          <div class="flex gap-2 px-6 pb-5 flex-wrap">
            @if (m.status === MeetingStatus.PLANNED) {
              <gds-button variant="secondary" size="sm" [loading]="isUpdatingStatus()" (click)="updateStatus('IN_PROGRESS')">
                <gds-icon gdsIconLeading name="chevron-right" [size]="16" />
                Marquer En cours
              </gds-button>
              <gds-button variant="danger" size="sm" [loading]="isUpdatingStatus()" (click)="updateStatus('CANCELLED')">
                <gds-icon gdsIconLeading name="x" [size]="16" />
                Annuler la réunion
              </gds-button>
            }
            @if (m.status === MeetingStatus.IN_PROGRESS) {
              <gds-button size="sm" [loading]="isUpdatingStatus()" (click)="updateStatus('COMPLETED')">
                <gds-icon gdsIconLeading name="check-circle" [size]="16" />
                Clôturer la réunion
              </gds-button>
            }
          </div>
        </gds-card>

        <!-- Section 2 : Ordre du jour -->
        <gds-card variant="outlined" padding="p-0">
          <div class="flex items-center justify-between px-6 py-4 border-b border-border">
            <h2 class="text-lg font-semibold text-ink">Ordre du jour</h2>
            <gds-button variant="secondary" size="sm" (click)="openAddAgendaDialog()">
              <gds-icon gdsIconLeading name="plus" [size]="16" />
              Ajouter un item
            </gds-button>
          </div>

          @if (agendaItems().length === 0) {
            <div class="py-10 flex flex-col items-center gap-2 text-ink-faint">
              <gds-icon name="list" [size]="32" />
              <p class="text-sm">Aucun item dans l'ordre du jour.</p>
            </div>
          } @else {
            <gds-table
              [value]="agendaItems()"
              [columns]="agendaColumns"
              dataKey="id"
              size="sm"
              [sortable]="false"
              ariaLabel="Ordre du jour"
              emptyMessage="Aucun item dans l'ordre du jour."
            >
              <ng-template gdsCell="itemOrder" let-row="row">
                <span class="text-ink-faint font-mono">{{ row.itemOrder }}</span>
              </ng-template>
              <ng-template gdsCell="studyId" let-row="row">
                @if (row.studyId) {
                  <span class="font-mono text-brand-700 text-xs">{{ row.studyId | slice:0:8 }}...</span>
                } @else {
                  <span class="text-ink-faint">—</span>
                }
              </ng-template>
              <ng-template gdsCell="itemType" let-row="row">
                <span class="text-ink-soft">{{ row.itemType ?? '—' }}</span>
              </ng-template>
              <ng-template gdsCell="durationMinutes" let-row="row">
                <span class="font-semibold">{{ row.durationMinutes }}</span>
              </ng-template>
              <ng-template gdsCell="decision" let-row="row">
                @if (row.decision) {
                  <gds-badge [variant]="getDecisionVariant(row.decision)" dot>{{ row.decisionLabel ?? row.decision }}</gds-badge>
                } @else {
                  <span class="text-ink-faint text-xs">—</span>
                }
              </ng-template>
              <ng-template gdsCell="comments" let-row="row">
                <span class="text-ink-soft text-xs">{{ row.comments ?? '—' }}</span>
              </ng-template>
            </gds-table>
          }
        </gds-card>

      }

      @if (!isLoading() && !meeting()) {
        <div class="flex flex-col items-center text-center py-20 text-ink-faint gap-2">
          <gds-icon name="alert-circle" [size]="40" />
          <p class="text-lg font-medium text-ink-soft">Réunion introuvable</p>
          <p class="text-sm">L'identifiant de réunion n'existe pas ou vous n'y avez pas accès.</p>
          <gds-button variant="secondary" class="mt-4" (click)="router.navigate(['/ethics/meetings'])">
            Retour au calendrier
          </gds-button>
        </div>
      }

    </div>

    <!-- Dialog ajout item ordre du jour -->
    <gds-modal
      [open]="showAgendaDialog()"
      heading="Ajouter un item à l'ordre du jour"
      size="md"
      closeLabel="Fermer"
      (dismiss)="showAgendaDialog.set(false)"
    >
      <div class="flex flex-col gap-4">
        <gds-input label="ID Étude (optionnel)" [(ngModel)]="newAgendaItem.studyId" placeholder="UUID de l'étude" />
        <gds-input label="Type" [(ngModel)]="newAgendaItem.itemType" placeholder="Ex: Présentation initiale, Amendement..." />
        <gds-input-number
          label="Durée (minutes)"
          required
          [(ngModel)]="newAgendaItem.durationMinutes"
          [min]="1"
          placeholder="15"
        />
        <gds-textarea
          label="Commentaires"
          [(ngModel)]="newAgendaItem.comments"
          [rows]="3"
          placeholder="Informations sur cet item..."
        />
      </div>

      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="showAgendaDialog.set(false)">Annuler</gds-button>
        <gds-button [loading]="isSavingAgenda()" [disabled]="!newAgendaItem.durationMinutes || isSavingAgenda()" (click)="addAgendaItem()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Ajouter
        </gds-button>
      </div>
    </gds-modal>
  `,
})
export class MeetingDetailComponent implements OnInit {

  protected readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly ethicsService = inject(EthicsService);
  private readonly toasts = inject(GdsToastService);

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
  protected readonly showAgendaDialog = signal(false);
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
        this.toasts.error('Impossible de charger la réunion.');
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
        this.toasts.success(`Statut mis à jour : ${statusLabel}`);
        this.isUpdatingStatus.set(false);
      },
      error: (err) => {
        console.error('Erreur mise à jour statut', err);
        this.toasts.error('Impossible de mettre à jour le statut.');
        this.isUpdatingStatus.set(false);
      },
    });
  }

  /** Ouvre le dialog d'ajout d'item. */
  protected openAddAgendaDialog(): void {
    this.newAgendaItem = { durationMinutes: null };
    this.showAgendaDialog.set(true);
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
        this.toasts.success('Item ajouté à l\'ordre du jour.');
        this.isSavingAgenda.set(false);
        this.showAgendaDialog.set(false);
      },
      error: (err) => {
        console.error('Erreur ajout item', err);
        this.toasts.error('Impossible d\'ajouter l\'item.');
        this.isSavingAgenda.set(false);
      },
    });
  }

  /** Colonnes du tableau de l'ordre du jour. */
  protected readonly agendaColumns: GdsTableColumn[] = [
    { field: 'itemOrder', header: '#', width: '4rem' },
    { field: 'studyId', header: 'Étude' },
    { field: 'itemType', header: 'Type' },
    { field: 'durationMinutes', header: 'Durée (min)', align: 'center' },
    { field: 'decision', header: 'Décision' },
    { field: 'comments', header: 'Commentaires' },
  ];

  /**
   * Retourne la variante de badge pour un statut de réunion donné.
   *
   * @param status clé du statut
   * @returns variante de badge
   */
  protected getMeetingStatusVariant(status: string): GdsBadgeVariant {
    return MEETING_STATUS_SEVERITY[status] ?? 'info';
  }

  /**
   * Retourne la variante de badge pour une décision CE donnée.
   *
   * @param decision clé de la décision
   * @returns variante de badge
   */
  protected getDecisionVariant(decision: string): GdsBadgeVariant {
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
