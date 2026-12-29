import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { CtcService } from '../../../core/services/ctc.service';
import { ContractStatus, Currency, FinancialContract } from '../../../core/models/ctc.model';
import { SystemRole } from '../../../core/models/user.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { FinancialDashboardComponent } from './financial-dashboard.component';

function contract(over: Partial<FinancialContract> = {}): FinancialContract {
  return {
    id: 'c1', studyId: '12345678-aaaa', contractType: 'INDUSTRY' as never, contractTypeLabel: 'Industriel',
    contractDate: '2026-01-01', amount: 1000, currency: Currency.EUR, currencyLabel: 'EUR',
    status: ContractStatus.DRAFT, statusLabel: 'Brouillon', createdAt: '2026-01-01T00:00:00', ...over,
  };
}

describe('FinancialDashboardComponent — bouton Activer', () => {
  function mount(role: SystemRole, list: FinancialContract[], patch?: jasmine.Spy) {
    setAuthenticated(
      { id: 'u', email: 'u@x', firstName: 'U', lastName: 'X', tenantId: 't', roles: [role], displayName: 'U X' },
      'a', 'r',
    );
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const svc = TestBed.inject(CtcService);
    spyOn(svc, 'getFinancialContracts').and.returnValue(of(list));
    const spy = patch ?? jasmine.createSpy('patch').and.returnValue(of(contract({ status: ContractStatus.ACTIVE, statusLabel: 'Actif' })));
    (svc as unknown as { updateFinancialContractStatus: unknown }).updateFinancialContractStatus = spy;
    const f = TestBed.createComponent(FinancialDashboardComponent);
    f.detectChanges();
    return { f, el: f.nativeElement as HTMLElement, spy };
  }
  const activerButtons = (root: ParentNode) =>
    Array.from(root.querySelectorAll('button')).filter(b => b.textContent?.trim() === 'Activer');

  afterEach(() => clearAuthState());

  for (const role of [SystemRole.CTC_MANAGER, SystemRole.CTC_COFI, SystemRole.CTC_COORDINATOR]) {
    it(`affiche « Activer » sur un brouillon pour ${role}`, () => {
      const { el } = mount(role, [contract(), contract({ id: 'c2', status: ContractStatus.ACTIVE })]);
      expect(activerButtons(el).length).toBe(1);
    });
  }

  it('masque « Activer » pour un rôle sans droit', () => {
    const { el } = mount(SystemRole.CTC_CRA, [contract()]);
    expect(activerButtons(el).length).toBe(0);
  });

  it('confirme puis envoie le statut ACTIVE', () => {
    const { f, el, spy } = mount(SystemRole.CTC_MANAGER, [contract()]);
    activerButtons(el)[0].click();
    f.detectChanges();
    const confirm = Array.from(document.body.querySelectorAll('button')).find(b => b.textContent?.includes("Confirmer l'activation")) as HTMLButtonElement;
    expect(confirm).toBeTruthy();
    confirm.click();
    f.detectChanges();
    expect(spy).toHaveBeenCalledWith('c1', ContractStatus.ACTIVE);
  });

  it('affiche le détail du ProblemDetail en cas d\'erreur', () => {
    const fail = jasmine.createSpy('patch').and.returnValue(throwError(() => ({ status: 409, error: { detail: 'Statut final : modification refusée' } })));
    const { f, el } = mount(SystemRole.CTC_MANAGER, [contract()], fail);
    activerButtons(el)[0].click();
    f.detectChanges();
    (Array.from(document.body.querySelectorAll('button')).find(b => b.textContent?.includes("Confirmer l'activation")) as HTMLButtonElement).click();
    f.detectChanges();
    expect(document.body.textContent).toContain('Statut final : modification refusée');
  });
});
