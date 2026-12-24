import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  GdsBadge, GdsBadgeVariant, GdsButton, GdsCard, GdsIcon, GdsInput, GdsModal, GdsMultiSelect, GdsSelect, GdsToastService,
} from '@gilmotech/design-system';
import { GtPageHeader } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn } from '@gilmotech/design-system/table';
import { AdminService } from '../../../core/services/admin.service';
import {
  AdminTenant,
  MODULE_OPTIONS,
  ModuleType,
  SUBSCRIPTION_OPTIONS,
  TenantStatus,
  SubscriptionType,
} from '../../../core/models/admin.model';

/** Variante de badge par statut de tenant. */
const STATUS_VARIANT: Record<TenantStatus, GdsBadgeVariant> = {
  [TenantStatus.ACTIVE]:    'success',
  [TenantStatus.INACTIVE]:  'neutral',
  [TenantStatus.SUSPENDED]: 'danger',
};

/** Variante de badge par type d'abonnement. */
const SUBSCRIPTION_VARIANT: Record<SubscriptionType, GdsBadgeVariant> = {
  [SubscriptionType.BASIC]:        'neutral',
  [SubscriptionType.PROFESSIONAL]: 'info',
  [SubscriptionType.ENTERPRISE]:   'success',
};

/**
 * Liste et gestion des tenants de la plateforme CliniTrak.
 *
 * <p>Permet la création de nouveaux tenants via une modale (ReactiveForm)
 * et l'accès à la configuration de chaque tenant.
 */
@Component({
  selector: 'app-tenant-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    SlicePipe,
    RouterLink,
    GdsBadge,
    GdsButton,
    GdsCard,
    GdsIcon,
    GdsInput,
    GdsModal,
    GdsMultiSelect,
    GdsSelect,
    GdsTable,
    GdsTableCell,
    GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-6">

      <gt-page-header heading="Gestion des tenants" [subtitle]="tenants().length + ' tenant(s) enregistré(s)'">
        <gds-button (click)="openCreateDialog()">
          <gds-icon gdsIconLeading name="plus" [size]="18" />
          Nouveau tenant
        </gds-button>
      </gt-page-header>

      <!-- Tableau -->
      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="tenants()"
          [columns]="columns"
          [loading]="isLoading()"
          dataKey="id"
          paginator
          [rows]="15"
          [rowsPerPageOptions]="[15, 30, 50]"
          sortable
          size="sm"
          ariaLabel="Liste des tenants"
          emptyMessage="Aucun tenant enregistré."
          rowsPerPageLabel="Lignes par page"
          paginationLabel="Pagination"
          firstPageLabel="Première page"
          previousPageLabel="Page précédente"
          nextPageLabel="Page suivante"
          lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}"
          currentPageReportTemplate="{first} – {last} sur {totalRecords}"
        >
          <ng-template gdsCell="name" let-row="row">
            <span class="font-semibold text-ink">{{ row.name }}</span>
          </ng-template>
          <ng-template gdsCell="slug" let-row="row">
            <span class="font-mono text-xs text-ink-soft">{{ row.slug }}</span>
          </ng-template>
          <ng-template gdsCell="domain" let-row="row">
            <span class="text-ink-soft">{{ row.domain || '—' }}</span>
          </ng-template>
          <ng-template gdsCell="subscriptionTypeLabel" let-row="row">
            <gds-badge [variant]="getSubscriptionVariant(row.subscriptionType)">{{ row.subscriptionTypeLabel }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="activeModules" let-row="row">
            <div class="flex flex-wrap gap-1">
              @for (mod of row.activeModules; track mod) {
                <gds-badge variant="info" size="sm">{{ mod }}</gds-badge>
              }
            </div>
          </ng-template>
          <ng-template gdsCell="statusLabel" let-row="row">
            <gds-badge [variant]="getStatusVariant(row.status)" dot>{{ row.statusLabel }}</gds-badge>
          </ng-template>
          <ng-template gdsCell="createdAt" let-row="row">
            <span class="text-xs text-ink-soft">{{ row.createdAt | slice:0:10 }}</span>
          </ng-template>
          <ng-template gdsCell="actions" let-row="row">
            <a [routerLink]="['/admin/tenants', row.id, 'config']" class="no-underline">
              <gds-button size="sm" variant="secondary">
                <gds-icon gdsIconLeading name="settings" [size]="16" />
                Configurer
              </gds-button>
            </a>
          </ng-template>
        </gds-table>
      </gds-card>

      <!-- Modale création -->
      <gds-modal
        [open]="showDialog()"
        heading="Créer un nouveau tenant"
        size="md"
        closeLabel="Fermer"
        (dismiss)="closeDialog()"
      >
        <form [formGroup]="createForm" (ngSubmit)="submitCreate()" class="flex flex-col gap-4">
          <gds-input
            label="Nom"
            required
            formControlName="name"
            placeholder="Clinique XYZ"
            [error]="createForm.controls.name.dirty && createForm.controls.name.errors?.['required'] ? 'Obligatoire' : ''"
          />
          <gds-input
            label="Slug"
            required
            formControlName="slug"
            placeholder="clinique-xyz"
            hint="Identifiant unique URL-friendly (minuscules, tirets)"
          />
          <gds-input label="Domaine" formControlName="domain" placeholder="clinique-xyz.clinitrak.be" />
          <gds-multi-select
            label="Modules actifs"
            formControlName="activeModules"
            [options]="moduleOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner les modules"
            selectAllLabel="Tout sélectionner"
            selectedItemsLabel="{0} modules sélectionnés"
            clearLabel="Tout effacer"
          />
          <gds-select
            label="Type d'abonnement"
            required
            formControlName="subscriptionType"
            [options]="subscriptionOptions"
            optionLabel="label"
            optionValue="value"
            placeholder="Sélectionner"
          />
        </form>

        <div gdsFooter class="flex justify-end gap-2">
          <gds-button variant="ghost" (click)="closeDialog()">Annuler</gds-button>
          <gds-button [loading]="isSaving()" [disabled]="createForm.invalid || isSaving()" (click)="submitCreate()">
            <gds-icon gdsIconLeading name="check" [size]="18" />
            Créer le tenant
          </gds-button>
        </div>
      </gds-modal>

    </div>
  `,
})
export class TenantListComponent implements OnInit {

  private readonly adminService = inject(AdminService);
  private readonly fb = inject(FormBuilder);
  private readonly toasts = inject(GdsToastService);

  /** Liste des tenants. */
  protected readonly tenants = signal<AdminTenant[]>([]);

  /** Indique si le chargement est en cours. */
  protected readonly isLoading = signal(false);

  /** Indique si la sauvegarde est en cours. */
  protected readonly isSaving = signal(false);

  /** Contrôle la visibilité de la modale de création. */
  protected readonly showDialog = signal(false);

  protected readonly moduleOptions = MODULE_OPTIONS;
  protected readonly subscriptionOptions = SUBSCRIPTION_OPTIONS;

  /** Colonnes du tableau des tenants. */
  protected readonly columns: GdsTableColumn[] = [
    { field: 'name', header: 'Nom', sortable: true },
    { field: 'slug', header: 'Slug', sortable: true },
    { field: 'domain', header: 'Domaine', sortable: true },
    { field: 'subscriptionTypeLabel', header: 'Abonnement', sortable: true },
    { field: 'activeModules', header: 'Modules actifs' },
    { field: 'statusLabel', header: 'Statut', sortable: true },
    { field: 'createdAt', header: 'Créé le', sortable: true },
    { field: 'actions', header: '', align: 'end' },
  ];

  protected readonly createForm = this.fb.group({
    name:             ['', Validators.required],
    slug:             ['', Validators.required],
    domain:           [''],
    activeModules:    [[] as ModuleType[]],
    subscriptionType: ['', Validators.required],
  });

  /** Variante de badge selon le statut du tenant. */
  protected getStatusVariant(status: TenantStatus): GdsBadgeVariant {
    return STATUS_VARIANT[status] ?? 'neutral';
  }

  /** Variante de badge selon le type d'abonnement. */
  protected getSubscriptionVariant(sub: SubscriptionType): GdsBadgeVariant {
    return SUBSCRIPTION_VARIANT[sub] ?? 'neutral';
  }

  /** Charge les tenants au démarrage. */
  ngOnInit(): void {
    this.loadTenants();
  }

  /** Récupère la liste des tenants depuis l'API. */
  private loadTenants(): void {
    this.isLoading.set(true);
    this.adminService.getTenants().subscribe({
      next: (data) => {
        this.tenants.set(data);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toasts.error('Impossible de charger la liste des tenants.');
      },
    });
  }

  /** Ouvre le dialog de création et réinitialise le formulaire. */
  protected openCreateDialog(): void {
    this.createForm.reset({ activeModules: [], subscriptionType: '' });
    this.showDialog.set(true);
  }

  /** Ferme la modale de création. */
  protected closeDialog(): void {
    this.showDialog.set(false);
  }

  /**
   * Soumet le formulaire de création de tenant.
   */
  protected submitCreate(): void {
    if (this.createForm.invalid) return;

    this.isSaving.set(true);
    this.adminService.createTenant(this.createForm.value as Partial<AdminTenant>).subscribe({
      next: (tenant) => {
        this.tenants.update(list => [...list, tenant]);
        this.isSaving.set(false);
        this.showDialog.set(false);
        this.toasts.success('Tenant créé.');
      },
      error: () => {
        this.isSaving.set(false);
        this.toasts.error('Impossible de créer le tenant.');
      },
    });
  }
}
