import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { BillingSettingsComponent } from './billing-settings.component';
import { BillingService } from '../../../core/services/billing.service';
import { BillingSettings } from '../../../core/models/billing.model';

const SETTINGS: BillingSettings = {
  sellerName: 'CHU', sellerAddress: 'Rue 1', sellerVat: 'BE0123456789', sellerIban: null, sellerBic: null,
  paymentTerms: '30 jours', vatExemptionNote: null, footerNote: null, structuredCommunication: true,
  draftNotificationRole: null,
};

describe('BillingSettingsComponent', () => {
  let billing: jasmine.SpyObj<BillingService>;

  function setup(current: BillingSettings | null) {
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['getSettings', 'saveSettings']);
    billing.getSettings.and.returnValue(of(current));
    TestBed.configureTestingModule({
      imports: [BillingSettingsComponent],
      providers: [provideNoopAnimations(), provideRouter([]), { provide: BillingService, useValue: billing }],
    });
    const c = TestBed.createComponent(BillingSettingsComponent).componentInstance;
    c.ngOnInit();
    return c;
  }

  it('reste vide et invalide tant que rien n\'est renseigné', () => {
    const c = setup(null);
    expect(c.form.invalid).toBeTrue();
  });

  it('pré-remplit le formulaire depuis les paramètres existants', () => {
    const c = setup(SETTINGS);
    expect(c.form.getRawValue().sellerName).toBe('CHU');
    expect(c.form.getRawValue().structuredCommunication).toBeTrue();
    expect(c.form.valid).toBeTrue();
  });

  it('enregistre en convertissant les champs vides en null', () => {
    const c = setup(SETTINGS);
    billing.saveSettings.and.returnValue(of(SETTINGS));
    c.form.patchValue({ sellerIban: '  ', paymentTerms: ' 30 jours ' });
    c.save();
    const sent = billing.saveSettings.calls.mostRecent().args[0];
    expect(sent.sellerIban).toBeNull();
    expect(sent.paymentTerms).toBe('30 jours');
    expect(c.message()).toBe('Paramètres enregistrés');
    expect(c.isError()).toBeFalse();
  });

  it('indique que l\'écriture est réservée aux administrateurs sur 403', () => {
    const c = setup(SETTINGS);
    billing.saveSettings.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    c.save();
    expect(c.message()).toBe('Réservé aux administrateurs');
    expect(c.isError()).toBeTrue();
    expect(c.saving()).toBeFalse();
  });

  it('e-mail des brouillons : aucun destinataire par défaut, rôle choisi envoyé, retour à « personne » = null', () => {
    const c = setup(null);
    expect(c.form.controls.draftNotificationRole.value).toBe('');
    c.form.patchValue({ sellerName: 'CHU', sellerAddress: 'Rue 1', sellerVat: 'BE0123456789', draftNotificationRole: 'ROLE_CTC_COFI' });
    billing.saveSettings.and.returnValue(of(SETTINGS));
    c.save();
    expect(billing.saveSettings.calls.mostRecent().args[0].draftNotificationRole).toBe('ROLE_CTC_COFI');
    c.form.patchValue({ draftNotificationRole: '' });
    c.save();
    expect(billing.saveSettings.calls.mostRecent().args[0].draftNotificationRole).toBeNull();
  });
});
