import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ConfirmationService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { InvoiceDetailComponent } from './invoice-detail.component';
import { BillingService } from '../../../core/services/billing.service';
import { Invoice } from '../../../core/models/billing.model';
import { registerAppLocales } from '../../../core/locale';

function invoice(status: Invoice['status'] = 'DRAFT'): Invoice {
  return {
    id: 'inv-1', invoiceNumber: status === 'DRAFT' ? null : '2026-00001', status, customerName: 'Hôpital',
    customerVat: null, customerAddress: null, studyId: null, contractId: null, currency: 'EUR', issueDate: null,
    dueDate: null, paidAt: null, overdue: false, totalExclVat: 100, totalVat: 21, totalInclVat: 121, notes: null,
    cancelReason: null, lines: [],
  };
}

describe('InvoiceDetailComponent', () => {
  beforeAll(() => registerAppLocales());
  let billing: jasmine.SpyObj<BillingService>;
  let confirmation: ConfirmationService;
  let router: Router;

  function setup() {
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['get', 'issue', 'pay', 'cancel', 'delete']);
    TestBed.configureTestingModule({
      imports: [InvoiceDetailComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        ConfirmationService,
        { provide: BillingService, useValue: billing },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'inv-1' }) } } },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(InvoiceDetailComponent);
    // Le composant déclare son propre ConfirmationService s'il le fournit : on récupère celui du composant.
    confirmation = fixture.debugElement.injector.get(ConfirmationService);
    spyOn(confirmation, 'confirm').and.callFake(c => { c.accept?.(); return confirmation; });
    return fixture;
  }

  it('charge la facture au démarrage', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice()));
    f.detectChanges();
    expect(f.componentInstance.invoice()?.id).toBe('inv-1');
  });

  it('affiche « Facture introuvable » sur 404', () => {
    const f = setup();
    billing.get.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    f.detectChanges();
    expect(f.componentInstance.error()).toBe('Facture introuvable');
  });

  it('demande confirmation puis émet la facture', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice()));
    billing.issue.and.returnValue(of(invoice('ISSUED')));
    f.detectChanges();
    f.componentInstance.confirmIssue(invoice());
    expect(confirmation.confirm).toHaveBeenCalled();
    expect(billing.issue).toHaveBeenCalledWith('inv-1');
    expect(f.componentInstance.invoice()?.status).toBe('ISSUED');
    expect(f.componentInstance.busy()).toBeFalse();
  });

  it('enregistre le paiement', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('ISSUED')));
    billing.pay.and.returnValue(of(invoice('PAID')));
    f.detectChanges();
    f.componentInstance.pay(invoice('ISSUED'));
    expect(f.componentInstance.invoice()?.status).toBe('PAID');
  });

  it('refuse d\'annuler sans motif, puis annule avec le motif nettoyé', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('ISSUED')));
    billing.cancel.and.returnValue(of(invoice('CANCELLED')));
    f.detectChanges();
    const c = f.componentInstance;
    c.reason = '   ';
    c.cancel();
    expect(billing.cancel).not.toHaveBeenCalled();
    c.cancelDialog.set(true);
    c.reason = '  doublon ';
    c.cancel();
    expect(billing.cancel).toHaveBeenCalledWith('inv-1', 'doublon');
    expect(c.cancelDialog()).toBeFalse();
  });

  it('affiche l\'erreur d\'une action refusée et libère le bouton', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice()));
    billing.issue.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Déjà émise' } })));
    f.detectChanges();
    f.componentInstance.confirmIssue(invoice());
    expect(f.componentInstance.error()).toBe('Déjà émise');
    expect(f.componentInstance.busy()).toBeFalse();
  });

  it('supprime un brouillon après confirmation et retourne à la liste', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice()));
    billing.delete.and.returnValue(of(undefined));
    f.detectChanges();
    f.componentInstance.confirmDelete(invoice());
    expect(billing.delete).toHaveBeenCalledWith('inv-1');
    expect(router.navigate).toHaveBeenCalledWith(['/billing']);
  });
});
