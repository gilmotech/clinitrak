import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { ExchangeDestinationAdmin } from '../../../core/models/exchange.model';
import { ExchangeDestinationsAdminService } from '../../../core/services/exchange-destinations-admin.service';
import { ExchangeDestinationsAdminComponent } from './exchange-destinations-admin.component';

const CTC: ExchangeDestinationAdmin = { id: 'd1', code: 'CTC', label: 'CTC', recipientRoles: ['ROLE_CTC_MANAGER'], active: true, sortOrder: 10 };
const PHARMA: ExchangeDestinationAdmin = { id: 'd2', code: 'PHARMACY', label: 'Pharmacie', recipientRoles: ['ROLE_PHARMACIST'], active: false, sortOrder: 20 };

describe('ExchangeDestinationsAdminComponent', () => {
  let api: jasmine.SpyObj<ExchangeDestinationsAdminService>;

  function create() {
    api = jasmine.createSpyObj('ExchangeDestinationsAdminService', ['list', 'create', 'update']);
    api.list.and.returnValue(of([CTC, PHARMA]));
    TestBed.configureTestingModule({ providers: [provideNoopAnimations(), { provide: ExchangeDestinationsAdminService, useValue: api }] });
    const f = TestBed.createComponent(ExchangeDestinationsAdminComponent);
    f.detectChanges();
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
  }

  it('liste les entités avec les rôles en libellés français', () => {
    const { el } = create();
    const rows = el.textContent!;
    expect(rows).toContain('Pharmacien');
    expect(rows).toContain('Responsable CTC');
    expect(rows).not.toContain('ROLE_PHARMACIST');
  });

  it('CTC ne peut pas être désactivée (bouton désactivé avec explication)', () => {
    const { el, c } = create();
    const gds = Array.from(el.querySelectorAll('gds-button')).find(b => b.textContent?.trim() === 'Désactiver') as HTMLElement;
    expect((gds.querySelector('button') as HTMLButtonElement).disabled).toBeTrue();
    expect(gds.getAttribute('title')).toContain('CTC');
    c.toggleActive(CTC);
    expect(api.update).not.toHaveBeenCalled();
  });

  it('active une entité inactive', () => {
    const { c } = create();
    api.update.and.returnValue(of({ ...PHARMA, active: true }));
    c.toggleActive(PHARMA);
    expect(api.update.calls.mostRecent().args[1].active).toBeTrue();
    expect(c.items().find(i => i.id === 'd2')?.active).toBeTrue();
  });

  it('création : valide le code, exige un libellé et un rôle, puis envoie', () => {
    const { c } = create();
    c.startCreate();
    c.patch({ code: 'bad code', label: 'X' });
    expect(c.valid()).toBeFalse();
    c.patch({ code: 'BILLING', label: ' Facturation ' });
    expect(c.valid()).toBeFalse();
    c.toggleRole('ROLE_CTC_COFI');
    expect(c.valid()).toBeTrue();
    api.create.and.returnValue(of({ id: 'd3', code: 'BILLING', label: 'Facturation', recipientRoles: ['ROLE_CTC_COFI'], active: true, sortOrder: 30 }));
    c.save();
    expect(api.create.calls.mostRecent().args[0].label).toBe('Facturation');
    expect(c.items().length).toBe(3);
    expect(c.draft()).toBeNull();
  });

  it('modification : code immuable et rôles refusés non proposés', () => {
    const { c, f, el } = create();
    c.startEdit(PHARMA);
    f.detectChanges();
    // La fenêtre (gds-modal) est rendue hors du composant.
    const form = document.body.querySelector('[data-testid="form"]')!;
    expect((form.querySelector('input') as HTMLInputElement).disabled).toBeTrue();
    expect(form.textContent).not.toContain('Super administrateur');
    expect(form.textContent).not.toContain('Utilisateur externe');
    expect(el).toBeTruthy();
  });

  it('affiche le détail ProblemDetail d\'un refus', () => {
    const { c } = create();
    c.startCreate();
    c.patch({ code: 'CTC', label: 'Doublon' });
    c.toggleRole('ROLE_CTC_PM');
    api.create.and.returnValue(throwError(() => ({ status: 409, error: { detail: 'Le code CTC existe déjà' } })));
    c.save();
    expect(c.error()).toBe('Le code CTC existe déjà');
    expect(c.draft()).not.toBeNull();
  });
});
