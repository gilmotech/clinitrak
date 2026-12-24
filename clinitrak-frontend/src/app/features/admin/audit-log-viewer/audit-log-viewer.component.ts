import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsInput, GdsSelect, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { GdsDatePicker } from '@gilmotech/design-system/date-picker';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { AdminService } from '../../../core/services/admin.service';
import { AuditLog } from '../../../core/models/admin.model';

/** Options pour le filtre d'action. */
const ACTION_OPTIONS = [
  { label: 'Toutes les actions', value: '' },
  { label: 'CREATE', value: 'CREATE' },
  { label: 'UPDATE', value: 'UPDATE' },
  { label: 'DELETE', value: 'DELETE' },
  { label: 'LOGIN',  value: 'LOGIN' },
  { label: 'LOGOUT', value: 'LOGOUT' },
  { label: 'EXPORT', value: 'EXPORT' },
];

/**
 * Visionneuse du journal d'audit système.
 *
 * <p>Affiche les entrées d'audit avec filtrage par tenant, action et plage de dates.
 * Permet l'export Excel via un téléchargement de blob binaire.
 */
@Component({
  selector: 'app-audit-log-viewer',
  standalone: true,
  imports: [
    SlicePipe,
    FormsModule,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsDatePicker,
    GdsIcon,
    GdsInput,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header
        heading="Journal d'audit"
        [subtitle]="filteredLogs().length + ' entrée(s) sur ' + logs().length + ' au total'"
      >
        <gds-button variant="secondary" [loading]="isLoading()" (click)="loadLogs()">
          <gds-icon gdsIconLeading name="refresh-cw" [size]="18" />
          Actualiser
        </gds-button>
        <gds-button [loading]="isExporting()" (click)="exportLogs()">
          <gds-icon gdsIconLeading name="table" [size]="18" />
          Exporter Excel
        </gds-button>
      </gt-page-header>

      <!-- Filtres -->
      <gds-card variant="outlined">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
          <gds-input
            label="Tenant"
            placeholder="ID ou nom du tenant"
            [(ngModel)]="filterTenantValue"
            (ngModelChange)="filterTenant.set($event ?? '')"
          />
          <gds-select
            label="Action"
            [options]="actionOptions"
            optionLabel="label"
            optionValue="value"
            [(ngModel)]="filterActionValue"
            (ngModelChange)="filterAction.set($event ?? '')"
          />
          <gds-date-picker
            label="Du"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [(ngModel)]="filterFromValue"
            (ngModelChange)="filterFrom.set($event)"
            clearLabel="Effacer la date"
            openCalendarLabel="Ouvrir le calendrier"
            closeCalendarLabel="Fermer le calendrier"
            panelLabel="Choisir une date"
            calendarLabel="Calendrier"
            previousLabel="Précédent"
            nextLabel="Suivant"
            todayActionLabel="Aujourd'hui"
            clearActionLabel="Effacer"
          />
          <gds-date-picker
            label="Au"
            locale="fr-BE"
            placeholder="jj/mm/aaaa"
            [(ngModel)]="filterToValue"
            (ngModelChange)="filterTo.set($event)"
            clearLabel="Effacer la date"
            openCalendarLabel="Ouvrir le calendrier"
            closeCalendarLabel="Fermer le calendrier"
            panelLabel="Choisir une date"
            calendarLabel="Calendrier"
            previousLabel="Précédent"
            nextLabel="Suivant"
            todayActionLabel="Aujourd'hui"
            clearActionLabel="Effacer"
          />
        </div>
        <div class="mt-3 flex justify-end">
          <gds-button variant="secondary" size="sm" (click)="resetFilters()">
            <gds-icon gdsIconLeading name="x" [size]="16" />
            Réinitialiser les filtres
          </gds-button>
        </div>
      </gds-card>

      <!-- Tableau -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="filteredLogs()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          paginator
          [rows]="20"
          [rowsPerPageOptions]="[10, 20, 50, 100]"
          sortable
          size="sm"
          ariaLabel="Journal d'audit"
          emptyMessage="Aucune entrée d'audit correspondant aux critères."
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
        >
          <ng-template gdsCell="timestamp" let-row="row">
            <span class="whitespace-nowrap text-xs text-ink-soft">{{ row.timestamp | slice:0:19 }}</span>
          </ng-template>
          <ng-template gdsCell="tenantId" let-row="row">
            <span class="font-mono text-xs text-ink-soft">{{ row.tenantId | slice:0:8 }}…</span>
          </ng-template>
          <ng-template gdsCell="userId" let-row="row">
            <span class="font-mono text-xs text-ink-soft">{{ row.userId | slice:0:8 }}…</span>
          </ng-template>
          <ng-template gdsCell="action" let-row="row">
            <gds-badge [variant]="getActionVariant(row.action)" size="sm">{{ row.action }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="entityType" let-row="row">
            <span class="text-xs text-ink-soft">
              @if (row.entityType) {
                {{ row.entityType }}
                @if (row.entityId) {
                  <span class="text-ink-faint"> #{{ row.entityId | slice:0:6 }}</span>
                }
              } @else {
                <span class="text-ink-faint">—</span>
              }
            </span>
          </ng-template>
          <ng-template gdsCell="oldValue" let-row="row">
            <span class="block max-w-xs truncate text-xs text-ink-soft" [title]="row.oldValue ?? ''">
              {{ row.oldValue ? (row.oldValue | slice:0:50) + (row.oldValue.length > 50 ? '…' : '') : '—' }}
            </span>
          </ng-template>
          <ng-template gdsCell="ipAddress" let-row="row">
            <span class="font-mono text-xs text-ink-faint">{{ row.ipAddress ?? '—' }}</span>
          </ng-template>
        </gds-table>
      </gds-card>

    </div>
  `,
})
export class AuditLogViewerComponent implements OnInit {

  private readonly adminService = inject(AdminService);
  private readonly toasts = inject(GdsToastService);

  /** Toutes les entrées d'audit chargées. */
  protected readonly logs = signal<AuditLog[]>([]);

  /** Indique si le chargement est en cours. */
  protected readonly isLoading = signal(false);

  /** Indique si l'export est en cours. */
  protected readonly isExporting = signal(false);

  // Filtres (signals)
  protected readonly filterTenant = signal('');
  protected readonly filterAction = signal('');
  protected readonly filterFrom = signal<Date | null>(null);
  protected readonly filterTo = signal<Date | null>(null);

  // Liaisons ngModel
  protected filterTenantValue = '';
  protected filterActionValue = '';
  protected filterFromValue: Date | null = null;
  protected filterToValue: Date | null = null;

  protected readonly actionOptions = ACTION_OPTIONS;

  /** Colonnes du tableau du journal d'audit. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'timestamp', header: 'Horodatage', sortable: true },
    { field: 'tenantId', header: 'Tenant', sortable: true },
    { field: 'userId', header: 'Utilisateur', sortable: true },
    { field: 'action', header: 'Action', sortable: true },
    { field: 'entityType', header: 'Entité', sortable: true },
    { field: 'oldValue', header: 'Ancienne valeur' },
    { field: 'ipAddress', header: 'IP', sortable: true },
  ];

  /**
   * Logs filtrés selon les critères courants.
   * Recalculé automatiquement à chaque changement de filtre.
   */
  protected readonly filteredLogs = computed(() => {
    const tenant = this.filterTenant().toLowerCase();
    const action = this.filterAction();
    const from   = this.filterFrom();
    const to     = this.filterTo();

    return this.logs().filter(log => {
      if (tenant && !log.tenantId.toLowerCase().includes(tenant)) return false;
      if (action && log.action !== action) return false;
      if (from) {
        const ts = new Date(log.timestamp);
        if (ts < from) return false;
      }
      if (to) {
        const ts = new Date(log.timestamp);
        const endOfDay = new Date(to);
        endOfDay.setHours(23, 59, 59, 999);
        if (ts > endOfDay) return false;
      }
      return true;
    });
  });

  /** Charge les logs au démarrage. */
  ngOnInit(): void {
    this.loadLogs();
  }

  /** Récupère les entrées d'audit depuis l'API. */
  protected loadLogs(): void {
    this.isLoading.set(true);
    this.adminService.getAuditLogs().subscribe({
      next: (data) => {
        this.logs.set(data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toasts.error('Impossible de charger le journal d\'audit.');
      },
    });
  }

  /**
   * Exporte le journal d'audit en Excel et déclenche le téléchargement.
   */
  protected exportLogs(): void {
    this.isExporting.set(true);
    this.adminService.exportAuditLogs().subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
        this.isExporting.set(false);
      },
      error: () => {
        this.isExporting.set(false);
        this.toasts.error('Impossible d\'exporter le journal d\'audit.');
      },
    });
  }

  /** Remet tous les filtres à zéro. */
  protected resetFilters(): void {
    this.filterTenantValue = '';
    this.filterActionValue = '';
    this.filterFromValue   = null;
    this.filterToValue     = null;
    this.filterTenant.set('');
    this.filterAction.set('');
    this.filterFrom.set(null);
    this.filterTo.set(null);
  }

  /**
   * Retourne la variante de badge selon l'action d'audit.
   *
   * @param action Type d'action
   */
  protected getActionVariant(action: string): GdsBadgeVariant {
    switch (action) {
      case 'CREATE': return 'success';
      case 'UPDATE': return 'info';
      case 'DELETE': return 'danger';
      case 'LOGIN':  return 'neutral';
      case 'EXPORT': return 'warning';
      default:       return 'neutral';
    }
  }
}
