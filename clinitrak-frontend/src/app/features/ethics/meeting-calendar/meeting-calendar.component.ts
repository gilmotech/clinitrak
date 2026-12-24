import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  GdsButton, GdsCard, GdsIcon, GdsModal, GdsSelect, GdsTextarea, GdsInput, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader, GtSpinner } from '@gilmotech/design-system/app';
import { GdsEventCalendar, GdsCalendarEvent, GdsEventColor } from '@gilmotech/design-system/calendar';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTimeInput } from '@gilmotech/design-system/time-input';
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
 * <p>Affiche les réunions CE sous forme de calendrier mensuel interactif
 * ({@code gds-event-calendar} du design system, qui remplace FullCalendar).
 * Un clic sur une réunion ouvre son détail ; un clic sur un jour ouvre la
 * création d'une réunion à cette date.
 */
@Component({
  selector: 'app-meeting-calendar',
  standalone: true,
  imports: [
    FormsModule,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsEventCalendar,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsSelect,
    GdsTextarea,
    GdsTimeInput,
    GtPageHeader,
    GtSpinner,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Calendrier des réunions CE" [subtitle]="meetings().length + ' réunion(s) chargée(s)'">
        <gds-button (click)="openNewMeetingDialog()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Nouvelle réunion
        </gds-button>
      </gt-page-header>

      <!-- Légende -->
      <ul class="flex flex-wrap gap-4 text-xs text-ink-soft list-none p-0 m-0">
        <li class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-accent-blue inline-block" aria-hidden="true"></span> Planifiée
        </li>
        <li class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-accent-amber inline-block" aria-hidden="true"></span> En cours
        </li>
        <li class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-accent-green inline-block" aria-hidden="true"></span> Terminée
        </li>
        <li class="flex items-center gap-1.5">
          <span class="w-3 h-3 rounded-full bg-ink-faint inline-block" aria-hidden="true"></span> Annulée (barrée)
        </li>
      </ul>

      <gds-card variant="outlined" padding="p-4">
        @if (isLoading()) {
          <div class="flex justify-center py-16">
            <gt-spinner />
          </div>
        } @else {
          <gds-event-calendar
            [events]="calendarEvents()"
            view="month"
            [showViewSwitcher]="false"
            height="36rem"
            locale="fr-BE"
            todayLabel="Aujourd'hui"
            previousLabel="Précédent"
            nextLabel="Suivant"
            allDayLabel="Journée"
            moreLabel="+{count} autres"
            monthLabel="Mois"
            weekLabel="Semaine"
            threeDayLabel="3 jours"
            dayLabel="Jour"
            viewSwitcherLabel="Vue"
            (eventClick)="onEventClick($event)"
            (dayClick)="onDayClick($event)"
          />
        }
      </gds-card>

    </div>

    <!-- Dialog Nouvelle réunion -->
    <gds-modal
      [open]="showNewMeetingDialog()"
      heading="Nouvelle réunion CE"
      size="md"
      closeLabel="Fermer"
      (dismiss)="closeNewMeetingDialog()"
    >
      <div class="flex flex-col gap-4">
        <gds-date-picker label="Date" [required]="true" [(ngModel)]="meetingDate" locale="fr-BE" placeholder="JJ/MM/AAAA" />
        <gds-time-input
          label="Heure"
          [(ngModel)]="newMeeting.meetingTime"
          hoursLabel="Heures"
          minutesLabel="Minutes"
          clearLabel="Effacer l'heure"
          [clearable]="true"
        />
        <gds-select
          label="Type"
          required
          [(ngModel)]="newMeeting.meetingType"
          [options]="meetingTypeOptions"
          optionLabel="label"
          optionValue="value"
          placeholder="Sélectionner le type"
        />
        <gds-input
          label="Lieu"
          required
          [(ngModel)]="newMeeting.location"
          placeholder="Salle de conférence, adresse..."
        />
        <gds-textarea
          label="Notes"
          [(ngModel)]="newMeeting.notes"
          [rows]="3"
          placeholder="Informations complémentaires sur la réunion..."
        />
      </div>

      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="closeNewMeetingDialog()">Annuler</gds-button>
        <gds-button [loading]="isSaving()" [disabled]="!isNewMeetingValid() || isSaving()" (click)="createMeeting()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Créer la réunion
        </gds-button>
      </div>
    </gds-modal>
  `,
})
export class MeetingCalendarComponent implements OnInit {

  private readonly ethicsService = inject(EthicsService);
  private readonly router = inject(Router);
  private readonly toasts = inject(GdsToastService);

  /** Options du sélecteur de type de réunion. */
  protected readonly meetingTypeOptions = MEETING_TYPE_OPTIONS;

  // ─── État réactif ──────────────────────────────────────────
  /** Liste des réunions chargées. */
  protected readonly meetings = signal<MeetingResponse[]>([]);
  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);
  /** Indicateur de création en cours. */
  protected readonly isSaving = signal(false);
  /** Visibilité du dialog de création. */
  protected readonly showNewMeetingDialog = signal(false);

  /** Date choisie dans le sélecteur (convertie en yyyy-MM-dd à l'envoi). */
  protected meetingDate: Date | null = null;

  /** Données du formulaire de création de réunion. */
  protected newMeeting: Partial<MeetingCreateRequest> = {
    meetingDate: '',
    meetingTime: '',
    meetingType: undefined,
    location: '',
    notes: '',
  };

  /**
   * Événements du calendrier, recalculés dès que {@link meetings} change.
   * Une réunion est un événement « journée entière » coloré selon son statut.
   */
  protected readonly calendarEvents = computed<GdsCalendarEvent<MeetingResponse>[]>(() =>
    this.meetings().map(m => ({
      id:        m.id,
      title:     `${m.meetingTypeLabel} — ${m.location}`,
      start:     this.parseIso(m.meetingDate),
      allDay:    true,
      color:     this.getMeetingColor(m.status),
      cancelled: m.status === MeetingStatus.CANCELLED,
      meta:      m,
    })),
  );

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
        this.toasts.error('Impossible de charger les réunions.');
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Ouvre le détail de la réunion cliquée.
   *
   * @param event événement du calendrier
   */
  protected onEventClick(event: GdsCalendarEvent<MeetingResponse>): void {
    this.router.navigate(['/ethics/meetings', event.id]);
  }

  /**
   * Ouvre la création d'une réunion pré-remplie avec le jour cliqué.
   *
   * @param day jour cliqué dans le calendrier
   */
  protected onDayClick(day: Date): void {
    this.resetNewMeetingForm();
    this.meetingDate = day;
    this.showNewMeetingDialog.set(true);
  }

  /** Ouvre le dialog de création de réunion. */
  protected openNewMeetingDialog(): void {
    this.resetNewMeetingForm();
    this.showNewMeetingDialog.set(true);
  }

  /** Ferme le dialog de création et réinitialise le formulaire. */
  protected closeNewMeetingDialog(): void {
    this.showNewMeetingDialog.set(false);
    this.resetNewMeetingForm();
  }

  /**
   * Soumet la création d'une nouvelle réunion CE.
   * Recharge le calendrier en cas de succès.
   */
  protected createMeeting(): void {
    if (!this.isNewMeetingValid()) return;

    const request: MeetingCreateRequest = {
      meetingDate:  this.isoDate(this.meetingDate!),
      meetingTime:  this.newMeeting.meetingTime || undefined,
      meetingType:  this.newMeeting.meetingType!,
      location:     this.newMeeting.location!,
      notes:        this.newMeeting.notes || undefined,
    };

    this.isSaving.set(true);
    this.ethicsService.createMeeting(request).subscribe({
      next: (meeting) => {
        this.toasts.success('Réunion créée.');
        this.isSaving.set(false);
        this.closeNewMeetingDialog();
        this.meetings.update(list => [...list, meeting]);
      },
      error: (err) => {
        console.error('Erreur création réunion', err);
        this.toasts.error('Impossible de créer la réunion.');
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
      this.meetingDate &&
      this.newMeeting.meetingType &&
      this.newMeeting.location?.trim()
    );
  }

  /** Réinitialise le formulaire de création de réunion. */
  private resetNewMeetingForm(): void {
    this.meetingDate = null;
    this.newMeeting = {
      meetingDate: '',
      meetingTime: '',
      meetingType: undefined,
      location: '',
      notes: '',
    };
  }

  /**
   * Retourne la couleur du calendrier selon le statut de la réunion.
   *
   * @param status clé du statut MeetingStatus
   * @returns couleur sémantique du design system
   */
  private getMeetingColor(status: MeetingStatus | string): GdsEventColor {
    switch (status) {
      case MeetingStatus.PLANNED:     return 'blue';
      case MeetingStatus.IN_PROGRESS: return 'amber';
      case MeetingStatus.COMPLETED:   return 'green';
      default:                        return 'neutral';
    }
  }

  /**
   * Convertit une date ISO (yyyy-MM-dd) en Date locale (évite le décalage UTC).
   *
   * @param iso chaîne ISO 8601
   * @returns date locale à minuit
   */
  private parseIso(iso: string): Date {
    const [y, m, d] = iso.substring(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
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
