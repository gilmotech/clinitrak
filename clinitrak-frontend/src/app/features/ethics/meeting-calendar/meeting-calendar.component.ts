import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CalendarModule } from 'primeng/calendar';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import { EthicsService } from '../../../core/services/ethics.service';
import {
  MEETING_TYPE_OPTIONS,
  MeetingCreateRequest,
  MeetingResponse,
  MeetingStatus,
} from '../../../core/models/ethics.model';

/**
 * Composant calendrier des réunions du Comité d'Éthique.
 *
 * <p>Affiche les réunions CE sous forme de calendrier interactif (FullCalendar).
 * Permet de créer de nouvelles réunions via un dialog.
 *
 * <p>Les plugins FullCalendar requis sont :
 * {@code @fullcalendar/daygrid}, {@code @fullcalendar/timegrid},
 * {@code @fullcalendar/interaction}, {@code @fullcalendar/list}.
 *
 * @remarks
 * Les packages FullCalendar doivent être ajoutés au {@code package.json} :
 * {@code @fullcalendar/angular}, {@code @fullcalendar/core},
 * {@code @fullcalendar/daygrid}, {@code @fullcalendar/timegrid},
 * {@code @fullcalendar/interaction}, {@code @fullcalendar/list}.
 */
@Component({
  selector: 'app-meeting-calendar',
  standalone: true,
  imports: [
    FormsModule,
    ButtonModule,
    CalendarModule,
    DialogModule,
    DropdownModule,
    FullCalendarModule,
    InputTextModule,
    InputTextareaModule,
    ToastModule
],
  providers: [MessageService],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p-toast />

    <div class="space-y-4">

      <!-- Barre d'actions -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Calendrier des réunions CE</h2>
          <p class="text-sm text-gray-500 mt-1">{{ meetings().length }} réunion(s) chargée(s)</p>
        </div>
        <p-button
          label="Nouvelle réunion"
          icon="pi pi-plus"
          (onClick)="openNewMeetingDialog()"
          severity="primary"
        />
      </div>

      <!-- Légende -->
      <div class="flex gap-4 text-xs text-gray-600">
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-blue-500 inline-block"></span> Planifiée
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-yellow-500 inline-block"></span> En cours
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-green-500 inline-block"></span> Terminée
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-gray-400 inline-block"></span> Annulée
        </span>
      </div>

      <!-- FullCalendar -->
      <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        @if (isLoading()) {
          <div class="flex justify-center py-16">
            <i class="pi pi-spin pi-spinner text-4xl text-blue-500"></i>
          </div>
        } @else {
          <full-calendar [options]="calendarOptions()" />
        }
      </div>

    </div>

    <!-- Dialog Nouvelle réunion -->
    <p-dialog
      header="Nouvelle réunion CE"
      [(visible)]="showNewMeetingDialog"
      [modal]="true"
      [style]="{ width: '520px' }"
      [closable]="true"
      [draggable]="false"
    >
      <div class="space-y-4 pt-2">

        <!-- Date de la réunion -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">
            Date <span class="text-red-500">*</span>
          </label>
          <p-calendar
            [(ngModel)]="newMeeting.meetingDate"
            dateFormat="dd/mm/yy"
            [showIcon]="true"
            styleClass="w-full"
          />
        </div>

        <!-- Heure -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">Heure (ex: 14:00)</label>
          <input
            pInputText
            [(ngModel)]="newMeeting.meetingTime"
            placeholder="HH:MM"
            class="w-full"
          />
        </div>

        <!-- Type de réunion -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">
            Type <span class="text-red-500">*</span>
          </label>
          <p-dropdown
            [(ngModel)]="newMeeting.meetingType"
            [options]="meetingTypeOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner le type"
            styleClass="w-full"
          />
        </div>

        <!-- Lieu -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">
            Lieu <span class="text-red-500">*</span>
          </label>
          <input
            pInputText
            [(ngModel)]="newMeeting.location"
            placeholder="Salle de conférence, adresse..."
            class="w-full"
          />
        </div>

        <!-- Notes -->
        <div class="flex flex-col gap-1">
          <label class="text-sm font-medium text-gray-700">Notes</label>
          <textarea
            pTextarea
            [(ngModel)]="newMeeting.notes"
            rows="3"
            placeholder="Informations complémentaires sur la réunion..."
            class="w-full"
          ></textarea>
        </div>

      </div>

      <ng-template pTemplate="footer">
        <div class="flex gap-2 justify-end">
          <p-button
            label="Annuler"
            severity="secondary"
            (onClick)="closeNewMeetingDialog()"
          />
          <p-button
            label="Créer la réunion"
            icon="pi pi-check"
            [loading]="isSaving()"
            [disabled]="!isNewMeetingValid()"
            (onClick)="createMeeting()"
          />
        </div>
      </ng-template>
    </p-dialog>
  `,
})
export class MeetingCalendarComponent implements OnInit {

  private readonly ethicsService = inject(EthicsService);
  private readonly router = inject(Router);
  private readonly messageService = inject(MessageService);

  /** Options du dropdown type de réunion. */
  protected readonly meetingTypeOptions = MEETING_TYPE_OPTIONS;

  // ─── État réactif ──────────────────────────────────────────
  /** Liste des réunions chargées. */
  protected readonly meetings = signal<MeetingResponse[]>([]);
  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);
  /** Indicateur de création en cours. */
  protected readonly isSaving = signal(false);
  /** Visibilité du dialog de création. */
  protected showNewMeetingDialog = false;
  /** Date pré-remplie lorsqu'on clique sur un jour du calendrier. */
  protected readonly newMeetingDate = signal<string | null>(null);

  /** Données du formulaire de création de réunion. */
  protected newMeeting: Partial<MeetingCreateRequest> = {
    meetingDate: '',
    meetingTime: '',
    meetingType: undefined,
    location: '',
    notes: '',
  };

  /**
   * Options FullCalendar, recalculées dès que {@link meetings} change.
   *
   * <p>La liste des événements est dérivée de {@link meetings} via {@link computed}.
   */
  protected readonly calendarOptions = computed<CalendarOptions>(() => ({
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin],
    initialView: 'dayGridMonth',
    locale: 'fr',
    firstDay: 1,
    headerToolbar: {
      left:   'prev,next today',
      center: 'title',
      right:  'dayGridMonth,listMonth',
    },
    buttonText: {
      today:     'Aujourd\'hui',
      month:     'Mois',
      list:      'Liste',
    },
    events: this.meetings().map(m => ({
      id:              m.id,
      title:           `${m.meetingTypeLabel} — ${m.location}`,
      date:            m.meetingDate,
      backgroundColor: this.getMeetingColor(m.status),
      borderColor:     this.getMeetingColor(m.status),
      extendedProps:   { meeting: m },
    })),
    eventClick: (info) => {
      this.router.navigate(['/ethics/meetings', info.event.id]);
    },
    dateClick: (info) => {
      this.newMeetingDate.set(info.dateStr);
      const parts = info.dateStr.split('-');
      this.newMeeting.meetingDate = info.dateStr;
      this.showNewMeetingDialog = true;
    },
  }));

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadMeetings();
  }

  /**
   * Charge les réunions CE pour la plage : 1 mois passé → 3 mois à venir.
   */
  protected loadMeetings(): void {
    this.isLoading.set(true);
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const to   = new Date(now.getFullYear(), now.getMonth() + 4, 0);

    this.ethicsService.getMeetings(
      this.isoDate(from),
      this.isoDate(to),
    ).subscribe({
      next: (list) => {
        this.meetings.set(list);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement réunions CE', err);
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de charger les réunions.' });
        this.isLoading.set(false);
      },
    });
  }

  /** Ouvre le dialog de création de réunion. */
  protected openNewMeetingDialog(): void {
    this.resetNewMeetingForm();
    this.showNewMeetingDialog = true;
  }

  /** Ferme le dialog de création et réinitialise le formulaire. */
  protected closeNewMeetingDialog(): void {
    this.showNewMeetingDialog = false;
    this.resetNewMeetingForm();
  }

  /**
   * Soumet la création d'une nouvelle réunion CE.
   * Recharge le calendrier en cas de succès.
   */
  protected createMeeting(): void {
    if (!this.isNewMeetingValid()) return;

    const request: MeetingCreateRequest = {
      meetingDate:  this.newMeeting.meetingDate!,
      meetingTime:  this.newMeeting.meetingTime || undefined,
      meetingType:  this.newMeeting.meetingType!,
      location:     this.newMeeting.location!,
      notes:        this.newMeeting.notes || undefined,
    };

    this.isSaving.set(true);
    this.ethicsService.createMeeting(request).subscribe({
      next: (meeting) => {
        this.messageService.add({ severity: 'success', summary: 'Succès', detail: 'Réunion créée.' });
        this.isSaving.set(false);
        this.closeNewMeetingDialog();
        this.meetings.update(list => [...list, meeting]);
      },
      error: (err) => {
        console.error('Erreur création réunion', err);
        this.messageService.add({ severity: 'error', summary: 'Erreur', detail: 'Impossible de créer la réunion.' });
        this.isSaving.set(false);
      },
    });
  }

  /**
   * Vérifie que les champs obligatoires du formulaire de création sont remplis.
   *
   * @returns vrai si le formulaire est valide
   */
  protected isNewMeetingValid(): boolean {
    return !!(
      this.newMeeting.meetingDate &&
      this.newMeeting.meetingType &&
      this.newMeeting.location?.trim()
    );
  }

  /** Réinitialise le formulaire de création de réunion. */
  private resetNewMeetingForm(): void {
    this.newMeeting = {
      meetingDate: '',
      meetingTime: '',
      meetingType: undefined,
      location: '',
      notes: '',
    };
  }

  /**
   * Retourne la couleur FullCalendar selon le statut de la réunion.
   *
   * @param status clé du statut MeetingStatus
   * @returns code couleur hexadécimal
   */
  private getMeetingColor(status: MeetingStatus | string): string {
    switch (status) {
      case MeetingStatus.PLANNED:     return '#3b82f6';
      case MeetingStatus.IN_PROGRESS: return '#f59e0b';
      case MeetingStatus.COMPLETED:   return '#22c55e';
      case MeetingStatus.CANCELLED:   return '#6b7280';
      default:                        return '#6b7280';
    }
  }

  /**
   * Formate une Date en chaîne ISO 8601 (yyyy-MM-dd).
   *
   * @param date objet Date à formater
   * @returns chaîne ISO 8601
   */
  private isoDate(date: Date): string {
    const y   = date.getFullYear();
    const m   = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
