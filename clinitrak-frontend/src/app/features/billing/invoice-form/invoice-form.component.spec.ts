import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { InvoiceFormComponent } from './invoice-form.component';
import { BillingService } from '../../../core/services/billing.service';
import { Invoice } from '../../../core/models/billing.model';
import { registerAppLocales } from '../../../core/locale';

function invoice(over: Partial<Invoice> = {}): Invoice {
  return {
    id: 'inv-1', invoiceNumber: null, docType: 'INVOICE', creditedInvoiceId: null, status: 'DRAFT', customerName: 'Hôpital', customerVat: null,
    customerAddress: null, studyId: null, contractId: null, currency: 'EUR', issueDate: null, dueDate: null,
    paidAt: null, overdue: false, totalExclVat: 0, totalVat: 0, totalInclVat: 0, notes: null, cancelReason: null,
    lines: [{ position: 1, description: 'Visite', quantity: 2, unitPrice: 10, vatRate: 21, lineExcl: 20, lineVat: 4.2 }],
    ...over,
  };
}

describe('InvoiceFormComponent', () => {
  beforeAll(() => registerAppLocales());
  let billing: jasmine.SpyObj<BillingService>;
  let router: Router;

  function setup(id: string | null, query: Record<string, string> = {}): ComponentFixture<InvoiceFormComponent> {
    billing = jasmine.createSpyObj<BillingService>('BillingService', ['get', 'create', 'update']);
    TestBed.configureTestingModule({
      imports: [InvoiceFormComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: BillingService, useValue: billing },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}), queryParamMap: convertToParamMap(query) } } },
      ],
    });
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    return TestBed.createComponent(InvoiceFormComponent);
  }

  it('démarre avec une ligne et un formulaire invalide', () => {
    const f = setup(null);
    f.detectChanges();
    const c = f.componentInstance;
    expect(c.lines.length).toBe(1);
    expect(c.form.invalid).toBeTrue();
  });

  it('empêche de supprimer la dernière ligne', () => {
    const c = setup(null).componentInstance;
    c.removeLine(0);
    expect(c.lines.length).toBe(1);
    c.addLine();
    c.removeLine(0);
    expect(c.lines.length).toBe(1);
  });

  it('calcule l\'aperçu avec TVA arrondie par ligne', () => {
    const f = setup(null);
    f.detectChanges();
    const c = f.componentInstance;
    c.form.patchValue({ customerName: 'X' });
    c.lines.at(0).patchValue({ description: 'A', quantity: 3, unitPrice: 3.33, vatRate: 21 });
    expect(c.preview().excl).toBeCloseTo(9.99, 2);
    expect(c.preview().vat).toBeCloseTo(2.1, 2);
  });

  it('crée un brouillon sans montant calculé puis ouvre le détail', () => {
    const f = setup(null);
    f.detectChanges();
    const c = f.componentInstance;
    billing.create.and.returnValue(of(invoice({ id: 'new' })));
    c.form.patchValue({ customerName: '  Hôpital  ', customerVat: ' ' });
    c.lines.at(0).patchValue({ description: ' Visite ', quantity: 1, unitPrice: 100, vatRate: 21 });
    c.save();
    const sent = billing.create.calls.mostRecent().args[0];
    expect(sent.customerName).toBe('Hôpital');
    expect(sent.customerVat).toBeNull();
    expect(sent.lines).toEqual([{ description: 'Visite', quantity: 1, unitPrice: 100, vatRate: 21 }]);
    expect(router.navigate).toHaveBeenCalledWith(['/billing', 'new']);
  });

  it('n\'envoie rien si le formulaire est invalide', () => {
    const c = setup(null).componentInstance;
    c.save();
    expect(billing.create).not.toHaveBeenCalled();
  });

  it('affiche le détail d\'erreur du serveur', () => {
    const f = setup(null);
    f.detectChanges();
    const c = f.componentInstance;
    billing.create.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { detail: 'Client obligatoire' } })));
    c.form.patchValue({ customerName: 'X' });
    c.lines.at(0).patchValue({ description: 'A' });
    c.save();
    expect(c.error()).toBe('Client obligatoire');
    expect(c.saving()).toBeFalse();
  });

  it('charge un brouillon en édition et le remplace par PUT', () => {
    const f = setup('inv-1');
    billing.get.and.returnValue(of(invoice({ customerName: 'Existant' })));
    billing.update.and.returnValue(of(invoice()));
    f.detectChanges();
    const c = f.componentInstance;
    expect(c.editingId()).toBe('inv-1');
    expect(c.form.getRawValue().customerName).toBe('Existant');
    expect(c.lines.length).toBe(1);
    c.save();
    expect(billing.update).toHaveBeenCalledWith('inv-1', jasmine.objectContaining({ customerName: 'Existant' }));
  });

  it('redirige une facture non brouillon vers son détail', () => {
    const f = setup('inv-1');
    billing.get.and.returnValue(of(invoice({ status: 'ISSUED' })));
    f.detectChanges();
    expect(router.navigate).toHaveBeenCalledWith(['/billing', 'inv-1']);
  });

  it('arrivée depuis la pharmacie : étude et description de la première ligne pré-remplies', () => {
    const f = setup(null, { studyId: 'S-42', description: 'Prestation pharmacie' });
    f.detectChanges();
    expect(f.componentInstance.form.controls.studyId.value).toBe('S-42');
    expect(f.componentInstance.lines.at(0).value.description).toBe('Prestation pharmacie');
  });
});
