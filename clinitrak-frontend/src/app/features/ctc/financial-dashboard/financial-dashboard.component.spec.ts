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
    ctc = jasmine.createSpyObj('CtcService', ['getFinancialContracts', 'createFinancialContract', 'setBillingPlan', 'amendBillingPlan', 'updateFinancialContractStatus']);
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
    c.openPlan(contract({ status: ContractStatus.COMPLETED, installments: [{ dueDate: '2027-01-01', amount: 1000 }] }));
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

  const active = () => contract({
    status: ContractStatus.ACTIVE,
    installments: [{ position: 1, dueDate: '2027-01-01', amount: 600 }, { position: 2, dueDate: '2027-06-01', amount: 400 }],
  });

  it('avenant : contrat actif avec plan = modifiable, motif obligatoire, rangs conservés', () => {
    c.openPlan(active());
    c.planCustomer = 'Promoteur';
    expect(c.planAmend()).toBeTrue();
    expect(c.planEditable()).toBeTrue();
    expect(c.planRows().map((r: { position?: number }) => r.position)).toEqual([1, 2]);
    expect(c.planValid()).toBeFalse();   // motif manquant
    c.planReason = 'Avenant n°1';
    expect(c.planValid()).toBeTrue();
  });

  it('avenant : changement de montant, nouvelle échéance sans rang, appel de l\'endpoint d\'avenant', () => {
    c.contracts.set([active()]);
    c.openPlan(active());
    c.planCustomer = 'Promoteur';
    c.planReason = 'Avenant n°1';
    c.planAmount.set(1200);
    c.addRow();
    c.updateRow(2, { dueDate: '2027-12-01', amount: 200 });
    expect(c.planGap()).toBe(0);
    ctc.amendBillingPlan.and.returnValue(of(active()));
    c.savePlan();
    const sent = ctc.amendBillingPlan.calls.mostRecent().args[1];
    expect(sent.contractAmount).toBe(1200);
    expect(sent.reason).toBe('Avenant n°1');
    expect(sent.installments.map((i: { position?: number }) => i.position)).toEqual([1, 2, undefined]);
    expect(ctc.setBillingPlan).not.toHaveBeenCalled();
  });

  it('avenant : erreur « déjà facturée » du serveur affichée', () => {
    c.openPlan(active());
    c.planCustomer = 'P';
    c.planReason = 'x';
    ctc.amendBillingPlan.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: "L'échéance 1 est déjà facturée" } })));
    c.savePlan();
    expect(c.planError()).toContain('déjà facturée');
  });

  it('contrat actif sans plan : pas d\'avenant (lecture seule)', () => {
    c.openPlan(contract({ status: ContractStatus.ACTIVE }));
    expect(c.planAmend()).toBeFalse();
    expect(c.planEditable()).toBeFalse();
  });

  it('active un contrat en brouillon après confirmation et met la liste à jour', () => {
    c.contracts.set([contract()]);
    c.askActivate(contract());
    expect(c.activateTarget()).not.toBeNull();
    ctc.updateFinancialContractStatus.and.returnValue(of(contract({ status: ContractStatus.ACTIVE, statusLabel: 'Actif' })));
    c.confirmActivate();
    expect(ctc.updateFinancialContractStatus).toHaveBeenCalledWith('c1', ContractStatus.ACTIVE);
    expect(c.contracts()[0].status).toBe(ContractStatus.ACTIVE);
    expect(c.activateTarget()).toBeNull();
  });

  it("affiche le détail du ProblemDetail quand l'activation échoue", () => {
    c.askActivate(contract());
    ctc.updateFinancialContractStatus.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Contrat au statut final' } })));
    c.confirmActivate();
    expect(c.activateError()).toBe('Contrat au statut final');
    expect(c.activateTarget()).not.toBeNull();
    c.cancelActivate();
    expect(c.activateTarget()).toBeNull();
  });
});
