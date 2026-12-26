import { LabelPipe } from '../../../core/labels/labels.service';
import { registerBillingLabels } from '../../../core/labels/billing.labels';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { InputNumberModule } from 'primeng/inputnumber';
import { TagModule } from 'primeng/tag';
import { ConfirmationService } from 'primeng/api';
import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import { BillingService } from '../../../core/services/billing.service';
import { hasAnyRole } from '../../../core/store/auth.store';
import { SystemRole } from '../../../core/models/user.model';
import {
  BILLING_MANAGER_ROLES,
  INVOICE_STATUS_SEVERITY,
  Invoice,
  CreditNoteRequest,
} from '../../../core/models/billing.model';

/**
 * Détail d'une facture et actions du cycle de vie : modifier/supprimer (brouillon), émettre, marquer payée,
 * annuler (motif obligatoire). Les règles sont appliquées par le serveur ; les boutons n'en sont que le reflet.
 */
@Component({
  selector: 'app-invoice-detail',
  standalone: true,
  imports: [LabelPipe, CustomValuesPanelComponent, 
    CommonModule, CurrencyPipe, DatePipe, FormsModule, RouterLink,
    ButtonModule, ConfirmDialogModule, DialogModule, InputTextModule, InputNumberModule, TagModule,
  ],
  providers: [ConfirmationService],
  template: `
    <p-confirmDialog />
    <div class="tw-space-y-6 tw-max-w-4xl">
      <a routerLink="/billing" class="tw-text-sm tw-text-blue-600">← Retour à la liste</a>

      @if (error()) {
        <div class="tw-p-3 tw-rounded-lg tw-bg-red-50 tw-text-red-700 tw-text-sm">{{ error() }}</div>
      }

      @if (invoice(); as inv) {
        <div class="tw-flex tw-items-start tw-justify-between tw-flex-wrap tw-gap-3">
          <div>
            <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">
              {{ title(inv) }}
            </h2>
            <div class="tw-mt-2 tw-flex tw-items-center tw-gap-2">
              <p-tag [value]="statusLabel(inv)" [severity]="statusSeverity(inv)" />
              @if (inv.overdue) {
                <p-tag value="En retard" severity="danger" />
              }
            </div>
          </div>
          <div class="tw-flex tw-gap-2 tw-flex-wrap">
            @if (inv.status === 'DRAFT' && inv.docType === 'INVOICE') {
              <p-button label="Modifier" icon="pi pi-pencil" severity="secondary" [outlined]="true"
                        [routerLink]="['/billing', inv.id, 'edit']" />
            }
            @if (inv.status === 'DRAFT') {
              <p-button label="Supprimer" icon="pi pi-trash" severity="danger" [outlined]="true"
                        (onClick)="confirmDelete(inv)" />
              @if (canManage()) {
                <p-button label="Émettre" icon="pi pi-send" [loading]="busy()" (onClick)="confirmIssue(inv)" />
              }
            }
            @if (canManage() && (inv.status === 'ISSUED' || inv.status === 'PAID')) {
              <p-button label="PDF" icon="pi pi-file-pdf" severity="secondary" [outlined]="true" [loading]="busy()"
                        (onClick)="downloadPdf(inv)" />
            }
            @if (canManage() && inv.docType === 'INVOICE' && (inv.status === 'ISSUED' || inv.status === 'PAID')) {
              <p-button label="Note de crédit" icon="pi pi-minus-circle" severity="secondary" [outlined]="true"
                        (onClick)="openCreditDialog()" />
            }
            @if (canManage() && inv.status === 'ISSUED' && inv.docType === 'INVOICE') {
              <p-button label="Marquer payée" icon="pi pi-check" severity="success" [loading]="busy()"
                        (onClick)="pay(inv)" />
            }
            @if (canManage() && (inv.status === 'DRAFT' || (inv.status === 'ISSUED' && inv.docType === 'INVOICE'))) {
              <p-button label="Annuler" icon="pi pi-times" severity="danger" [text]="true"
                        (onClick)="cancelDialog.set(true)" />
            }
          </div>
        </div>

        <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-4 tw-text-sm">
          <div>
            <p class="tw-text-gray-500">Client</p>
            <p class="tw-font-medium">{{ inv.customerName }}</p>
            @if (inv.customerVat) { <p>TVA : {{ inv.customerVat }}</p> }
            @if (inv.customerAddress) { <p>{{ inv.customerAddress }}</p> }
          </div>
          <div class="tw-space-y-1">
            <p><span class="tw-text-gray-500">Émission :</span> {{ inv.issueDate ? (inv.issueDate | date:'dd/MM/yyyy') : '—' }}</p>
            <p><span class="tw-text-gray-500">Échéance :</span> {{ inv.dueDate ? (inv.dueDate | date:'dd/MM/yyyy') : '—' }}</p>
            @if (inv.paidAt) { <p><span class="tw-text-gray-500">Payée le :</span> {{ inv.paidAt | date:'dd/MM/yyyy' }}</p> }
            @if (inv.studyId) { <p><span class="tw-text-gray-500">Étude :</span> <span class="tw-font-mono">{{ inv.studyId }}</span></p> }
            @if (inv.contractId) { <p><span class="tw-text-gray-500">Contrat :</span> <span class="tw-font-mono tw-text-xs">{{ inv.contractId }}</span></p> }
          </div>
          @if (inv.cancelReason) {
            <div class="md:tw-col-span-2 tw-p-3 tw-rounded tw-bg-red-50 tw-text-red-700">
              Motif d'annulation : {{ inv.cancelReason }}
            </div>
          }
        </section>

        <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-overflow-hidden">
          <table class="tw-w-full tw-text-sm">
            <thead class="tw-bg-gray-50 tw-text-gray-600">
              <tr>
                <th class="tw-text-left tw-p-3">{{ 'billing.line.description' | t }}</th>
                <th class="tw-text-right tw-p-3">{{ 'billing.line.quantityShort' | t }}</th>
                <th class="tw-text-right tw-p-3">{{ 'billing.line.unitPriceShort' | t }}</th>
                <th class="tw-text-right tw-p-3">{{ 'billing.line.vat' | t }}</th>
                <th class="tw-text-right tw-p-3">{{ 'billing.line.excl' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (l of inv.lines; track l.position) {
                <tr class="tw-border-t tw-border-gray-100">
                  <td class="tw-p-3">{{ l.description }}</td>
                  <td class="tw-p-3 tw-text-right">{{ l.quantity }}</td>
                  <td class="tw-p-3 tw-text-right">{{ l.unitPrice | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td>
                  <td class="tw-p-3 tw-text-right">{{ l.vatRate }} %</td>
                  <td class="tw-p-3 tw-text-right">{{ l.lineExcl | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td>
                </tr>
              }
            </tbody>
            <tfoot class="tw-border-t tw-border-gray-200">
              <tr><td colspan="4" class="tw-p-2 tw-text-right tw-text-gray-500">Total HT</td>
                  <td class="tw-p-2 tw-text-right">{{ inv.totalExclVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td></tr>
              <tr><td colspan="4" class="tw-p-2 tw-text-right tw-text-gray-500">TVA</td>
                  <td class="tw-p-2 tw-text-right">{{ inv.totalVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td></tr>
              <tr><td colspan="4" class="tw-p-2 tw-text-right tw-font-semibold">Total TTC</td>
                  <td class="tw-p-2 tw-text-right tw-font-semibold">{{ inv.totalInclVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td></tr>
            </tfoot>
          </table>
        </section>

        <app-custom-values-panel objectType="INVOICE" [objectId]="inv.id" [editable]="canManage()" />

        @if (inv.creditedInvoiceId) {
          <p class="tw-text-sm">
            Note de crédit de la <a [routerLink]="['/billing', inv.creditedInvoiceId]" class="tw-text-blue-600">facture d'origine</a>.
          </p>
        }

        @if (creditNotes().length > 0) {
          <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-text-sm">
            <h3 class="tw-font-semibold tw-text-gray-700 tw-mb-2">Notes de crédit</h3>
            <ul class="tw-space-y-1">
              @for (n of creditNotes(); track n.id) {
                <li class="tw-flex tw-justify-between">
                  <a [routerLink]="['/billing', n.id]" class="tw-text-blue-600 tw-font-mono">{{ n.invoiceNumber ?? 'Brouillon' }}</a>
                  <span>− {{ n.totalInclVat | currency:n.currency:'symbol':'1.2-2':'fr-BE' }}
                    ({{ n.status === 'CANCELLED' ? 'annulée' : n.status === 'DRAFT' ? 'brouillon' : 'émise' }})</span>
                </li>
              }
            </ul>
          </section>
        }

        @if (inv.notes) {
          <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-text-sm tw-whitespace-pre-line">{{ inv.notes }}</section>
        }
      }
    </div>

    <p-dialog header="Note de crédit" [visible]="creditDialog()" (visibleChange)="creditDialog.set($event)"
              [modal]="true" [style]="{ width: '34rem' }">
      <div class="tw-space-y-3">
        <p class="tw-text-xs tw-text-gray-500">
          Sans montant, la note crédite la totalité de la facture (possible tant qu'aucune autre note n'existe).
          Avec un montant, une seule ligne est créditée ; le cumul ne peut pas dépasser la facture.
        </p>
        <div>
          <label class="tw-text-sm tw-font-medium">Motif (obligatoire)</label>
          <input pInputText [(ngModel)]="creditReason" maxlength="500" class="tw-w-full" />
        </div>
        <div class="tw-grid tw-grid-cols-3 tw-gap-2">
          <div class="tw-col-span-3">
            <label class="tw-text-xs tw-text-gray-500">Libellé de la ligne (partiel)</label>
            <input pInputText [(ngModel)]="creditDescription" maxlength="500" class="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-xs tw-text-gray-500">Montant HT</label>
            <p-inputNumber [(ngModel)]="creditAmount" [min]="0" [minFractionDigits]="2" [maxFractionDigits]="2" styleClass="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-xs tw-text-gray-500">TVA %</label>
            <p-inputNumber [(ngModel)]="creditVat" [min]="0" [max]="100" [maxFractionDigits]="2" styleClass="tw-w-full" />
          </div>
        </div>
        <div class="tw-flex tw-justify-end tw-gap-2">
          <p-button label="Retour" severity="secondary" [text]="true" (onClick)="creditDialog.set(false)" />
          <p-button label="Créer le brouillon" [disabled]="!creditReason.trim() || busy()" (onClick)="createCreditNote()" />
        </div>
      </div>
    </p-dialog>

    <p-dialog header="Annuler la facture" [visible]="cancelDialog()" (visibleChange)="cancelDialog.set($event)"
              [modal]="true" [style]="{ width: '30rem' }">
      <div class="tw-space-y-3">
        <label class="tw-text-sm tw-font-medium">Motif (obligatoire)</label>
        <input pInputText [(ngModel)]="reason" maxlength="500" class="tw-w-full" />
        <div class="tw-flex tw-justify-end tw-gap-2">
          <p-button label="Retour" severity="secondary" [text]="true" (onClick)="cancelDialog.set(false)" />
          <p-button label="Confirmer l'annulation" severity="danger" [disabled]="!reason.trim() || busy()"
                    (onClick)="cancel()" />
        </div>
      </div>
    </p-dialog>
  `,
})
export class InvoiceDetailComponent implements OnInit {
  /** Libellés du module (enregistrés une fois ; personnalisables par établissement en v2). */
  protected readonly labels = registerBillingLabels();


  private readonly billing = inject(BillingService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);

  /** Vrai pour la comptabilité ; la pharmacie et l'éthique ne gèrent que leurs brouillons (le serveur fait foi). */
  readonly canManage = hasAnyRole(...BILLING_MANAGER_ROLES as SystemRole[]);

  readonly invoice = signal<Invoice | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly cancelDialog = signal(false);
  readonly creditDialog = signal(false);
  readonly creditNotes = signal<Invoice[]>([]);
  reason = '';
  creditReason = '';
  creditDescription = '';
  creditAmount: number | null = null;
  creditVat: number | null = null;

  /**
   * Charge le document de l'URL et le recharge quand l'identifiant change : après « Note de crédit », la navigation de
   * /billing/A vers /billing/B réutilise ce composant (un instantané de route afficherait toujours la facture d'origine).
   */
  ngOnInit(): void {
    this.route.paramMap.subscribe(params => this.load(params.get('id')!));
  }

  private load(id: string): void {
    this.error.set(null);
    this.creditNotes.set([]);
    this.billing.get(id).subscribe({
      next: inv => {
        this.invoice.set(inv);
        this.loadCreditNotes(inv);
      },
      error: (e: HttpErrorResponse) => this.error.set(e.status === 404 ? 'Facture introuvable' : (e.error?.detail ?? 'Chargement impossible')),
    });
  }

  /** Titre de l'écran selon le type de document et la présence d'un numéro. */
  title(inv: Invoice): string {
    const noun = inv.docType === 'CREDIT_NOTE' ? 'Note de crédit' : 'Facture';
    return inv.invoiceNumber ? `${noun} ${inv.invoiceNumber}` : `Brouillon de ${noun.toLowerCase()}`;
  }

  /** Télécharge le PDF (le serveur refuse tant que les coordonnées du vendeur ne sont pas renseignées). */
  downloadPdf(inv: Invoice): void {
    this.busy.set(true);
    this.error.set(null);
    this.billing.pdf(inv.id).subscribe({
      next: blob => {
        this.busy.set(false);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${inv.docType === 'CREDIT_NOTE' ? 'note-de-credit' : 'facture'}-${inv.invoiceNumber}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        // La réponse d'erreur d'un téléchargement est un Blob : on lit son détail JSON.
        if (e.error instanceof Blob) {
          e.error.text().then(t => {
            try {
              this.error.set(JSON.parse(t).detail ?? 'PDF indisponible');
            } catch {
              this.error.set('PDF indisponible');
            }
          });
        } else {
          this.error.set('PDF indisponible');
        }
      },
    });
  }

  /** Ouvre le dialogue de création d'une note de crédit. */
  openCreditDialog(): void {
    this.creditReason = '';
    this.creditDescription = '';
    this.creditAmount = null;
    this.creditVat = null;
    this.creditDialog.set(true);
  }

  /** Crée le brouillon de note de crédit (total, ou une ligne si un montant est saisi) puis l'ouvre. */
  createCreditNote(): void {
    const inv = this.invoice();
    if (!inv || !this.creditReason.trim()) {
      return;
    }
    const request: CreditNoteRequest = { reason: this.creditReason.trim() };
    if (this.creditAmount != null && this.creditAmount > 0) {
      request.lines = [{
        description: this.creditDescription.trim() || 'Note de crédit',
        quantity: 1,
        unitPrice: this.creditAmount,
        vatRate: this.creditVat ?? 0,
      }];
    }
    this.busy.set(true);
    this.error.set(null);
    this.billing.createCreditNote(inv.id, request).subscribe({
      next: note => {
        this.busy.set(false);
        this.creditDialog.set(false);
        this.router.navigate(['/billing', note.id]);
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.creditDialog.set(false);
        this.error.set(e.error?.detail ?? 'Création de la note de crédit impossible');
      },
    });
  }

  private loadCreditNotes(inv: Invoice): void {
    if (this.canManage() && inv.docType === 'INVOICE' && inv.status !== 'DRAFT' && inv.status !== 'CANCELLED') {
      this.billing.creditNotes(inv.id).subscribe({ next: n => this.creditNotes.set(n), error: () => this.creditNotes.set([]) });
    }
  }

  statusLabel(inv: Invoice): string {
    return this.labels.t('billing.status.' + inv.status);
  }

  statusSeverity(inv: Invoice) {
    return INVOICE_STATUS_SEVERITY[inv.status];
  }

  /** Demande confirmation : l'émission attribue le numéro et fige la facture. */
  confirmIssue(inv: Invoice): void {
    this.confirm.confirm({
      header: 'Émettre la facture',
      message: 'Un numéro sera attribué et la facture ne sera plus modifiable. Continuer ?',
      acceptLabel: 'Émettre',
      rejectLabel: 'Retour',
      accept: () => this.run(this.billing.issue(inv.id)),
    });
  }

  /** Enregistre le paiement à la date du jour. */
  pay(inv: Invoice): void {
    this.run(this.billing.pay(inv.id));
  }

  /** Annule la facture avec le motif saisi. */
  cancel(): void {
    const inv = this.invoice();
    if (inv && this.reason.trim()) {
      this.run(this.billing.cancel(inv.id, this.reason.trim()), () => this.cancelDialog.set(false));
    }
  }

  /** Demande confirmation puis supprime le brouillon. */
  confirmDelete(inv: Invoice): void {
    this.confirm.confirm({
      header: 'Supprimer le brouillon',
      message: 'Cette action est définitive. Continuer ?',
      acceptLabel: 'Supprimer',
      rejectLabel: 'Retour',
      accept: () => this.billing.delete(inv.id).subscribe({
        next: () => this.router.navigate(['/billing']),
        error: (e: HttpErrorResponse) => this.error.set(e.error?.detail ?? 'Suppression impossible'),
      }),
    });
  }

  private run(call: import('rxjs').Observable<Invoice>, done?: () => void): void {
    this.busy.set(true);
    this.error.set(null);
    call.subscribe({
      next: inv => {
        this.invoice.set(inv);
        this.busy.set(false);
        done?.();
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(e.error?.detail ?? 'Action impossible');
      },
    });
  }
}
