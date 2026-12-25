import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { FinancialDashboardComponent } from './financial-dashboard.component';
import { CtcService } from '../../../core/services/ctc.service';
import { ContractStatus, FinancialContract } from '../../../core/models/ctc.model';
import { registerAppLocales } from '../../../core/locale';

function contract(over: Partial<FinancialContract> = {}): FinancialContract {
  return { id: 'c1', studyId: 's1', amount: 1000, status: ContractStatus.DRAFT, statusLabel: 'Brouillon', ...over } as FinancialContract;
}

describe('FinancialDashboardComponent — plan de facturation', () => {
  let ctc: jasmine.SpyObj<CtcService>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let c: any;

  beforeAll(() => registerAppLocales());
  beforeEach(() => {
    ctc = jasmine.createSpyObj('CtcService', ['getFinancialContracts', 'createFinancialContract', 'setBillingPlan']);
    ctc.getFinancialContracts.and.returnValue(of([]));
    TestBed.configureTestingModule({ imports: [FinancialDashboardComponent], providers: [{ provide: CtcService, useValue: ctc }] });
    c = TestBed.createComponent(FinancialDashboardComponent).componentInstance;
  });

  it('ouvre un plan vide pré-rempli avec le montant du contrat', () => {
    c.openPlan(contract());
    expect(c.planRows().length).toBe(1);
    expect(c.planRows()[0].amount).toBe(1000);
    expect(c.planEditable()).toBeTrue();
    expect(c.planGap()).toBe(0);
  });

  it('refuse un plan dont la somme diffère du contrat', () => {
    c.openPlan(contract());
    c.planCustomer = 'Promoteur';
    c.updateRow(0, { dueDate: '2027-01-01', amount: 400 });
    expect(c.planGap()).toBe(-600);
    expect(c.planValid()).toBeFalse();
    c.addRow();
    c.updateRow(1, { dueDate: '2027-06-01', amount: 600 });
    expect(c.planValid()).toBeTrue();
  });

  it('plan en lecture seule hors brouillon', () => {
    c.openPlan(contract({ status: ContractStatus.ACTIVE, installments: [{ dueDate: '2027-01-01', amount: 1000 }] }));
    expect(c.planEditable()).toBeFalse();
  });

  it('enregistre le plan et met à jour la liste', () => {
    c.contracts.set([contract()]);
    c.openPlan(contract());
    c.planCustomer = ' Promoteur ';
    c.updateRow(0, { dueDate: '2027-01-01' });
    const updated = contract({ billingCustomerName: 'Promoteur', installments: [{ dueDate: '2027-01-01', amount: 1000 }] });
    ctc.setBillingPlan.and.returnValue(of(updated));
    c.savePlan();
    expect(ctc.setBillingPlan.calls.mostRecent().args[1].customerName).toBe('Promoteur');
    expect(c.contracts()[0].billingCustomerName).toBe('Promoteur');
    expect(c.showPlanDialog).toBeFalse();
  });

  it('affiche le détail d\'erreur du serveur', () => {
    c.openPlan(contract());
    c.planCustomer = 'P';
    c.updateRow(0, { dueDate: '2027-01-01' });
    ctc.setBillingPlan.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Contrat non modifiable' } })));
    c.savePlan();
    expect(c.planError()).toBe('Contrat non modifiable');
    expect(c.isSubmitting()).toBeFalse();
  });
});
