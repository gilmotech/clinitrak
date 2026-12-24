import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { CtcService } from '../../../core/services/ctc.service';
import {
  REGULATORY_STATUS_SEVERITY,
  SponsorStudy,
} from '../../../core/models/ctc.model';

/**
 * Composant tableau de bord des études dont le CUSL est promoteur.
 *
 * <p>Affiche pour chaque étude : l'ID étude, le statut réglementaire,
 * une barre de progression budget (budgetSpent / budgetTotal),
 * le PM et le nombre de CRA associés.
 *
 * <p>Le lien vers le détail d'une étude est disponible via le composant
 * {@link CTCStudyDetailComponent} (route {@code /ctc/study/:studyId}).
 */
@Component({
  selector: 'app-sponsor-study-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    RouterLink,
    ButtonModule,
    TableModule,
    TagModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="space-y-6">

      <!-- En-tête -->
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-bold text-gray-900">Études promoteur</h2>
          <p class="text-sm text-gray-500 mt-1">Études dont le CUSL est promoteur</p>
        </div>
        <p-button
          label="Voir le tableau de bord CTC"
          icon="pi pi-arrow-left"
          severity="secondary"
          [outlined]="true"
          routerLink="/ctc"
        />
      </div>

      <!-- Chargement -->
      @if (isLoading()) {
        <div class="flex justify-center py-12">
          <i class="pi pi-spin pi-spinner text-4xl text-blue-500"></i>
        </div>
      }

      <!-- Tableau -->
      @if (!isLoading()) {
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <p-table
            [value]="studies()"
            [scrollable]="true"
            [paginator]="true"
            [rows]="15"
            emptyMessage="Aucune étude promoteur trouvée"
            styleClass="text-sm"
          >
            <ng-template pTemplate="header">
              <tr class="bg-gray-50">
                <th class="font-semibold text-xs text-gray-600 px-3 py-3">ID Étude</th>
                <th class="font-semibold text-xs text-gray-600 px-3 py-3">Statut réglementaire</th>
                <th class="font-semibold text-xs text-gray-600 px-3 py-3 w-48">Budget</th>
                <th class="font-semibold text-xs text-gray-600 px-3 py-3">PM</th>
                <th class="font-semibold text-xs text-gray-600 px-3 py-3">Nb CRA</th>
                <th class="font-semibold text-xs text-gray-600 px-3 py-3">Actions</th>
              </tr>
            </ng-template>
            <ng-template pTemplate="body" let-study>
              <tr class="hover:bg-gray-50">

                <!-- ID Étude -->
                <td class="px-3 py-4 font-mono text-xs text-blue-600">
                  <a [routerLink]="['/ctc/study', study.studyId]"
                     class="hover:underline">
                    {{ study.studyId | slice:0:8 }}...
                  </a>
                </td>

                <!-- Statut réglementaire -->
                <td class="px-3 py-4">
                  <p-tag
                    [value]="study.regulatoryStatusLabel"
                    [severity]="getRegulatoryStatusSeverity(study)"
                  />
                </td>

                <!-- Barre de progression budget -->
                <td class="px-3 py-4">
                  @if (study.budgetTotal && study.budgetSpent !== undefined) {
                    <div class="space-y-1">
                      <div class="flex justify-between text-xs text-gray-500">
                        <span>{{ study.budgetSpent | number:'1.0-0' }} €</span>
                        <span>{{ study.budgetTotal | number:'1.0-0' }} €</span>
                      </div>
                      <div class="w-full bg-gray-200 rounded-full h-2">
                        <div
                          class="h-2 rounded-full transition-all"
                          [class]="getBudgetBarClass(study)"
                          [style.width]="getBudgetPercent(study) + '%'"
                        ></div>
                      </div>
                      <p class="text-xs text-gray-400 text-right">
                        {{ getBudgetPercent(study) | number:'1.0-1' }}%
                      </p>
                    </div>
                  } @else {
                    <span class="text-xs text-gray-300">Non défini</span>
                  }
                </td>

                <!-- Project Manager -->
                <td class="px-3 py-4 text-xs text-gray-700">
                  {{ study.projectManagerId ?? '—' }}
                </td>

                <!-- Nombre de CRA -->
                <td class="px-3 py-4">
                  <span class="bg-blue-100 text-blue-700 text-xs font-semibold
                               px-2 py-0.5 rounded-full">
                    {{ study.craIds.length }}
                  </span>
                </td>

                <!-- Actions -->
                <td class="px-3 py-4">
                  <p-button
                    icon="pi pi-eye"
                    severity="secondary"
                    [outlined]="true"
                    size="small"
                    [routerLink]="['/ctc/study', study.studyId]"
                    pTooltip="Voir le détail"
                  />
                </td>

              </tr>
            </ng-template>
          </p-table>
        </div>
      }

    </div>
  `,
})
export class SponsorStudyDashboardComponent implements OnInit {

  private readonly ctcService = inject(CtcService);

  /** Liste des études promoteur. */
  protected readonly studies = signal<SponsorStudy[]>([]);

  /** Indicateur de chargement. */
  protected readonly isLoading = signal(false);

  // ─────────────────────────────────────────────────────────────

  ngOnInit(): void {
    this.loadStudies();
  }

  /**
   * Charge la liste des études promoteur depuis l'API.
   */
  protected loadStudies(): void {
    this.isLoading.set(true);
    this.ctcService.getSponsorStudies().subscribe({
      next: (data) => {
        this.studies.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Erreur chargement études promoteur', err);
        this.isLoading.set(false);
      },
    });
  }

  /**
   * Retourne le pourcentage du budget consommé (0–100, plafonné à 100).
   *
   * @param study étude promoteur
   * @returns pourcentage consommé
   */
  protected getBudgetPercent(study: SponsorStudy): number {
    if (!study.budgetTotal || !study.budgetSpent) return 0;
    return Math.min((study.budgetSpent / study.budgetTotal) * 100, 100);
  }

  /**
   * Retourne la classe CSS de la barre de budget selon le niveau de consommation.
   *
   * @param study étude promoteur
   * @returns classe Tailwind
   */
  protected getBudgetBarClass(study: SponsorStudy): string {
    const pct = this.getBudgetPercent(study);
    if (pct >= 90) return 'bg-red-500';
    if (pct >= 70) return 'bg-yellow-500';
    return 'bg-green-500';
  }

  /**
   * Retourne la sévérité PrimeNG Tag pour le statut réglementaire d'une étude.
   *
   * @param study étude promoteur
   * @returns sévérité PrimeNG
   */
  protected getRegulatoryStatusSeverity(study: SponsorStudy): 'success' | 'info' | 'secondary' | 'contrast' | 'warning' | 'danger' | undefined {
    return REGULATORY_STATUS_SEVERITY[study.regulatoryStatus] ?? 'info';
  }
}
