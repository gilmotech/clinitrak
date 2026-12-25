import { LabelPipe } from '../../../core/labels/labels.service';
import { registerBillingLabels } from '../../../core/labels/billing.labels';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { BillingService } from '../../../core/services/billing.service';
import { BillingSettings, DRAFT_NOTIFICATION_ROLE_OPTIONS } from '../../../core/models/billing.model';

/**
 * Paramètres du vendeur imprimés sur les PDF : identité, TVA, coordonnées bancaires, mentions.
 * Sans ces paramètres, le serveur refuse de produire un PDF. Écriture réservée aux administrateurs (contrôlé par le serveur).
 */
@Component({
  selector: 'app-billing-settings',
  standalone: true,
  imports: [LabelPipe, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" class="tw-space-y-4 tw-max-w-3xl">
      <div class="tw-flex tw-items-center tw-justify-between">
        <h2 class="tw-text-2xl tw-font-bold tw-text-gray-900">Paramètres de facturation</h2>
        <a routerLink="/billing" class="tw-text-sm tw-text-blue-600">← Retour à la liste</a>
      </div>
      @if (message()) {
        <div class="tw-p-3 tw-rounded-lg tw-text-sm"
             [class]="isError() ? 'tw-bg-red-50 tw-text-red-700' : 'tw-bg-green-50 tw-text-green-700'">{{ message() }}</div>
      }
      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <div>
          <label class="tw-text-sm tw-font-medium">{{ 'billing.settings.legalName' | t }} *</label>
          <input pInputText formControlName="sellerName" class="tw-w-full" />
        </div>
        <div>
          <label class="tw-text-sm tw-font-medium">{{ 'billing.settings.address' | t }} *</label>
          <input pInputText formControlName="sellerAddress" class="tw-w-full" />
        </div>
        <div class="tw-grid tw-grid-cols-1 md:tw-grid-cols-3 tw-gap-3">
          <div>
            <label class="tw-text-sm tw-font-medium">{{ 'billing.settings.vatNumber' | t }} *</label>
            <input pInputText formControlName="sellerVat" class="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">{{ 'billing.settings.iban' | t }}</label>
            <input pInputText formControlName="sellerIban" class="tw-w-full" />
          </div>
          <div>
            <label class="tw-text-sm tw-font-medium">{{ 'billing.settings.bic' | t }}</label>
            <input pInputText formControlName="sellerBic" class="tw-w-full" />
          </div>
        </div>
        <div>
          <label class="tw-text-sm tw-font-medium">{{ 'billing.settings.paymentTerms' | t }}</label>
          <input pInputText formControlName="paymentTerms" class="tw-w-full" />
        </div>
        <div>
          <label class="tw-text-sm tw-font-medium">Mention d'exonération de TVA (lignes à 0 %)</label>
          <input pInputText formControlName="vatExemptionNote" class="tw-w-full" />
        </div>
        <div>
          <label class="tw-text-sm tw-font-medium">{{ 'billing.settings.footer' | t }}</label>
          <input pInputText formControlName="footerNote" class="tw-w-full" />
        </div>
        <label class="tw-flex tw-items-center tw-gap-2 tw-text-sm">
          <input type="checkbox" formControlName="structuredCommunication" />
          Imprimer une communication structurée belge (+++xxx/xxxx/xxxxx+++)
        </label>
      </section>

      <section class="tw-bg-white tw-rounded-xl tw-border tw-border-gray-200 tw-p-5 tw-space-y-3">
        <h3 class="tw-font-semibold tw-text-gray-700">Avertissement par e-mail</h3>
        <p class="tw-text-xs tw-text-gray-500">
          Chaque nuit, les échéances de contrat arrivées à terme donnent des brouillons de facture (jamais émis automatiquement).
          Choisissez qui est prévenu par e-mail quand des brouillons ont été créés ; sans choix, personne n'est prévenu.
        </p>
        <select formControlName="draftNotificationRole" class="tw-border tw-rounded tw-p-2 tw-w-full md:tw-w-1/2">
          @for (o of notificationRoles; track o.value) { <option [value]="o.value">{{ o.label }}</option> }
        </select>
      </section>
      <div class="tw-flex tw-justify-end">
        <p-button label="Enregistrer" type="submit" icon="pi pi-save" [disabled]="form.invalid || saving()" [loading]="saving()" />
      </div>
    </form>
  `,
})
export class BillingSettingsComponent implements OnInit {
  /** Libellés du module (enregistrés une fois ; personnalisables par établissement en v2). */
  protected readonly labels = registerBillingLabels();


  private readonly fb = inject(FormBuilder);
  private readonly billing = inject(BillingService);

  readonly saving = signal(false);
  readonly message = signal<string | null>(null);
  readonly isError = signal(false);

  readonly form = this.fb.nonNullable.group({
    sellerName: ['', [Validators.required, Validators.maxLength(255)]],
    sellerAddress: ['', [Validators.required, Validators.maxLength(500)]],
    sellerVat: ['', [Validators.required, Validators.maxLength(30)]],
    sellerIban: [''],
    sellerBic: [''],
    paymentTerms: [''],
    vatExemptionNote: [''],
    footerNote: [''],
    structuredCommunication: [false],
    draftNotificationRole: [''],
  });

  readonly notificationRoles = DRAFT_NOTIFICATION_ROLE_OPTIONS;

  ngOnInit(): void {
    this.billing.getSettings().subscribe({
      next: s => {
        if (s) {
          this.form.patchValue({
            sellerName: s.sellerName, sellerAddress: s.sellerAddress, sellerVat: s.sellerVat,
            sellerIban: s.sellerIban ?? '', sellerBic: s.sellerBic ?? '', paymentTerms: s.paymentTerms ?? '',
            vatExemptionNote: s.vatExemptionNote ?? '', footerNote: s.footerNote ?? '',
            structuredCommunication: s.structuredCommunication, draftNotificationRole: s.draftNotificationRole ?? '',
          });
        }
      },
      error: (e: HttpErrorResponse) => this.show(e.error?.detail ?? 'Chargement impossible', true),
    });
  }

  /** Enregistre les paramètres (le serveur refuse si l'utilisateur n'est pas administrateur). */
  save(): void {
    if (this.form.invalid) {
      return;
    }
    const v = this.form.getRawValue();
    const nullable = (x: string) => x.trim() || null;
    const body: BillingSettings = {
      sellerName: v.sellerName.trim(), sellerAddress: v.sellerAddress.trim(), sellerVat: v.sellerVat.trim(),
      sellerIban: nullable(v.sellerIban), sellerBic: nullable(v.sellerBic), paymentTerms: nullable(v.paymentTerms),
      vatExemptionNote: nullable(v.vatExemptionNote), footerNote: nullable(v.footerNote),
      structuredCommunication: v.structuredCommunication, draftNotificationRole: nullable(v.draftNotificationRole),
    };
    this.saving.set(true);
    this.billing.saveSettings(body).subscribe({
      next: () => {
        this.saving.set(false);
        this.show('Paramètres enregistrés', false);
      },
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        this.show(e.status === 403 ? 'Réservé aux administrateurs' : (e.error?.detail ?? 'Enregistrement impossible'), true);
      },
    });
  }

  private show(text: string, error: boolean): void {
    this.message.set(text);
    this.isError.set(error);
  }
}
