import { LabelPipe } from '../../../core/labels/labels.service';
import { registerBillingLabels } from '../../../core/labels/billing.labels';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { InputTextareaModule } from 'primeng/inputtextarea';
import { BillingService } from '../../../core/services/billing.service';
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
  imports: [LabelPipe, 
    CommonModule, CurrencyPipe, ReactiveFormsModule, RouterLink,
    ButtonModule, InputNumberModule, InputTextModule, InputTextareaModule,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" class="tw-space-y-6 tw-max-w-4xl">
      <div class="tw-flex tw-items-center tw-justify-between">
        <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">
          {{ editingId() ? 'Modifier le brouillon' : 'Nouvelle facture' }}
        </h2>
        <a routerLink="/billing" class="tw-text-sm tw-text-blue-600">← Retour à la liste</a>
      </div>

      @if (error()) {
        <div class="tw-p-3 tw-rounded-lg tw-bg-red-50 tw-text-red-700 tw-text-sm">{{ error() }}</div>
      }

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <h3 class="tw-font-semibold tw-text-gray-700">{{ 'billing.invoice.customer' | t }}</h3>
        <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-2 tw-gap-3">
          <div>
            <label class="tw-text-sm tw-font-medium">{{ 'billing.customer.name' | t }} *</label>
            <input pInputText formControlName="customerName" class="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">{{ 'billing.customer.vatNumber' | t }}</label>
            <input pInputText formControlName="customerVat" class="tw-w-full" />
          </div>
          <div class="md:tw-col-span-2">
            <label class="tw-text-sm tw-font-medium">{{ 'billing.customer.address' | t }}</label>
            <input pInputText formControlName="customerAddress" class="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">{{ 'billing.invoice.studyReference' | t }}</label>
            <input pInputText formControlName="studyId" class="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">{{ 'billing.invoice.paymentDue' | t }}</label>
            <input pInputText type="date" formControlName="dueDate" class="tw-w-full" />
          </div>
        </div>
      </section>

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <div class="tw-flex tw-items-center tw-justify-between">
          <h3 class="tw-font-semibold tw-text-gray-700">{{ 'billing.invoice.lines' | t }}</h3>
          <p-button label="Ajouter une ligne" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true"
                    (onClick)="addLine()" />
        </div>
        <div formArrayName="lines" class="tw-space-y-3">
          @for (line of lines.controls; track $index) {
            <div [formGroupName]="$index" class="tw-grid tw-grid-cols-12 tw-gap-2 tw-items-end">
              <div class="tw-col-span-12 md:tw-col-span-5">
                <label class="tw-text-xs tw-text-gray-500">{{ 'billing.line.description' | t }} *</label>
                <input pInputText formControlName="description" class="tw-w-full" />
              </div>
              <div class="tw-col-span-4 md:tw-col-span-2">
                <label class="tw-text-xs tw-text-gray-500">{{ 'billing.line.quantity' | t }} *</label>
                <p-inputNumber formControlName="quantity" [min]="0.001" [maxFractionDigits]="3" styleClass="tw-w-full" />
              </div>
              <div class="tw-col-span-4 md:tw-col-span-2">
                <label class="tw-text-xs tw-text-gray-500">{{ 'billing.line.unitPrice' | t }} *</label>
                <p-inputNumber formControlName="unitPrice" [min]="0" [minFractionDigits]="2" [maxFractionDigits]="2"
                               styleClass="tw-w-full" />
              </div>
              <div class="tw-col-span-3 md:tw-col-span-2">
                <label class="tw-text-xs tw-text-gray-500">{{ 'billing.line.vatRatePercent' | t }} *</label>
                <p-inputNumber formControlName="vatRate" [min]="0" [max]="100" [maxFractionDigits]="2"
                               styleClass="tw-w-full" />
              </div>
              <div class="tw-col-span-1">
                <p-button icon="pi pi-trash" severity="danger" [text]="true" [disabled]="lines.length === 1"
                          (onClick)="removeLine($index)" ariaLabel="Supprimer la ligne" />
              </div>
            </div>
          }
        </div>
        <div class="tw-flex tw-justify-end tw-gap-6 tw-text-sm tw-pt-3 tw-border-t tw-border-gray-100">
          <span>HT : <strong>{{ preview().excl | currency:'EUR':'symbol':'1.2-2':'fr-BE' }}</strong></span>
          <span>TVA : <strong>{{ preview().vat | currency:'EUR':'symbol':'1.2-2':'fr-BE' }}</strong></span>
          <span>TTC : <strong>{{ preview().excl + preview().vat | currency:'EUR':'symbol':'1.2-2':'fr-BE' }}</strong></span>
        </div>
        <p class="tw-text-xs tw-text-gray-400">Aperçu indicatif : les montants définitifs sont calculés par le serveur.</p>
      </section>

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5">
        <label class="tw-text-sm tw-font-medium">{{ 'billing.invoice.notes' | t }}</label>
        <textarea pInputTextarea formControlName="notes" rows="3" class="tw-w-full"></textarea>
      </section>

      <div class="tw-flex tw-justify-end tw-gap-2">
        <p-button label="Annuler" severity="secondary" [text]="true" routerLink="/billing" />
        <p-button label="Enregistrer le brouillon" type="submit" icon="pi pi-save"
                  [disabled]="form.invalid || saving()" [loading]="saving()" />
      </div>
    </form>
  `,
})
export class InvoiceFormComponent implements OnInit {
  /** Libellés du module (enregistrés une fois ; personnalisables par établissement en v2). */
  protected readonly labels = registerBillingLabels();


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
