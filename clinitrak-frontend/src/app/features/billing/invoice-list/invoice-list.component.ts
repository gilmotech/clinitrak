import { LabelPipe } from '../../../core/labels/labels.service';
import { registerBillingLabels } from '../../../core/labels/billing.labels';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { BillingService } from '../../../core/services/billing.service';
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
 * Liste paginée des factures du tenant, avec filtre de statut, accès à la création et à la génération
 * d'une échéance depuis un contrat CTC.
 */
@Component({
  selector: 'app-invoice-list',
  standalone: true,
  imports: [LabelPipe, 
    CommonModule, CurrencyPipe, DatePipe, FormsModule, ReactiveFormsModule, RouterLink,
    ButtonModule, DialogModule, DropdownModule, InputNumberModule, InputTextModule, TableModule, TagModule,
  ],
  template: `
    <div class="tw-space-y-6">
      <div class="tw-flex tw-items-center tw-justify-between tw-flex-wrap tw-gap-3">
        <div>
          <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Facturation</h2>
          <p class="tw-text-sm tw-text-gray-500 tw-mt-1">
            {{ total() }} facture(s)
            @if (canManage() && overdue() > 0) {
              <span class="tw-ml-2 tw-text-red-600 tw-font-semibold">· {{ overdue() }} en retard</span>
            }
          </p>
        </div>
        <div class="tw-flex tw-gap-2">
          @if (canManage()) {
          <p-button label="Exporter" icon="pi pi-download" severity="secondary" [text]="true" (onClick)="openExport()" />
          <p-button label="Profils d'export" icon="pi pi-sliders-h" severity="secondary" [text]="true" routerLink="/billing/exports" />
          <p-button label="Paramètres" icon="pi pi-cog" severity="secondary" [text]="true" routerLink="/billing/settings" />
          <p-button label="Depuis un contrat" icon="pi pi-file-import" severity="secondary" [outlined]="true"
                    (onClick)="contractDialog.set(true)" />
          }
          <p-button label="Nouvelle facture" icon="pi pi-plus" routerLink="/billing/new" />
        </div>
      </div>

      <div class="tw-flex tw-gap-3 tw-items-center">
        <p-dropdown [options]="statusOptions" [ngModel]="status()" (ngModelChange)="onStatusChange($event)"
                    optionLabel="label" optionValue="value" styleClass="tw-w-56" />
      </div>

      @if (error()) {
        <div class="tw-p-3 tw-rounded-lg tw-bg-red-50 tw-text-red-700 tw-text-sm">{{ error() }}</div>
      }

      <p-table [value]="invoices()" [lazy]="true" [paginator]="true" [rows]="pageSize" [totalRecords]="total()"
               [loading]="loading()" (onLazyLoad)="load($event)" dataKey="id" [rowHover]="true">
        <ng-template pTemplate="header">
          <tr>
            <th>{{ 'billing.invoice.number' | t }}</th><th>{{ 'billing.invoice.customer' | t }}</th><th>{{ 'billing.invoice.study' | t }}</th><th>{{ 'billing.invoice.issueDate' | t }}</th><th>{{ 'billing.invoice.dueDate' | t }}</th>
            <th class="tw-text-right">{{ 'billing.invoice.total' | t }}</th><th>{{ 'billing.invoice.status' | t }}</th>
          </tr>
        </ng-template>
        <ng-template pTemplate="body" let-inv>
          <tr class="tw-cursor-pointer" (click)="open(inv)">
            <td class="tw-font-mono">
              {{ inv.invoiceNumber ?? '—' }}
              @if (inv.docType === 'CREDIT_NOTE') { <span class="tw-text-xs tw-text-orange-600">(crédit)</span> }
            </td>
            <td>{{ inv.customerName }}</td>
            <td class="tw-font-mono tw-text-xs">{{ inv.studyId ?? '—' }}</td>
            <td>{{ inv.issueDate ? (inv.issueDate | date:'dd/MM/yyyy') : '—' }}</td>
            <td [class.tw-text-red-600]="inv.overdue">
              {{ inv.dueDate ? (inv.dueDate | date:'dd/MM/yyyy') : '—' }}
            </td>
            <td class="tw-text-right">{{ inv.docType === 'CREDIT_NOTE' ? '− ' : '' }}{{ inv.totalInclVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td>
            <td><p-tag [value]="label(inv.status)" [severity]="severity(inv.status)" /></td>
          </tr>
        </ng-template>
        <ng-template pTemplate="emptymessage">
          <tr><td colspan="7" class="tw-text-center tw-text-gray-400 tw-py-8">Aucune facture</td></tr>
        </ng-template>
      </p-table>
    </div>

    <p-dialog header="Export comptable" [visible]="exportDialog()" (visibleChange)="exportDialog.set($event)"
              [modal]="true" [style]="{ width: '30rem' }">
      <div class="tw-space-y-3">
        <p class="tw-text-xs tw-text-gray-500">
          Documents numérotés (factures et notes de crédit) dont la date d'émission est dans la période, un an maximum.
          CSV : notes de crédit en négatif ; JSON : montants positifs avec le type de document.
        </p>
        <div class="tw-grid tw-grid-cols-3 tw-gap-2">
          <div>
            <label class="tw-text-xs tw-text-gray-500">Format</label>
            <select [(ngModel)]="exportFormat" class="tw-w-full tw-border tw-rounded tw-p-2">
              @for (f of exportFormats(); track f) { <option [value]="f">{{ f }}</option> }
            </select>
          </div>
          <div>
            <label class="tw-text-xs tw-text-gray-500">Du</label>
            <input pInputText type="date" [(ngModel)]="exportFrom" class="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-xs tw-text-gray-500">Au</label>
            <input pInputText type="date" [(ngModel)]="exportTo" class="tw-w-full" />
          </div>
        </div>
        @if (exportError()) {
          <div class="tw-p-2 tw-rounded tw-bg-red-50 tw-text-red-700 tw-text-sm">{{ exportError() }}</div>
        }
        <div class="tw-flex tw-justify-end tw-gap-2">
          <p-button label="Retour" severity="secondary" [text]="true" (onClick)="exportDialog.set(false)" />
          <p-button label="Télécharger" icon="pi pi-download" [disabled]="!exportFrom || !exportTo || exporting()"
                    [loading]="exporting()" (onClick)="runExport()" />
        </div>
      </div>
    </p-dialog>

    <p-dialog header="Générer une échéance depuis un contrat CTC" [visible]="contractDialog()"
              (visibleChange)="contractDialog.set($event)" [modal]="true" [style]="{ width: '34rem' }">
      <form [formGroup]="contractForm" (ngSubmit)="generate()" class="tw-space-y-3">
        <p class="tw-text-xs tw-text-gray-500">
          Le montant du contrat (hors TVA) est étalé sur le nombre d'échéances choisi ; chaque génération crée le
          brouillon de l'échéance suivante.
        </p>
        <div>
          <label class="tw-text-sm tw-font-medium">Identifiant du contrat *</label>
          <input pInputText formControlName="contractId" class="tw-w-full" placeholder="UUID du contrat" />
        </div>
        <div class="tw-grid tw-grid-cols-2 tw-gap-3">
          <div>
            <label class="tw-text-sm tw-font-medium">Nombre d'échéances *</label>
            <p-inputNumber formControlName="installments" [min]="1" [max]="120" styleClass="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">TVA (%) *</label>
            <p-inputNumber formControlName="vatRate" [min]="0" [max]="100" [minFractionDigits]="0"
                           [maxFractionDigits]="2" styleClass="tw-w-full" />
          </div>
        </div>
        <div>
          <label class="tw-text-sm tw-font-medium">{{ 'billing.invoice.customer' | t }} *</label>
          <input pInputText formControlName="customerName" class="tw-w-full" />
        </div>
        <div>
          <label class="tw-text-sm tw-font-medium">{{ 'billing.customer.vatNumber' | t }}</label>
          <input pInputText formControlName="customerVat" class="tw-w-full" />
        </div>
        @if (dueMessage()) {
          <div class="tw-p-2 tw-rounded tw-bg-green-50 tw-text-green-700 tw-text-sm">{{ dueMessage() }}</div>
        }
        @if (dialogError()) {
          <div class="tw-p-2 tw-rounded tw-bg-red-50 tw-text-red-700 tw-text-sm">{{ dialogError() }}</div>
        }
        <div class="tw-flex tw-justify-end tw-gap-2 tw-pt-2">
          <p-button label="Annuler" severity="secondary" [text]="true" (onClick)="contractDialog.set(false)" />
          <p-button label="Échéances dues (contrat avec échéancier)" severity="secondary" [outlined]="true"
                    [disabled]="contractForm.controls.contractId.invalid || generating()" (onClick)="generateDue()" />
          <p-button label="Générer le brouillon" type="submit" [disabled]="contractForm.invalid || generating()"
                    [loading]="generating()" />
        </div>
      </form>
    </p-dialog>
  `,
})
export class InvoiceListComponent implements OnInit {
  /** Libellés du module (enregistrés une fois ; personnalisables par établissement en v2). */
  protected readonly labels = registerBillingLabels();


  private readonly billing = inject(BillingService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  /** Vrai pour la comptabilité ; la pharmacie et l'éthique ne gèrent que leurs brouillons (le serveur fait foi). */
  readonly canManage = hasAnyRole(...BILLING_MANAGER_ROLES as SystemRole[]);

  readonly pageSize = 20;
  /** Options du filtre de statut (libellés centraux). */
  readonly statusOptions = [
    { label: this.labels.t('billing.status.all'), value: null as InvoiceStatus | null },
    ...(Object.keys(INVOICE_STATUS_LABEL) as InvoiceStatus[]).map(s => ({ label: this.labels.t('billing.status.' + s), value: s as InvoiceStatus | null })),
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
    if (!this.canManage()) {
      return;   // le compteur de retards est financier ; la pharmacie et l'éthique ne voient que leurs brouillons
    }
    this.billing.overdueCount().subscribe({ next: r => this.overdue.set(r.overdue), error: () => this.overdue.set(0) });
  }

  /** Chargement paginé déclenché par le tableau. */
  load(event: TableLazyLoadEvent): void {
    this.page = Math.floor((event.first ?? 0) / (event.rows ?? this.pageSize));
    this.fetch();
  }

  /** Changement de filtre : retour à la première page. */
  onStatusChange(value: InvoiceStatus | null): void {
    this.status.set(value);
    this.page = 0;
    this.fetch();
  }

  /** Ouvre le détail d'une facture. */
  open(inv: Invoice): void {
    this.router.navigate(['/billing', inv.id]);
  }

  label(s: InvoiceStatus): string {
    return this.labels.t('billing.status.' + s);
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
          e.error.text().then(t => {
            try {
              this.exportError.set(JSON.parse(t).detail ?? 'Export impossible');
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
        this.dueMessage.set(created.length === 0
          ? 'Aucune échéance due à facturer'
          : `${created.length} brouillon(s) créé(s)`);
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
