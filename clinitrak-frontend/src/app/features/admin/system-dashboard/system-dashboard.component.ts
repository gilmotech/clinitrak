import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { KnobModule } from 'primeng/knob';
import { ProgressBarModule } from 'primeng/progressbar';
import { CardModule } from 'primeng/card';
import { TagModule } from 'primeng/tag';
import { ButtonModule } from 'primeng/button';
import { AdminService } from '../../../core/services/admin.service';
import { SystemHealth } from '../../../core/models/admin.model';

/**
 * Tableau de bord système de l'administration CliniTrak.
 *
 * <p>Affiche l'état de santé de chaque service via un knob global
 * et des cartes individuelles avec progress bar par service.
 */
@Component({
  selector: 'app-system-dashboard',
  standalone: true,
  imports: [SlicePipe, FormsModule, KnobModule, ProgressBarModule, CardModule, TagModule, ButtonModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="p-6">

      <!-- Titre -->
      <div class="flex justify-between items-center mb-6">
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Tableau de bord système</h1>
          <p class="text-sm text-gray-500 mt-1">
            @if (health()?.checkedAt) {
              Dernière vérification : {{ health()!.checkedAt | slice:0:19 | slice:0:10 }}
              à {{ health()!.checkedAt | slice:11:19 }}
            } @else {
              Chargement...
            }
          </p>
        </div>
        <p-button
          label="Actualiser"
          icon="pi pi-refresh"
          severity="secondary"
          [loading]="isLoading()"
          (onClick)="loadHealth()"
        />
      </div>

      @if (isLoading() && !health()) {
        <div class="text-center py-16 text-gray-400">
          <i class="pi pi-spin pi-spinner text-4xl"></i>
          <p class="mt-4">Vérification de l'état des services...</p>
        </div>
      } @else if (health()) {

        <!-- Score global -->
        <div class="flex flex-col items-center mb-10">
          <p class="text-sm font-medium text-gray-600 mb-4">État global du système</p>
          <p-knob
            [ngModel]="healthScore()"
            [readonly]="true"
            [size]="150"
            [valueColor]="health()!.status === 'UP' ? '#10b981' : '#ef4444'"
            rangeColor="#e5e7eb"
            textColor="#111827"
          />
          <div class="mt-3">
            <p-tag
              [value]="health()!.status === 'UP' ? 'Tous les services opérationnels' : 'Dégradation détectée'"
              [severity]="health()!.status === 'UP' ? 'success' : 'danger'"
            />
          </div>
        </div>

        <!-- Grille des services -->
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          @for (entry of serviceEntries(); track entry.name) {
            <p-card>
              <div class="flex items-center justify-between mb-3">
                <h3 class="font-semibold text-gray-800 capitalize">{{ entry.name }}</h3>
                <p-tag
                  [value]="entry.status"
                  [severity]="entry.status === 'UP' ? 'success' : 'danger'"
                />
              </div>
              <p-progressBar
                [value]="entry.status === 'UP' ? 100 : 0"
                [showValue]="false"
                styleClass="h-2"
                [color]="entry.status === 'UP' ? '#10b981' : '#ef4444'"
              />
              <p class="text-xs text-gray-400 mt-2">
                @if (entry.status === 'UP') {
                  Service opérationnel
                } @else {
                  Service indisponible
                }
              </p>
            </p-card>
          }
        </div>

      } @else {
        <div class="text-center py-16 text-gray-400">
          <i class="pi pi-exclamation-triangle text-4xl block mb-4"></i>
          <p>Impossible de récupérer l'état du système.</p>
          <p-button label="Réessayer" icon="pi pi-refresh" (onClick)="loadHealth()" styleClass="mt-4" />
        </div>
      }

    </div>
  `,
})
export class SystemDashboardComponent implements OnInit {

  private readonly adminService = inject(AdminService);

  /** État de santé du système. */
  protected readonly health = signal<SystemHealth | null>(null);

  /** Indique si le chargement est en cours. */
  protected readonly isLoading = signal(false);

  /** Score global : 100 si UP, moyenne sinon. */
  protected readonly healthScore = computed(() => {
    const h = this.health();
    if (!h) return 0;
    if (h.status === 'UP') return 100;
    const services = Object.values(h.services);
    if (services.length === 0) return 0;
    const upCount = services.filter(s => s === 'UP').length;
    return Math.round((upCount / services.length) * 100);
  });

  /** Entrées des services formatées pour l'affichage. */
  protected readonly serviceEntries = computed(() => {
    const h = this.health();
    if (!h) return [];
    return Object.entries(h.services).map(([name, status]) => ({ name, status }));
  });

  /** Charge les données au démarrage. */
  ngOnInit(): void {
    this.loadHealth();
  }

  /**
   * Récupère l'état de santé depuis l'API.
   */
  protected loadHealth(): void {
    this.isLoading.set(true);
    this.adminService.getSystemHealth().subscribe({
      next: (h) => {
        this.health.set(h);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }
}
