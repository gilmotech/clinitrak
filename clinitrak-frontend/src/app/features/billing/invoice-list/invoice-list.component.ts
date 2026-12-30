import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { GdsTable, GdsTableCell, GdsTableColumn, GdsTableLazyEvent } from '@gilmotech/design-system/table';
import { BillingService } from '../../../core/services/billing.service';
import { billingLabel } from '../../../core/labels/billing.labels';
import { hasAnyRole } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';
import {
  BILLING_MANAGER_ROLES,
  INVOICE_STATUS_LABEL,
  INVOICE_STATUS_SEVERITY,
  Invoice,
  InvoiceStatus,
} from '../../../core/models/billing.model';

/**
 * Liste paginée des factures du tenant, avec filtre de statut, accès à la création, à l'export comptable et à la
 * génération d'une échéance depuis un contrat CTC. Une ligne se clique pour ouvrir le détail.
 */
@Component({
  selector: 'app-invoice-list',
  standalone: true,
  imports: [
    CurrencyPipe, DatePipe, FormsModule, ReactiveFormsModule, RouterLink,
    GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GdsSelect, GdsTable, GdsTableCell, GtAlert, GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col gap-4">
      <gt-page-header heading="Facturation">
        <span class="sr-only">{{ total() }} facture(s)</span>
        @if (canManage()) {
          <gds-button variant="ghost" (click)="openExport()">
            <gds-icon gdsIconLeading name="download" [size]="18" />
            Exporter
          </gds-button>
          <a routerLink="/billing/exports" class="no-underline"><gds-button variant="ghost">Profils d'export</gds-button></a>
          <a routerLink="/billing/settings" class="no-underline"><gds-button variant="ghost">Paramètres</gds-button></a>
          <gds-button variant="secondary" (click)="contractDialog.set(true)">Depuis un contrat</gds-button>
        }
        <a routerLink="/billing/new" class="no-underline">
          <gds-button>
            <gds-icon gdsIconLeading name="plus" [size]="18" />
            Nouvelle facture
          </gds-button>
        </a>
      </gt-page-header>

      <p class="m-0 text-sm text-ink-soft">
        {{ total() }} facture(s)
        @if (canManage() && overdue() > 0) {
          <span class="ms-2 font-semibold text-accent-red">· {{ overdue() }} en retard</span>
        }
      </p>

      <div class="w-56">
        <gds-select
          ariaLabel="Filtrer par statut" [options]="statusOptions" optionLabel="label" optionValue="value"
          [ngModel]="status()" (ngModelChange)="onStatusChange($event)"
        />
      </div>

      @if (error()) { <gt-alert variant="danger">{{ error() }}</gt-alert> }

      <gds-card variant="outlined" padding="p-0">
        <gds-table
          [value]="invoices()" [columns]="columns" lazy paginator [rows]="pageSize" [totalRecords]="total()" [loading]="loading()"
          dataKey="id" rowClickable [sortable]="false" ariaLabel="Liste des factures" emptyMessage="Aucune facture"
          rowsPerPageLabel="Lignes par page" paginationLabel="Pagination" firstPageLabel="Première page"
          previousPageLabel="Page précédente" nextPageLabel="Page suivante" lastPageLabel="Dernière page"
          pageLinkLabel="Page {page}" currentPageReportTemplate="{first} – {last} sur {totalRecords}"
          (lazyLoad)="load($event)" (rowClick)="open($event)"
        >
          <ng-template gdsCell="invoiceNumber" let-inv="row">
            <span class="font-mono">{{ inv.invoiceNumber ?? '—' }}</span>
            @if (inv.docType === 'CREDIT_NOTE') { <span class="ms-1 text-xs text-accent-amber">(crédit)</span> }
          </ng-template>
          <ng-template gdsCell="studyId" let-inv="row"><span class="font-mono text-xs">{{ inv.studyId ?? '—' }}</span></ng-template>
          <ng-template gdsCell="issueDate" let-inv="row">{{ inv.issueDate ? (inv.issueDate | date:'dd/MM/yyyy') : '—' }}</ng-template>
          <ng-template gdsCell="dueDate" let-inv="row">
            <span [class.text-accent-red]="inv.overdue">{{ inv.dueDate ? (inv.dueDate | date:'dd/MM/yyyy') : '—' }}</span>
          </ng-template>
          <ng-template gdsCell="totalInclVat" let-inv="row">
            {{ inv.docType === 'CREDIT_NOTE' ? '− ' : '' }}{{ inv.totalInclVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}
          </ng-template>
          <ng-template gdsCell="status" let-inv="row">
            <gds-badge [variant]="severity(inv.status)" dot>{{ label(inv.status) }}</gds-badge>
          </ng-template>
        </gds-table>
      </gds-card>
    </div>

    <gds-modal [open]="exportDialog()" heading="Export comptable" size="md" closeLabel="Fermer" (dismiss)="exportDialog.set(false)">
      <div class="flex flex-col gap-3">
        <p class="m-0 text-xs text-ink-soft">
          Documents numérotés (factures et notes de crédit) dont la date d'émission est dans la période, un an maximum.
          CSV : notes de crédit en négatif ; JSON : montants positifs avec le type de document.
        </p>
        <div class="grid grid-cols-3 gap-2">
          <gds-select label="Format" [options]="exportFormats()" [ngModel]="exportFormat" (ngModelChange)="exportFormat = $event" />
          <gds-input label="Du" type="date" [ngModel]="exportFrom" (ngModelChange)="exportFrom = $event" />
          <gds-input label="Au" type="date" [ngModel]="exportTo" (ngModelChange)="exportTo = $event" />
        </div>
        @if (exportError()) { <gt-alert variant="danger">{{ exportError() }}</gt-alert> }
      </div>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="exportDialog.set(false)">Retour</gds-button>
        <gds-button [disabled]="!exportFrom || !exportTo || exporting()" [loading]="exporting()" (click)="runExport()">
          <gds-icon gdsIconLeading name="download" [size]="18" />
          Télécharger
        </gds-button>
      </div>
    </gds-modal>

    <gds-modal
      [open]="contractDialog()" heading="Générer une échéance depuis un contrat CTC" size="md" closeLabel="Fermer"
      (dismiss)="contractDialog.set(false)"
    >
      <form [formGroup]="contractForm" (ngSubmit)="generate()" class="flex flex-col gap-3" id="contract-form">
        <p class="m-0 text-xs text-ink-soft">
          Le montant du contrat (hors TVA) est étalé sur le nombre d'échéances choisi ; chaque génération crée le brouillon de
          l'échéance suivante.
        </p>
        <gds-input label="Identifiant du contrat" required formControlName="contractId" placeholder="UUID du contrat" />
        <div class="grid grid-cols-2 gap-3">
          <gds-input-number label="Nombre d'échéances" required formControlName="installments" [min]="1" [max]="120" />
          <gds-input-number label="TVA (%)" required formControlName="vatRate" [min]="0" [max]="100" />
        </div>
        <gds-input [label]="t('billing.invoice.customer')" required formControlName="customerName" />
        <gds-input [label]="t('billing.customer.vatNumber')" formControlName="customerVat" />
        @if (dueMessage()) { <gt-alert variant="success">{{ dueMessage() }}</gt-alert> }
        @if (dialogError()) { <gt-alert variant="danger">{{ dialogError() }}</gt-alert> }
      </form>
      <div gdsFooter class="flex flex-wrap justify-end gap-2">
        <gds-button variant="ghost" (click)="contractDialog.set(false)">Annuler</gds-button>
        <gds-button variant="secondary" [disabled]="contractForm.controls.contractId.invalid || generating()" (click)="generateDue()">
          Échéances dues (contrat avec échéancier)
        </gds-button>
        <gds-button [disabled]="contractForm.invalid || generating()" [loading]="generating()" (click)="generate()">Générer le brouillon</gds-button>
      </div>
    </gds-modal>
  `,
})
export class InvoiceListComponent implements OnInit {
  private readonly billing = inject(BillingService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** Libellé par défaut d'une clé du module. */
  protected readonly t = billingLabel;

  /** Vrai pour la comptabilité ; la pharmacie et l'éthique ne gèrent que leurs brouillons (le serveur fait foi). */
  readonly canManage = hasAnyRole(...BILLING_MANAGER_ROLES as SystemRole[]);

  readonly pageSize = 20;
  protected readonly columns: GdsTableColumn[] = [
    { field: 'invoiceNumber', header: billingLabel('billing.invoice.number') },
    { field: 'customerName', header: billingLabel('billing.invoice.customer') },
    { field: 'studyId', header: billingLabel('billing.invoice.study') },
    { field: 'issueDate', header: billingLabel('billing.invoice.issueDate') },
    { field: 'dueDate', header: billingLabel('billing.invoice.dueDate') },
    { field: 'totalInclVat', header: billingLabel('billing.invoice.total'), align: 'end' },
    { field: 'status', header: billingLabel('billing.invoice.status') },
  ];
  /** Options du filtre de statut (libellés centraux). */
  readonly statusOptions = [
    { label: billingLabel('billing.status.all'), value: null as InvoiceStatus | null },
    ...(Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).map(s => ({ label: billingLabel('billing.status.' + s), value: s as InvoiceStatus | null })),
  ];

  readonly invoices = signal<Invoice[]>([]);
  readonly total = signal(0);
  readonly overdue = signal(0);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly status = signal<InvoiceStatus | null>(null);
  readonly contractDialog = signal(false);
  readonly generating = signal(false);
  readonly dialogError = signal<string | null>(null);
  readonly dueMessage = signal<string | null>(null);
  readonly exportDialog = signal(false);
  readonly exportFormats = signal<string[]>(['csv']);
  readonly exporting = signal(false);
  readonly exportError = signal<string | null>(null);
  exportFormat = 'csv';
  exportFrom = '';
  exportTo = '';

  private page = 0;

  readonly contractForm = this.fb.nonNullable.group({
    contractId: ['', [Validators.required, Validators.pattern(/^[0-9a-fA-F-]{36}$/)]],
    installments: [1, [Validators.required, Validators.min(1), Validators.max(120)]],
    vatRate: [21, [Validators.required, Validators.min(0), Validators.max(100)]],
    customerName: ['', [Validators.required, Validators.maxLength(255)]],
    customerVat: [''],
  });

  ngOnInit(): void {
    this.fetch();   // gds-table n'émet (lazyLoad) qu'aux changements de page : le chargement initial est à nous
    if (!this.canManage()) {
      return;   // le compteur de retards est financier ; la pharmacie et l'éthique ne voient que leurs brouillons
    }
    this.billing.overdueCount().subscribe({ next: r => this.overdue.set(r.overdue), error: () => this.overdue.set(0) });
  }

  /** Chargement paginé déclenché par le tableau. */
  load(event: GdsTableLazyEvent): void {
    this.page = Math.floor((event.first ?? 0) / (event.rows ?? this.pageSize));
    this.fetch();
  }

  /** Changement de filtre : retour à la première page. */
  onStatusChange(value: InvoiceStatus | null): void {
    this.status.set(value ?? null);
    this.page = 0;
    this.fetch();
  }

  /** Ouvre le détail d'une facture. */
  open(inv: Invoice): void {
    this.router.navigate(['/billing', inv.id]);
  }

  label(s: InvoiceStatus): string {
    return billingLabel('billing.status.' + s);
  }

  severity(s: InvoiceStatus) {
    return INVOICE_STATUS_SEVERITY[s];
  }

  /** Génère le brouillon de l'échéance suivante puis l'ouvre. */
  generate(): void {
    if (this.contractForm.invalid) {
      return;
    }
    const v = this.contractForm.getRawValue();
    this.generating.set(true);
    this.dialogError.set(null);
    this.billing.createFromContract({
      contractId: v.contractId.trim(),
      installments: v.installments,
      vatRate: v.vatRate,
      customerName: v.customerName.trim(),
      customerVat: v.customerVat.trim() || null,
    }).subscribe({
      next: inv => {
        this.generating.set(false);
        this.contractDialog.set(false);
        this.router.navigate(['/billing', inv.id]);
      },
      error: (e: HttpErrorResponse) => {
        this.generating.set(false);
        this.dialogError.set(e.error?.detail ?? 'Génération impossible');
      },
    });
  }

  /** Ouvre le dialogue d'export (période par défaut : année civile en cours) et charge les formats disponibles. */
  openExport(): void {
    const year = new Date().getFullYear();
    this.exportFrom = this.exportFrom || `${year}-01-01`;
    this.exportTo = this.exportTo || `${year}-12-31`;
    this.exportError.set(null);
    this.exportDialog.set(true);
    this.billing.exportFormats().subscribe({
      next: f => {
        if (f.length > 0) {
          this.exportFormats.set(f);
          if (!f.includes(this.exportFormat)) {
            this.exportFormat = f[0];
          }
        }
      },
      error: () => {},
    });
  }

  /** Télécharge l'export de la période choisie. */
  runExport(): void {
    this.exporting.set(true);
    this.exportError.set(null);
    this.billing.exportDocuments(this.exportFormat, this.exportFrom, this.exportTo).subscribe({
      next: blob => {
        this.exporting.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `export-facturation-${this.exportFrom}_${this.exportTo}.${this.exportFormat}`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (e: HttpErrorResponse) => {
        this.exporting.set(false);
        if (e.error instanceof Blob) {
          e.error.text().then(txt => {
            try {
              this.exportError.set(JSON.parse(txt).detail ?? 'Export impossible');
            } catch {
              this.exportError.set('Export impossible');
            }
          });
        } else {
          this.exportError.set('Export impossible');
        }
      },
    });
  }

  /**
   * Génère les brouillons de toutes les échéances dues d'un contrat qui a un échéancier daté (client, TVA et montants
   * viennent du contrat). Rien n'est créé pour une échéance déjà facturée.
   */
  generateDue(): void {
    const id = this.contractForm.controls.contractId;
    if (id.invalid) {
      return;
    }
    this.generating.set(true);
    this.dialogError.set(null);
    this.dueMessage.set(null);
    this.billing.generateDue(id.value.trim()).subscribe({
      next: created => {
        this.generating.set(false);
        this.dueMessage.set(created.length === 0 ? 'Aucune échéance due à facturer' : `${created.length} brouillon(s) créé(s)`);
        if (created.length > 0) {
          this.fetch();
        }
      },
      error: (e: HttpErrorResponse) => {
        this.generating.set(false);
        this.dialogError.set(e.error?.detail ?? 'Génération impossible');
      },
    });
  }

  private fetch(): void {
    this.loading.set(true);
    this.error.set(null);
    this.billing.search(this.page, this.pageSize, this.status()).subscribe({
      next: p => {
        this.invoices.set(p.content);
        this.total.set(p.totalElements);
        this.loading.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(e.status === 403 ? 'Accès refusé au module Facturation' : (e.error?.detail ?? 'Chargement impossible'));
      },
    });
  }
}
