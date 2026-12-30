import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsSelect } from '@gilmotech/design-system';
import { GtAlert, GtPageHeader } from '@gilmotech/design-system/app';
import { BillingService } from '../../../core/services/billing.service';
import { billingLabel } from '../../../core/labels/billing.labels';
import { BillingSettings, DRAFT_NOTIFICATION_ROLE_OPTIONS } from '../../../core/models/billing.model';

/**
 * Paramètres de facturation du tenant : coordonnées du vendeur imprimées sur le PDF, mentions légales et rôle prévenu
 * par e-mail lorsque le job quotidien crée des brouillons. L'écriture est réservée aux administrateurs (le serveur fait foi).
 */
@Component({
  selector: 'app-billing-settings',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, GdsButton, GdsCard, GdsCheckbox, GdsIcon, GdsInput, GdsSelect, GtAlert, GtPageHeader],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form" (ngSubmit)="save()" class="mx-auto flex max-w-3xl flex-col gap-4">
      <gt-page-header heading="Paramètres de facturation">
        <a routerLink="/billing" class="no-underline"><gds-button variant="ghost">Retour à la liste</gds-button></a>
      </gt-page-header>
      @if (message()) { <gt-alert [variant]="isError() ? 'danger' : 'success'">{{ message() }}</gt-alert> }

      <gds-card variant="outlined">
        <div class="flex flex-col gap-3">
          <gds-input [label]="t('billing.settings.legalName')" required formControlName="sellerName" />
          <gds-input [label]="t('billing.settings.address')" required formControlName="sellerAddress" />
          <div class="grid grid-cols-1 gap-3 md:grid-cols-3">
            <gds-input [label]="t('billing.settings.vatNumber')" required formControlName="sellerVat" />
            <gds-input [label]="t('billing.settings.iban')" formControlName="sellerIban" />
            <gds-input [label]="t('billing.settings.bic')" formControlName="sellerBic" />
          </div>
          <gds-input [label]="t('billing.settings.paymentTerms')" formControlName="paymentTerms" />
          <gds-input label="Mention d’exonération de TVA (lignes à 0 %)" formControlName="vatExemptionNote" />
          <gds-input [label]="t('billing.settings.footer')" formControlName="footerNote" />
          <gds-checkbox label="Imprimer une communication structurée belge (+++xxx/xxxx/xxxxx+++)" formControlName="structuredCommunication" />
        </div>
      </gds-card>

      <gds-card variant="outlined">
        <h3 class="m-0 mb-1 text-base font-semibold text-ink">Avertissement par e-mail</h3>
        <p class="m-0 mb-3 text-xs text-ink-soft">
          Chaque nuit, les échéances de contrat arrivées à terme donnent des brouillons de facture (jamais émis automatiquement).
          Choisissez qui est prévenu par e-mail quand des brouillons ont été créés ; sans choix, personne n’est prévenu.
        </p>
        <gds-select
          class="block md:w-1/2" label="Rôle à prévenir" [options]="notificationRoles" optionLabel="label" optionValue="value"
          formControlName="draftNotificationRole"
        />
      </gds-card>

      <div class="flex justify-end">
        <gds-button type="submit" [disabled]="form.invalid || saving()" [loading]="saving()">
          <gds-icon gdsIconLeading name="check" [size]="18" />
          Enregistrer
        </gds-button>
      </div>
    </form>
  `,
})
export class BillingSettingsComponent implements OnInit {
  /** Libellé par défaut d'une clé du module. */
  protected readonly t = billingLabel;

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
