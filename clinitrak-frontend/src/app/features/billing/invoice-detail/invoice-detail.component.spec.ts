import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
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
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';

function login(role: string): void {
  setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
}

function invoice(status: Invoice['status'] = 'DRAFT', docType: Invoice['docType'] = 'INVOICE'): Invoice {
  return {
    id: 'inv-1', invoiceNumber: status === 'DRAFT' ? null : '2026-00001', docType, creditedInvoiceId: null, status, customerName: 'Hôpital',
    customerVat: null, customerAddress: null, studyId: null, contractId: null, currency: 'EUR', issueDate: null,
    dueDate: null, paidAt: null, overdue: false, totalExclVat: 100, totalVat: 21, totalInclVat: 121, notes: null,
    cancelReason: null, lines: [],
  };
}

describe('InvoiceDetailComponent', () => {
  beforeAll(() => registerAppLocales());
  beforeEach(() => login('ROLE_CTC_COFI'));
  afterEach(() => clearAuthState());
  let billing: jasmine.SpyObj<BillingService>;
  let confirmation: ConfirmationService;
  let router: Router;

  function setup() {
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['get', 'issue', 'pay', 'cancel', 'delete', 'creditNotes', 'createCreditNote', 'pdf']);
    billing.creditNotes.and.returnValue(of([]));
    TestBed.configureTestingModule({
      imports: [InvoiceDetailComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        ConfirmationService,
        { provide: BillingService, useValue: billing },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'inv-1' }) }, paramMap: of(convertToParamMap({ id: 'inv-1' })) } },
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

  it('charge les notes de crédit d\'une facture émise, pas celles d\'un brouillon', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('ISSUED')));
    billing.creditNotes.and.returnValue(of([{ ...invoice('ISSUED', 'CREDIT_NOTE'), id: 'nc-1' }]));
    f.detectChanges();
    expect(billing.creditNotes).toHaveBeenCalledWith('inv-1');
    expect(f.componentInstance.creditNotes().length).toBe(1);
  });

  it('ne cherche pas de notes de crédit pour un brouillon', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('DRAFT')));
    f.detectChanges();
    expect(billing.creditNotes).not.toHaveBeenCalled();
  });

  it('note de crédit totale : seul le motif est envoyé', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('ISSUED')));
    billing.createCreditNote.and.returnValue(of({ ...invoice('DRAFT', 'CREDIT_NOTE'), id: 'nc-1' }));
    f.detectChanges();
    const c = f.componentInstance;
    c.openCreditDialog();
    c.creditReason = '  Erreur ';
    c.createCreditNote();
    expect(billing.createCreditNote).toHaveBeenCalledWith('inv-1', { reason: 'Erreur' });
    expect(router.navigate).toHaveBeenCalledWith(['/billing', 'nc-1']);
    expect(c.creditDialog()).toBeFalse();
  });

  it('note de crédit partielle : une ligne avec le montant et la TVA saisis', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('PAID')));
    billing.createCreditNote.and.returnValue(of({ ...invoice('DRAFT', 'CREDIT_NOTE'), id: 'nc-2' }));
    f.detectChanges();
    const c = f.componentInstance;
    c.creditReason = 'Remise';
    c.creditAmount = 25.5;
    c.creditVat = 21;
    c.createCreditNote();
    expect(billing.createCreditNote).toHaveBeenCalledWith('inv-1', {
      reason: 'Remise',
      lines: [{ description: 'Note de crédit', quantity: 1, unitPrice: 25.5, vatRate: 21 }],
    });
  });

  it('refuse de créer une note sans motif et affiche l\'erreur du serveur', () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('ISSUED')));
    billing.createCreditNote.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Cumul dépassé' } })));
    f.detectChanges();
    const c = f.componentInstance;
    c.creditReason = ' ';
    c.createCreditNote();
    expect(billing.createCreditNote).not.toHaveBeenCalled();
    c.creditReason = 'x';
    c.createCreditNote();
    expect(c.error()).toBe('Cumul dépassé');
    expect(c.busy()).toBeFalse();
  });

  it('titre selon le type de document', () => {
    const c = setup().componentInstance;
    expect(c.title(invoice('ISSUED', 'CREDIT_NOTE'))).toBe('Note de crédit 2026-00001');
    expect(c.title(invoice('DRAFT', 'CREDIT_NOTE'))).toBe('Brouillon de note de crédit');
    expect(c.title(invoice('DRAFT'))).toBe('Brouillon de facture');
  });

  it('affiche le détail JSON d\'une erreur de PDF reçue sous forme de Blob', async () => {
    const f = setup();
    billing.get.and.returnValue(of(invoice('ISSUED')));
    const body = new Blob([JSON.stringify({ detail: 'Renseignez d\'abord les coordonnées du vendeur' })]);
    billing.pdf.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: body })));
    f.detectChanges();
    f.componentInstance.downloadPdf(invoice('ISSUED'));
    await new Promise(r => setTimeout(r, 200));
    expect(f.componentInstance.error()).toBe('Renseignez d\'abord les coordonnées du vendeur');
    expect(f.componentInstance.busy()).toBeFalse();
  });

  it('éthique : ne charge pas les notes de crédit (réservées à la comptabilité)', () => {
    login('ROLE_CE_SECRETARY');
    const f = setup();
    billing.get.and.returnValue(of(invoice('ISSUED')));
    f.detectChanges();
    expect(f.componentInstance.canManage()).toBeFalse();
    expect(billing.creditNotes).not.toHaveBeenCalled();
  });
});
