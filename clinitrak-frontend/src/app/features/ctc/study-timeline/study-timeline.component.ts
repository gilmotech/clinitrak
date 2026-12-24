import { Component, inject, input, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { TimelineModule } from 'primeng/timeline';
import { CtcService } from '../../../core/services/ctc.service';
import {
  SEVERITY_COLOR,
  StudyTimeline,
  TimelineEvent,
} from '../../../core/models/ctc.model';

/**
 * Composant affichant la timeline verticale d'une étude clinique.
 *
 * <p>Récupère tous les événements de l'étude (visites, demandes, contrats,
 * événements qualité) via {@link CtcService#getStudyTimeline} et les affiche
 * dans un composant PrimeNG {@code p-timeline} avec icônes et couleurs par type.
 *
 * <p>Si le composant est utilisé en standalone (route directe), il lit le
 * {@code studyId} depuis les paramètres de la route active. Sinon, la valeur
 * peut être passée via l'input signal {@code studyId}.
 */
@Component({
  selector: 'app-study-timeline',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    CardModule,
    TagModule,
    TimelineModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-4">

      <!-- En-tête -->
      <div>
        <h3 class="text-xl font-bold text-gray-900">Timeline de l'étude</h3>
        <p class="text-sm text-gray-500 mt-0.5 font-mono">{{ effectiveStudyId() }}</p>
      </div>

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <i class="pi pi-spin pi-spinner text-4xl text-blue-500"></i>
        </div>
      }

      <!-- Timeline vide -->
      @if (!isLoading() && (!timeline() || timeline()!.events.length === 0)) {
        <div class="py-12 text-center text-gray-400">
          <i class="pi pi-calendar text-3xl block mb-2"></i>
          <p class="text-sm">Aucun événement dans la timeline</p>
        </div>
      }

      <!-- Timeline PrimeNG -->
      @if (!isLoading() && timeline() && timeline()!.events.length > 0) {
        <p-timeline [value]="timeline()!.events" layout="vertical" align="left">

          <!-- Marker : icône colorée selon type et sévérité -->
          <ng-template pTemplate="marker" let-event>
            <div class="w-10 h-10 rounded-full flex items-center justify-center border-2 border-white shadow-md"
                 [style.background-color]="getMarkerColor(event)">
              <i [class]="'pi ' + getEventIcon(event) + ' text-white text-sm'"></i>
            </div>
          </ng-template>

          <!-- Contenu : titre, description, date -->
          <ng-template pTemplate="content" let-event>
            <div class="bg-white rounded-xl border border-gray-200 p-4 shadow-sm
                        ml-4 mb-4 min-w-0">
              <div class="flex items-start justify-between gap-2">
                <div class="flex-1 min-w-0">
                  <p class="font-semibold text-gray-800 text-sm">{{ event.title }}</p>
                  @if (event.description) {
                    <p class="text-xs text-gray-500 mt-1 line-clamp-2">{{ event.description }}</p>
                  }
                </div>
                @if (event.severity) {
                  <span class="text-xs font-semibold px-2 py-0.5 rounded-full shrink-0"
                        [style.background-color]="getSeverityBg(event.severity)"
                        [style.color]="getSeverityColor(event.severity)">
                    {{ event.severity }}
                  </span>
                }
              </div>
              <div class="flex items-center gap-1 mt-2 text-xs text-gray-400">
                <i class="pi pi-clock"></i>
                <span>{{ event.eventDate | date:'dd/MM/yyyy' }}</span>
                <span class="mx-1">•</span>
                <span class="uppercase font-medium text-gray-500">{{ event.eventType }}</span>
              </div>
            </div>
          </ng-template>

        </p-timeline>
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
   * Retourne l'icône PrimeNG correspondant au type d'événement.
   *
   * @param event événement de timeline
   * @returns classe icône PrimeNG (sans le préfixe "pi ")
   */
  protected getEventIcon(event: TimelineEvent): string {
    const icons: Record<string, string> = {
      DEVIATION: 'pi-flag',
      SAE:       'pi-exclamation-triangle',
      CAPA:      'pi-check-circle',
      AUDIT:     'pi-search',
      VISIT:     'pi-calendar',
      CONTRACT:  'pi-file',
      DESK:      'pi-inbox',
    };
    return icons[event.eventType] ?? 'pi-circle';
  }

  /**
   * Retourne la couleur de fond du marker selon la sévérité ou un défaut par type.
   *
   * @param event événement de timeline
   * @returns couleur hexadécimale
   */
  protected getMarkerColor(event: TimelineEvent): string {
    if (event.severity && SEVERITY_COLOR[event.severity as keyof typeof SEVERITY_COLOR]) {
      return SEVERITY_COLOR[event.severity as keyof typeof SEVERITY_COLOR];
    }
    const defaults: Record<string, string> = {
      VISIT:    '#3b82f6',
      CONTRACT: '#10b981',
      DESK:     '#6366f1',
    };
    return defaults[event.eventType] ?? '#94a3b8';
  }

  /**
   * Retourne la couleur de texte pour un badge de sévérité.
   *
   * @param severity valeur de sévérité
   * @returns couleur hexadécimale
   */
  protected getSeverityColor(severity: string): string {
    return SEVERITY_COLOR[severity as keyof typeof SEVERITY_COLOR] ?? '#6b7280';
  }

  /**
   * Retourne la couleur de fond (opacité réduite) pour un badge de sévérité.
   *
   * @param severity valeur de sévérité
   * @returns couleur hexadécimale avec opacité
   */
  protected getSeverityBg(severity: string): string {
    const colors: Record<string, string> = {
      LOW:      '#d1fae5',
      MEDIUM:   '#fef3c7',
      HIGH:     '#fee2e2',
      CRITICAL: '#ede9fe',
    };
    return colors[severity] ?? '#f3f4f6';
  }
}
