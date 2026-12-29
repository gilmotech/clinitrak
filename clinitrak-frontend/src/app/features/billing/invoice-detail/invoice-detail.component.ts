import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { CustomValuesPanelComponent } from '../../../shared/components/custom-values-panel/custom-values-panel.component';
import { BillingService } from '../../../core/services/billing.service';
import { billingLabel } from '../../../core/labels/billing.labels';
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
 * annuler (motif obligatoire), note de crédit, PDF. Les règles sont appliquées par le serveur ; les boutons n'en sont que le reflet.
 */
@Component({
  selector: 'app-invoice-detail',
  standalone: true,
  imports: [
    CurrencyPipe, DatePipe, FormsModule, RouterLink, CustomValuesPanelComponent,
    GdsBadge, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsModal, GtAlert, GtPageHeader,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="mx-auto flex max-w-4xl flex-col gap-4">
      <a routerLink="/billing" class="text-sm text-brand-700">← Retour à la liste</a>

      @if (error()) { <gt-alert variant="danger">{{ error() }}</gt-alert> }

      @if (invoice(); as inv) {
        <gt-page-header [heading]="title(inv)">
          @if (inv.status === 'DRAFT' && inv.docType === 'INVOICE') {
            <a [routerLink]="['/billing', inv.id, 'edit']" class="no-underline">
              <gds-button variant="secondary"><gds-icon gdsIconLeading name="pencil" [size]="18" />Modifier</gds-button>
            </a>
          }
          @if (inv.status === 'DRAFT') {
            <gds-button variant="secondary" (click)="confirmDelete()">Supprimer</gds-button>
            @if (canManage()) {
              <gds-button [loading]="busy()" (click)="confirmIssue()"><gds-icon gdsIconLeading name="send" [size]="18" />Émettre</gds-button>
            }
          }
          @if (canManage() && (inv.status === 'ISSUED' || inv.status === 'PAID')) {
            <gds-button variant="secondary" [loading]="busy()" (click)="downloadPdf(inv)">
              <gds-icon gdsIconLeading name="download" [size]="18" />PDF
            </gds-button>
          }
          @if (canManage() && inv.docType === 'INVOICE' && (inv.status === 'ISSUED' || inv.status === 'PAID')) {
            <gds-button variant="secondary" (click)="openCreditDialog()">Note de crédit</gds-button>
          }
          @if (canManage() && inv.status === 'ISSUED' && inv.docType === 'INVOICE') {
            <gds-button [loading]="busy()" (click)="pay(inv)"><gds-icon gdsIconLeading name="check" [size]="18" />Marquer payée</gds-button>
          }
          @if (canManage() && (inv.status === 'DRAFT' || (inv.status === 'ISSUED' && inv.docType === 'INVOICE'))) {
            <gds-button variant="ghost" (click)="cancelDialog.set(true)">Annuler</gds-button>
          }
        </gt-page-header>

        <div class="flex items-center gap-2">
          <gds-badge [variant]="statusSeverity(inv)" dot>{{ statusLabel(inv) }}</gds-badge>
          @if (inv.overdue) { <gds-badge variant="danger">En retard</gds-badge> }
        </div>

        <gds-card variant="outlined">
          <div class="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
            <div>
              <p class="m-0 text-ink-faint">Client</p>
              <p class="m-0 font-medium text-ink">{{ inv.customerName }}</p>
              @if (inv.customerVat) { <p class="m-0 text-ink">TVA : {{ inv.customerVat }}</p> }
              @if (inv.customerAddress) { <p class="m-0 text-ink">{{ inv.customerAddress }}</p> }
            </div>
            <div class="flex flex-col gap-1 text-ink">
              <p class="m-0"><span class="text-ink-faint">Émission :</span> {{ inv.issueDate ? (inv.issueDate | date:'dd/MM/yyyy') : '—' }}</p>
              <p class="m-0"><span class="text-ink-faint">Échéance :</span> {{ inv.dueDate ? (inv.dueDate | date:'dd/MM/yyyy') : '—' }}</p>
              @if (inv.paidAt) { <p class="m-0"><span class="text-ink-faint">Payée le :</span> {{ inv.paidAt | date:'dd/MM/yyyy' }}</p> }
              @if (inv.studyId) { <p class="m-0"><span class="text-ink-faint">Étude :</span> <span class="font-mono">{{ inv.studyId }}</span></p> }
              @if (inv.contractId) { <p class="m-0"><span class="text-ink-faint">Contrat :</span> <span class="font-mono text-xs">{{ inv.contractId }}</span></p> }
            </div>
            @if (inv.cancelReason) {
              <gt-alert class="md:col-span-2" variant="danger">Motif d'annulation : {{ inv.cancelReason }}</gt-alert>
            }
          </div>
        </gds-card>

        <gds-card variant="outlined" padding="p-0 overflow-x-auto">
          <table class="w-full text-sm text-ink">
            <thead class="bg-muted text-ink-soft">
              <tr>
                <th class="p-3 text-left">{{ t('billing.line.description') }}</th>
                <th class="p-3 text-right">{{ t('billing.line.quantityShort') }}</th>
                <th class="p-3 text-right">{{ t('billing.line.unitPriceShort') }}</th>
                <th class="p-3 text-right">{{ t('billing.line.vat') }}</th>
                <th class="p-3 text-right">{{ t('billing.line.excl') }}</th>
              </tr>
            </thead>
            <tbody>
              @for (l of inv.lines; track l.position) {
                <tr class="border-t border-border">
                  <td class="p-3">{{ l.description }}</td>
                  <td class="p-3 text-right">{{ l.quantity }}</td>
                  <td class="p-3 text-right">{{ l.unitPrice | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td>
                  <td class="p-3 text-right">{{ l.vatRate }} %</td>
                  <td class="p-3 text-right">{{ l.lineExcl | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td>
                </tr>
              }
            </tbody>
            <tfoot class="border-t border-border">
              <tr><td colspan="4" class="p-2 text-right text-ink-soft">Total HT</td>
                  <td class="p-2 text-right">{{ inv.totalExclVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td></tr>
              <tr><td colspan="4" class="p-2 text-right text-ink-soft">TVA</td>
                  <td class="p-2 text-right">{{ inv.totalVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td></tr>
              <tr><td colspan="4" class="p-2 text-right font-semibold">Total TTC</td>
                  <td class="p-2 text-right font-semibold">{{ inv.totalInclVat | currency:inv.currency:'symbol':'1.2-2':'fr-BE' }}</td></tr>
            </tfoot>
          </table>
        </gds-card>

        <app-custom-values-panel objectType="INVOICE" [objectId]="inv.id" [editable]="canManage()" />

        @if (inv.creditedInvoiceId) {
          <p class="m-0 text-sm text-ink">
            Note de crédit de la <a [routerLink]="['/billing', inv.creditedInvoiceId]" class="text-brand-700">facture d'origine</a>.
          </p>
        }

        @if (creditNotes().length > 0) {
          <gds-card variant="outlined">
            <h3 class="m-0 mb-2 text-base font-semibold text-ink">Notes de crédit</h3>
            <ul class="m-0 flex list-none flex-col gap-1 p-0 text-sm text-ink">
              @for (n of creditNotes(); track n.id) {
                <li class="flex justify-between">
                  <a [routerLink]="['/billing', n.id]" class="font-mono text-brand-700">{{ n.invoiceNumber ?? 'Brouillon' }}</a>
                  <span>− {{ n.totalInclVat | currency:n.currency:'symbol':'1.2-2':'fr-BE' }}
                    ({{ n.status === 'CANCELLED' ? 'annulée' : n.status === 'DRAFT' ? 'brouillon' : 'émise' }})</span>
                </li>
              }
            </ul>
          </gds-card>
        }

        @if (inv.notes) {
          <gds-card variant="outlined"><p class="m-0 whitespace-pre-line text-sm text-ink">{{ inv.notes }}</p></gds-card>
        }
      }
    </div>

    <gds-modal [open]="creditDialog()" heading="Note de crédit" size="md" closeLabel="Fermer" (dismiss)="creditDialog.set(false)">
      <div class="flex flex-col gap-3">
        <p class="m-0 text-xs text-ink-soft">
          Sans montant, la note crédite la totalité de la facture (possible tant qu'aucune autre note n'existe).
          Avec un montant, une seule ligne est créditée ; le cumul ne peut pas dépasser la facture.
        </p>
        <gds-input label="Motif (obligatoire)" [maxLength]="500" [ngModel]="creditReason" (ngModelChange)="creditReason = $event ?? ''" />
        <gds-input label="Libellé de la ligne (partiel)" [maxLength]="500" [ngModel]="creditDescription" (ngModelChange)="creditDescription = $event ?? ''" />
        <div class="grid grid-cols-2 gap-2">
          <gds-input-number label="Montant HT" [min]="0" [minFractionDigits]="2" [maxFractionDigits]="2" [ngModel]="creditAmount" (ngModelChange)="creditAmount = $event" />
          <gds-input-number label="TVA %" [min]="0" [max]="100" [maxFractionDigits]="2" [ngModel]="creditVat" (ngModelChange)="creditVat = $event" />
        </div>
      </div>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="creditDialog.set(false)">Retour</gds-button>
        <gds-button [disabled]="!creditReason.trim() || busy()" (click)="createCreditNote()">Créer le brouillon</gds-button>
      </div>
    </gds-modal>

    <gds-modal [open]="cancelDialog()" heading="Annuler la facture" size="sm" closeLabel="Fermer" (dismiss)="cancelDialog.set(false)">
      <gds-input label="Motif (obligatoire)" [maxLength]="500" [ngModel]="reason" (ngModelChange)="reason = $event ?? ''" />
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="cancelDialog.set(false)">Retour</gds-button>
        <gds-button [disabled]="!reason.trim() || busy()" (click)="cancel()">Confirmer l'annulation</gds-button>
      </div>
    </gds-modal>

    <gds-modal
      [open]="!!pending()" size="sm" closeLabel="Fermer" (dismiss)="pending.set(null)"
      [heading]="pending() === 'issue' ? 'Émettre la facture' : 'Supprimer le brouillon'"
    >
      <p class="m-0 text-sm text-ink">
        {{ pending() === 'issue' ? 'Un numéro sera attribué et la facture ne sera plus modifiable. Continuer ?' : 'Cette action est définitive. Continuer ?' }}
      </p>
      <div gdsFooter class="flex justify-end gap-2">
        <gds-button variant="ghost" (click)="pending.set(null)">Retour</gds-button>
        <gds-button (click)="confirmPending()">{{ pending() === 'issue' ? 'Émettre' : 'Supprimer' }}</gds-button>
      </div>
    </gds-modal>
  `,
})
export class InvoiceDetailComponent implements OnInit {
  /** Libellé par défaut d'une clé du module. */
  protected readonly t = billingLabel;

  private readonly billing = inject(BillingService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  /** Vrai pour la comptabilité ; la pharmacie et l'éthique ne gèrent que leurs brouillons (le serveur fait foi). */
  readonly canManage = hasAnyRole(...BILLING_MANAGER_ROLES as SystemRole[]);

  readonly invoice = signal<Invoice | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly cancelDialog = signal(false);
  /** Action en attente de confirmation (émission ou suppression du brouillon). */
  readonly pending = signal<'issue' | 'delete' | null>(null);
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
    return billingLabel('billing.status.' + inv.status);
  }

  statusSeverity(inv: Invoice) {
    return INVOICE_STATUS_SEVERITY[inv.status];
  }

  /** Demande confirmation : l'émission attribue le numéro et fige la facture. */
  confirmIssue(): void {
    this.pending.set('issue');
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

  /** Demande confirmation avant de supprimer le brouillon. */
  confirmDelete(): void {
    this.pending.set('delete');
  }

  /** Exécute l'action confirmée dans la boîte de confirmation. */
  confirmPending(): void {
    const inv = this.invoice();
    const action = this.pending();
    this.pending.set(null);
    if (!inv || !action) {
      return;
    }
    if (action === 'issue') {
      this.run(this.billing.issue(inv.id));
    } else {
      this.billing.delete(inv.id).subscribe({
        next: () => this.router.navigate(['/billing']),
        error: (e: HttpErrorResponse) => this.error.set(e.error?.detail ?? 'Suppression impossible'),
      });
    }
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
