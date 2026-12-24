import { Component, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { GdsIcon, GdsIconName, GdsSeverity, GdsSeverityLevel } from '@gilmotech/design-system';
import { GtSpinner } from '@gilmotech/design-system/app';
import { CtcService } from '../../../core/services/ctc.service';
import {
  SEVERITY_LABEL,
  SEVERITY_LEVEL,
  Severity,
  StudyTimeline,
  TimelineEvent,
} from '../../../core/models/ctc.model';

/**
 * Composant affichant la timeline verticale d'une étude clinique.
 *
 * <p>Récupère tous les événements de l'étude (visites, demandes, contrats,
 * événements qualité) via {@link CtcService#getStudyTimeline} et les affiche
 * dans une liste verticale (pastille, trait, carte) avec icônes et couleurs par type.
 *
 * <p>Si le composant est utilisé en standalone (route directe), il lit le
 * {@code studyId} depuis les paramètres de la route active. Sinon, la valeur
 * peut être passée via l'input signal {@code studyId}.
 */
@Component({
  selector: 'app-study-timeline',
  standalone: true,
  imports: [DatePipe, GdsIcon, GdsSeverity, GtSpinner],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-4">

      <div>
        <h2 class="text-xl font-semibold text-ink">Timeline de l'étude</h2>
        <p class="mt-0.5 font-mono text-sm text-ink-soft">{{ effectiveStudyId() }}</p>
      </div>

      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <gt-spinner [size]="40" label="Chargement de la timeline" />
        </div>
      }

      @if (!isLoading() && (!timeline() || timeline()!.events.length === 0)) {
        <div class="flex flex-col items-center gap-2 py-12 text-center text-ink-faint">
          <gds-icon name="calendar" [size]="32" />
          <p class="text-sm">Aucun événement dans la timeline</p>
        </div>
      }

      @if (!isLoading() && timeline() && timeline()!.events.length > 0) {
        <ol class="m-0 list-none p-0" aria-label="Événements de l'étude">
          @for (event of timeline()!.events; track $index; let last = $last) {
            <li class="relative flex gap-4 pb-4">
              <!-- Pastille + trait vertical -->
              <div class="flex flex-col items-center">
                <span
                  class="flex size-10 shrink-0 items-center justify-center rounded-full border-2"
                  [class]="getMarkerClass(event)"
                >
                  <gds-icon [name]="getEventIcon(event)" [size]="18" aria-hidden="true" />
                </span>
                @if (!last) {
                  <span class="mt-1 w-px flex-1 bg-border" aria-hidden="true"></span>
                }
              </div>

              <!-- Carte de l'événement -->
              <div class="min-w-0 flex-1 rounded-card border border-border bg-surface p-4">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-semibold text-ink">{{ event.title }}</p>
                    @if (event.description) {
                      <p class="mt-1 line-clamp-2 text-xs text-ink-soft">{{ event.description }}</p>
                    }
                  </div>
                  @if (event.severity) {
                    <gds-severity
                      class="shrink-0"
                      size="sm"
                      [level]="getSeverityLevel(event.severity)"
                      [label]="getSeverityLabel(event.severity)"
                    />
                  }
                </div>
                <div class="mt-2 flex items-center gap-1 text-xs text-ink-faint">
                  <gds-icon name="clock" [size]="14" aria-hidden="true" />
                  <span>{{ event.eventDate | date:'dd/MM/yyyy' }}</span>
                  <span class="mx-1" aria-hidden="true">•</span>
                  <span class="font-medium uppercase text-ink-soft">{{ event.eventType }}</span>
                </div>
              </div>
            </li>
          }
        </ol>
      }

    </div>
  `,
})
export class StudyTimelineComponent implements OnInit {

  private readonly ctcService = inject(CtcService);
  private readonly route = inject(ActivatedRoute);

  /**
   * Identifiant de l'étude (optionnel via input, sinon lu depuis la route).
   */
  readonly studyId = input<string>('');

  /** Timeline de l'étude, null pendant le chargement. */
  protected readonly timeline = signal<StudyTimeline | null>(null);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  /** Identifiant effectif de l'étude (input ou route). */
  protected effectiveStudyId = signal<string>('');

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    const paramId = this.route.snapshot.paramMap.get('studyId');
    const id = this.studyId() || paramId || '';
    this.effectiveStudyId.set(id);
    if (id) {
      this.loadTimeline(id);
    }
  }

  /**
   * Charge la timeline de l'étude depuis l'API.
   *
   * @param studyId identifiant UUID de l'étude
   */
  protected loadTimeline(studyId: string): void {
    this.isLoading.set(true);
    this.ctcService.getStudyTimeline(studyId).subscribe({
      next: (data) => {
        this.timeline.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement timeline', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Retourne l'icône du registre du design system correspondant au type d'événement.
   *
   * @param event événement de timeline
   * @returns nom d'icône
   */
  protected getEventIcon(event: TimelineEvent): GdsIconName {
    const icons: Record<string, GdsIconName> = {
      DEVIATION: 'triangle-alert',
      SAE:       'alert-circle',
      CAPA:      'check-circle',
      AUDIT:     'search',
      VISIT:     'calendar',
      CONTRACT:  'file-text',
      DESK:      'inbox',
    };
    return icons[event.eventType] ?? 'circle-dot';
  }

  /**
   * Retourne la classe de fond (jeton du thème) du marqueur selon la sévérité ou le type.
   *
   * @param event événement de timeline
   * @returns classes Tailwind
   */
  protected getMarkerClass(event: TimelineEvent): string {
    const bySeverity: Record<string, string> = {
      LOW:      'bg-severity-mild-soft text-severity-mild border-severity-mild',
      MEDIUM:   'bg-severity-moderate-soft text-severity-moderate border-severity-moderate',
      HIGH:     'bg-severity-severe-soft text-severity-severe border-severity-severe',
      CRITICAL: 'bg-severity-critical-soft text-severity-critical border-severity-critical',
    };
    if (event.severity && bySeverity[event.severity]) {
      return bySeverity[event.severity];
    }
    const byType: Record<string, string> = {
      VISIT:    'bg-accent-blue-soft text-accent-blue border-accent-blue',
      CONTRACT: 'bg-accent-green-soft text-accent-green border-accent-green',
      DESK:     'bg-accent-indigo-soft text-accent-indigo border-accent-indigo',
    };
    return byType[event.eventType] ?? 'bg-muted text-ink-soft border-border';
  }

  /**
   * Retourne le niveau de gravité clinique (`gds-severity`) d'une sévérité d'événement.
   *
   * @param severity valeur de sévérité
   * @returns niveau de gravité
   */
  protected getSeverityLevel(severity: string): GdsSeverityLevel {
    return SEVERITY_LEVEL[severity as Severity] ?? 'unknown';
  }

  /**
   * Retourne le libellé français d'une sévérité d'événement.
   *
   * @param severity valeur de sévérité
   * @returns libellé
   */
  protected getSeverityLabel(severity: string): string {
    return SEVERITY_LABEL[severity as Severity] ?? severity;
  }
}
