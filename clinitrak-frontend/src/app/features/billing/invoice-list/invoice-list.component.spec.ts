import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { InvoiceListComponent } from './invoice-list.component';
import { BillingService } from '../../../core/services/billing.service';
import { Invoice } from '../../../core/models/billing.model';
import { registerAppLocales } from '../../../core/locale';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';

function login(role: string): void {
  setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
}

const UUID = '123e4567-e89b-12d3-a456-426614174000';

describe('InvoiceListComponent', () => {
  beforeAll(() => registerAppLocales());
  beforeEach(() => login('ROLE_CTC_COFI'));
  afterEach(() => clearAuthState());
  let billing: jasmine.SpyObj<BillingService>;
  let router: Router;

  function setup() {
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['search', 'overdueCount', 'createFromContract', 'generateDue', 'exportFormats', 'exportDocuments']);
    billing.overdueCount.and.returnValue(of({ overdue: 2 }));
    TestBed.configureTestingModule({
      imports: [InvoiceListComponent],
      providers: [provideNoopAnimations(), provideRouter([]), { provide: BillingService, useValue: billing }],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    return TestBed.createComponent(InvoiceListComponent).componentInstance;
  }

  it('charge le nombre de factures en retard', () => {
    const c = setup();
    c.ngOnInit();
    expect(c.overdue()).toBe(2);
  });

  it('retombe à 0 si le compteur échoue', () => {
    const c = setup();
    billing.overdueCount.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    c.ngOnInit();
    expect(c.overdue()).toBe(0);
  });

  it('convertit le décalage du tableau en numéro de page', () => {
    const c = setup();
    billing.search.and.returnValue(of({ content: [{ id: 'a' } as Invoice], totalElements: 41, number: 2, size: 20 }));
    c.load({ first: 40, rows: 20 });
    expect(billing.search).toHaveBeenCalledWith(2, 20, null);
    expect(c.total()).toBe(41);
    expect(c.invoices().length).toBe(1);
    expect(c.loading()).toBeFalse();
  });

  it('un changement de filtre revient à la première page', () => {
    const c = setup();
    billing.search.and.returnValue(of({ content: [], totalElements: 0, number: 0, size: 20 }));
    c.load({ first: 40, rows: 20 });
    c.onStatusChange('PAID');
    expect(billing.search).toHaveBeenCalledWith(0, 20, 'PAID');
  });

  it('message dédié sur 403 (module non souscrit)', () => {
    const c = setup();
    billing.search.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    c.load({ first: 0, rows: 20 });
    expect(c.error()).toBe('Accès refusé au module Facturation');
  });

  it('valide le contrat avant de générer', () => {
    const c = setup();
    c.generate();
    expect(billing.createFromContract).not.toHaveBeenCalled();
    c.contractForm.patchValue({ contractId: 'pas-un-uuid', customerName: 'X' });
    expect(c.contractForm.controls.contractId.invalid).toBeTrue();
  });

  it('génère l\'échéance puis ouvre le brouillon', () => {
    const c = setup();
    billing.createFromContract.and.returnValue(of({ id: 'gen' } as Invoice));
    c.contractDialog.set(true);
    c.contractForm.patchValue({ contractId: ` ${UUID} `.trim(), customerName: ' Hôpital ', installments: 4, customerVat: '' });
    c.generate();
    expect(billing.createFromContract).toHaveBeenCalledWith(
      jasmine.objectContaining({ contractId: UUID, installments: 4, customerName: 'Hôpital', customerVat: null }));
    expect(c.contractDialog()).toBeFalse();
    expect(router.navigate).toHaveBeenCalledWith(['/billing', 'gen']);
  });

  it('affiche l\'erreur de génération dans le dialogue', () => {
    const c = setup();
    billing.createFromContract.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Contrat soldé' } })));
    c.contractForm.patchValue({ contractId: UUID, customerName: 'X' });
    c.generate();
    expect(c.dialogError()).toBe('Contrat soldé');
    expect(c.generating()).toBeFalse();
  });

  it('échéances dues : indique le nombre de brouillons créés et recharge la liste', () => {
    const c = setup();
    billing.generateDue.and.returnValue(of([{ id: 'a' } as Invoice, { id: 'b' } as Invoice]));
    billing.search.and.returnValue(of({ content: [], totalElements: 0, number: 0, size: 20 }));
    c.contractForm.patchValue({ contractId: UUID });
    c.generateDue();
    expect(billing.generateDue).toHaveBeenCalledWith(UUID);
    expect(c.dueMessage()).toBe('2 brouillon(s) créé(s)');
    expect(billing.search).toHaveBeenCalled();
  });

  it('échéances dues : message neutre quand tout est déjà facturé, erreur du serveur sinon', () => {
    const c = setup();
    c.contractForm.patchValue({ contractId: UUID });
    billing.generateDue.and.returnValue(of([]));
    c.generateDue();
    expect(c.dueMessage()).toBe('Aucune échéance due à facturer');
    expect(billing.search).not.toHaveBeenCalled();
    billing.generateDue.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Pas d\'échéancier' } })));
    c.generateDue();
    expect(c.dialogError()).toBe('Pas d\'échéancier');
  });

  it('export : période par défaut = année civile, formats chargés depuis le serveur', () => {
    const c = setup();
    billing.exportFormats.and.returnValue(of(['json', 'csv']));
    c.openExport();
    const year = new Date().getFullYear();
    expect(c.exportFrom).toBe(`${year}-01-01`);
    expect(c.exportTo).toBe(`${year}-12-31`);
    expect(c.exportFormats()).toEqual(['json', 'csv']);
    expect(c.exportFormat).toBe('csv');
    expect(c.exportDialog()).toBeTrue();
  });

  it('export : lit le détail JSON d\'une erreur reçue sous forme de Blob', async () => {
    const c = setup();
    c.exportFrom = '2026-01-01';
    c.exportTo = '2027-12-31';
    const body = new Blob([JSON.stringify({ detail: 'Période trop longue (366 jours maximum)' })]);
    billing.exportDocuments.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: body })));
    c.runExport();
    await new Promise(r => setTimeout(r, 200));
    expect(billing.exportDocuments).toHaveBeenCalledWith('csv', '2026-01-01', '2027-12-31');
    expect(c.exportError()).toBe('Période trop longue (366 jours maximum)');
    expect(c.exporting()).toBeFalse();
  });

  it('pharmacie : pas de compteur de retards ni d\'actions financières', () => {
    login('ROLE_PHARMACIST');
    const c = setup();
    c.ngOnInit();
    expect(billing.overdueCount).not.toHaveBeenCalled();
    expect(c.canManage()).toBeFalse();
  });
});
