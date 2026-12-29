import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsTextarea } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { BillingService } from '../../../core/services/billing.service';
import { billingLabel } from '../../../core/labels/billing.labels';
import { Invoice, InvoiceRequest } from '../../../core/models/billing.model';

/**
 * Création ou modification d'un brouillon de facture.
 *
 * <p>Les totaux affichés sont un aperçu ; le serveur recalcule et fait foi (TVA arrondie par ligne).
 * Seul un brouillon est modifiable : une facture émise est redirigée vers son détail.
 */
@Component({
  selector: 'app-invoice-form',
  standalone: true,
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, GdsButton, GdsCard, GdsIcon, GdsInput, GdsInputNumber, GdsTextarea, GtAlert, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" class="mx-auto flex max-w-4xl flex-col gap-4">
      <gt-page-header [heading]="editingId() ? 'Modifier le brouillon' : 'Nouvelle facture'">
        <a routerLink="/billing" class="no-underline"><gds-button variant="ghost">Retour à la liste</gds-button></a>
      </gt-page-header>

      @if (error()) { <gt-alert variant="danger">{{ error() }}</gt-alert> }

      <gds-card variant="outlined">
        <h3 class="m-0 mb-3 text-base font-semibold text-ink">{{ t('billing.invoice.customer') }}</h3>
        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          <gds-input [label]="t('billing.customer.name')" required formControlName="customerName" />
          <gds-input [label]="t('billing.customer.vatNumber')" formControlName="customerVat" />
          <gds-input class="md:col-span-2" [label]="t('billing.customer.address')" formControlName="customerAddress" />
          <gds-input [label]="t('billing.invoice.studyReference')" formControlName="studyId" />
          <gds-input [label]="t('billing.invoice.paymentDue')" type="date" formControlName="dueDate" />
        </div>
      </gds-card>

      <gds-card variant="outlined">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="m-0 text-base font-semibold text-ink">{{ t('billing.invoice.lines') }}</h3>
          <gds-button variant="secondary" size="sm" (click)="addLine()">
            <gds-icon gdsIconLeading name="plus" [size]="16" />
            Ajouter une ligne
          </gds-button>
        </div>
        <div formArrayName="lines" class="flex flex-col gap-3">
          @for (line of lines.controls; track $index) {
            <div [formGroupName]="$index" class="grid grid-cols-12 items-end gap-2">
              <gds-input class="col-span-12 md:col-span-5" [label]="t('billing.line.description')" required formControlName="description" />
              <gds-input-number class="col-span-4 md:col-span-2" [label]="t('billing.line.quantity')" required formControlName="quantity" [min]="0.001" [maxFractionDigits]="3" />
              <gds-input-number class="col-span-4 md:col-span-2" [label]="t('billing.line.unitPrice')" required formControlName="unitPrice" [min]="0" [minFractionDigits]="2" [maxFractionDigits]="2" />
              <gds-input-number class="col-span-3 md:col-span-2" [label]="t('billing.line.vatRatePercent')" required formControlName="vatRate" [min]="0" [max]="100" [maxFractionDigits]="2" />
              <div class="col-span-1 pb-1">
                <gds-button variant="ghost" size="sm" iconOnly ariaLabel="Supprimer la ligne" [disabled]="lines.length === 1" (click)="removeLine($index)">
                  <gds-icon name="x" [size]="16" />
                </gds-button>
              </div>
            </div>
          }
        </div>
        <div class="mt-3 flex justify-end gap-6 border-t border-border pt-3 text-sm text-ink">
          <span>HT : <strong>{{ preview().excl | currency:'EUR':'symbol':'1.2-2':'fr-BE' }}</strong></span>
          <span>TVA : <strong>{{ preview().vat | currency:'EUR':'symbol':'1.2-2':'fr-BE' }}</strong></span>
          <span>TTC : <strong>{{ preview().excl + preview().vat | currency:'EUR':'symbol':'1.2-2':'fr-BE' }}</strong></span>
        </div>
        <p class="m-0 mt-1 text-xs text-ink-faint">Aperçu indicatif : les montants définitifs sont calculés par le serveur.</p>
      </gds-card>

      <gds-card variant="outlined">
        <gds-textarea [label]="t('billing.invoice.notes')" [rows]="3" formControlName="notes" />
      </gds-card>

      <div class="flex justify-end gap-2">
        <a routerLink="/billing" class="no-underline"><gds-button variant="ghost">Annuler</gds-button></a>
        <gds-button type="submit" [disabled]="form.invalid || saving()" [loading]="saving()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Enregistrer le brouillon
        </gds-button>
      </div>
    </form>
  `,
})
export class InvoiceFormComponent implements OnInit {
  /** Libellé par défaut d'une clé du module. */
  protected readonly t = billingLabel;

  private readonly fb = inject(FormBuilder);
  private readonly billing = inject(BillingService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly editingId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private readonly tick = signal(0);

  /** Taux de TVA proposé pour une nouvelle ligne : à confirmer par l'utilisateur, aucune valeur n'est imposée. */
  private static readonly SUGGESTED_VAT = 21;

  readonly form = this.fb.nonNullable.group({
    customerName: ['', [Validators.required, Validators.maxLength(255)]],
    customerVat: [''],
    customerAddress: [''],
    studyId: [''],
    contractId: [''],
    dueDate: [''],
    notes: [''],
    lines: this.fb.array([this.newLine()]),
  });

  get lines(): FormArray {
    return this.form.controls.lines;
  }

  /** Aperçu des totaux (indicatif). */
  readonly preview = computed(() => {
    this.tick();
    let excl = 0;
    let vat = 0;
    for (const c of this.lines.controls) {
      const v = c.getRawValue();
      const e = Math.round((v.quantity ?? 0) * (v.unitPrice ?? 0) * 100) / 100;
      excl += e;
      vat += Math.round(e * (v.vatRate ?? 0)) / 100;
    }
    return { excl, vat };
  });

  ngOnInit(): void {
    this.form.valueChanges.subscribe(() => this.tick.update(n => n + 1));
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      // Arrivée depuis la pharmacie ou l'éthique (bouton « Facturer ») : étude et libellé de la première ligne pré-remplis
      const q = this.route.snapshot.queryParamMap;
      const studyId = q.get('studyId');
      const description = q.get('description');
      if (studyId) {
        this.form.controls.studyId.setValue(studyId);
      }
      if (description) {
        this.lines.at(0).patchValue({ description });
      }
    }
    if (id) {
      this.editingId.set(id);
      this.billing.get(id).subscribe({
        next: inv => this.fill(inv),
        error: (e: HttpErrorResponse) => this.error.set(e.error?.detail ?? 'Facture introuvable'),
      });
    }
  }

  addLine(): void {
    this.lines.push(this.newLine());
  }

  removeLine(index: number): void {
    if (this.lines.length > 1) {
      this.lines.removeAt(index);
    }
  }

  /** Enregistre le brouillon (création ou remplacement) puis ouvre son détail. */
  save(): void {
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    const request: InvoiceRequest = {
      customerName: v.customerName.trim(),
      customerVat: v.customerVat.trim() || null,
      customerAddress: v.customerAddress.trim() || null,
      studyId: v.studyId.trim() || null,
      contractId: v.contractId.trim() || null,
      dueDate: v.dueDate || null,
      notes: v.notes.trim() || null,
      lines: v.lines.map((l: any) => ({
        description: String(l.description).trim(),
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        vatRate: l.vatRate,
      })),
    };
    this.saving.set(true);
    this.error.set(null);
    const id = this.editingId();
    (id ? this.billing.update(id, request) : this.billing.create(request)).subscribe({
      next: inv => {
        this.saving.set(false);
        this.router.navigate(['/billing', inv.id]);
      },
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(e.error?.detail ?? 'Enregistrement impossible');
      },
    });
  }

  private fill(inv: Invoice): void {
    if (inv.status !== 'DRAFT') {
      this.router.navigate(['/billing', inv.id]);
      return;
    }
    this.lines.clear();
    inv.lines.forEach(l => this.lines.push(this.fb.nonNullable.group({
      description: [l.description, [Validators.required, Validators.maxLength(500)]],
      quantity: [l.quantity, [Validators.required, Validators.min(0.001)]],
      unitPrice: [l.unitPrice, [Validators.required, Validators.min(0)]],
      vatRate: [l.vatRate, [Validators.required, Validators.min(0), Validators.max(100)]],
    })));
    this.form.patchValue({
      customerName: inv.customerName,
      customerVat: inv.customerVat ?? '',
      customerAddress: inv.customerAddress ?? '',
      studyId: inv.studyId ?? '',
      contractId: inv.contractId ?? '',
      dueDate: inv.dueDate ?? '',
      notes: inv.notes ?? '',
    });
  }

  private newLine() {
    return this.fb.nonNullable.group({
      description: ['', [Validators.required, Validators.maxLength(500)]],
      quantity: [1, [Validators.required, Validators.min(0.001)]],
      unitPrice: [0, [Validators.required, Validators.min(0)]],
      vatRate: [InvoiceFormComponent.SUGGESTED_VAT, [Validators.required, Validators.min(0), Validators.max(100)]],
    });
  }
}
