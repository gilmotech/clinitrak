import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ExchangeRequest, ExchangeRequestType, ExchangeStatus, TargetModule } from '../../../core/models/exchange.model';
import { ExchangeRequestsService } from '../../../core/services/exchange-requests.service';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { ExchangeRequestListComponent, exchangeReference } from './exchange-request-list.component';

function req(n: number, over: Partial<ExchangeRequest> = {}): ExchangeRequest {
  return {
    id: `0000000${n}-aaaa-bbbb-cccc-dddddddddddd`, externalUserId: 'x', externalUserName: `Demandeur ${n}`, targetModule: TargetModule.CE,
    targetModuleLabel: 'CE', requestType: ExchangeRequestType.NEW_STUDY, requestTypeLabel: 'Nouvelle étude', title: `Titre ${n}`,
    submissionDate: `2026-01-0${n}T10:00:00`, status: ExchangeStatus.SUBMITTED, statusLabel: 'Soumis', documents: [], createdAt: `2026-01-0${n}T09:00:00`, ...over,
  };
}

describe('ExchangeRequestListComponent', () => {
  function create(data: ExchangeRequest[] | 'error') {
    const api = jasmine.createSpyObj<ExchangeRequestsService>('ExchangeRequestsService', ['list']);
    api.list.and.returnValue(data === 'error' ? throwError(() => ({ status: 500 })) : of(data));
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideNoopAnimations(), { provide: ExchangeRequestsService, useValue: api }] });
    const f = TestBed.createComponent(ExchangeRequestListComponent);
    f.detectChanges();
    return { f, c: f.componentInstance, el: f.nativeElement as HTMLElement };
  }

  afterEach(() => clearAuthState());

  it('référence lisible « DE- » + 8 caractères', () => {
    expect(exchangeReference('abcdef12-3456-7890-aaaa-bbbbbbbbbbbb')).toBe('DE-ABCDEF12');
  });

  it('écarte les brouillons et compte les demandes à traiter', () => {
    const { c, el } = create([req(1), req(2, { status: ExchangeStatus.UNDER_REVIEW }), req(3, { status: ExchangeStatus.DRAFT })]);
    expect(c.filtered().length).toBe(2);
    expect(el.querySelector('[data-testid="to-process-count"]')?.textContent?.trim()).toBe('1');
  });

  it('filtre par statut, type et texte', () => {
    const { c } = create([
      req(1), req(2, { status: ExchangeStatus.ACCEPTED }),
      req(3, { requestType: ExchangeRequestType.AMENDMENT, title: 'Amendement foie' }),
    ]);
    c.setStatus('ACCEPTED');
    expect(c.filtered().map(r => r.title)).toEqual(['Titre 2']);
    c.setStatus(''); c.setType('AMENDMENT');
    expect(c.filtered().length).toBe(1);
    c.setType(''); c.setText('foie');
    expect(c.filtered().map(r => r.title)).toEqual(['Amendement foie']);
  });

  it('« À traiter » filtre sur les demandes soumises', () => {
    const { c } = create([req(1), req(2, { status: ExchangeStatus.ACCEPTED })]);
    c.showToProcess();
    expect(c.filtered().length).toBe(1);
  });

  it('pagine par 10 dans le tableau', () => {
    const { el } = create(Array.from({ length: 12 }, (_, i) => req(i % 9 + 1, { id: `id-${i}` })));
    expect(el.querySelectorAll('tbody tr').length).toBe(10);
  });

  it('affiche un état vide et une erreur avec rechargement', () => {
    expect(create([]).el.textContent).toContain('Aucune demande d’échange reçue');
    TestBed.resetTestingModule();
    expect(create('error').el.textContent).toContain('Impossible de charger');
  });

  it('« Mes demandes » ne garde que celles dont l\'utilisateur est propriétaire, et la colonne affiche le propriétaire', () => {
    setAuthenticated({ id: 'me', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: ['ROLE_CTC_COORDINATOR'], displayName: '' } as never, 'tok', 'r');
    const { c, f, el } = create([req(1, { assignedTo: 'me', assignedToName: 'Moi' }), req(2, { assignedTo: 'other', assignedToName: 'Autre' }), req(3)]);
    expect(el.textContent).toContain('Autre');
    c.setMine(true);
    f.detectChanges();
    expect(c.filtered().map(r => r.title)).toEqual(['Titre 1']);
    expect(c.hasFilter()).toBeTrue();
  });

  it('colonne « Avis » : dernier verdict en français et nombre d\'avis', () => {
    const { el } = create([req(1, { latestOpinionVerdict: 'UNFAVORABLE', opinionsCount: 2 }), req(2)]);
    const cells = Array.from(el.querySelectorAll('[data-testid="opinion-cell"]')).map(c => c.textContent?.trim().replace(/\s+/g, ' '));
    expect(cells).toContain('Défavorable (2)');
    expect(cells).toContain('—');
  });

  it('colonne et filtre « Entité »', () => {
    const { c, el } = create([
      req(1, { destination: 'PHARMACY', destinationLabel: 'Pharmacie' }),
      req(2, { destination: 'CTC', destinationLabel: 'CTC' }),
      req(3, { destination: 'PHARMACY', destinationLabel: 'Pharmacie' }),
    ]);
    expect(c.entityOptions().map(o => o.label)).toEqual(['CTC', 'Pharmacie']);
    expect(Array.from(el.querySelectorAll('[data-testid="entity-cell"]')).map(x => x.textContent?.trim())).toContain('Pharmacie');
    c.setEntity('PHARMACY');
    expect(c.filtered().length).toBe(2);
    expect(c.hasFilter()).toBeTrue();
  });
});
