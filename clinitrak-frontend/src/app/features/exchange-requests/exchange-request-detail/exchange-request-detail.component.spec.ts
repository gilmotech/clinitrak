import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ExchangeMessage, ExchangeRequest, ExchangeRequestType, ExchangeStatus, SenderType, TargetModule } from '../../../core/models/exchange.model';
import { ExchangeRequestsService } from '../../../core/services/exchange-requests.service';
import { StudyService } from '../../../core/services/study.service';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { ExchangeRequestDetailComponent } from './exchange-request-detail.component';

function request(over: Partial<ExchangeRequest> = {}): ExchangeRequest {
  return {
    id: 'r1', externalUserId: 'x', externalUserName: 'Jean Sponsor', targetModule: TargetModule.CE, targetModuleLabel: 'CE',
    requestType: ExchangeRequestType.NEW_STUDY, requestTypeLabel: 'Nouvelle étude', title: 'Étude X', status: ExchangeStatus.SUBMITTED,
    statusLabel: 'Soumis', documents: [], createdAt: '2026-01-01T00:00:00',
    canProcess: true, canOpine: false, canAssign: true, ...over,
  };
}

function login(role: string): void {
  setAuthenticated({ id: 'u1', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' } as never, 'tok', 'r');
}

describe('ExchangeRequestDetailComponent', () => {
  beforeEach(() => login('ROLE_CTC_MANAGER'));
  afterEach(() => clearAuthState());

  function create(r: ExchangeRequest, messages: ExchangeMessage[] = []) {
    const api = jasmine.createSpyObj<ExchangeRequestsService>('ExchangeRequestsService', ['get', 'messages', 'updateStatus', 'sendMessage', 'linkStudy', 'assign', 'assignableUsers', 'opinions', 'postOpinion']);
    api.get.and.returnValue(of(r));
    api.opinions.and.returnValue(of([{ id: 'o1', authorName: 'Dr Éthique', verdict: 'COMPLEMENT_REQUIRED', comment: 'Pièces manquantes', createdAt: '2026-02-01T10:00:00' }]));
    api.postOpinion.and.callFake((_id, verdict, comment) => of({ id: 'o2', authorName: 'Moi', verdict, comment, createdAt: '2026-02-02T10:00:00' }));
    api.assignableUsers.and.returnValue(of([
      { id: 'u1', displayName: 'Marie Coordinatrice', role: 'ROLE_CTC_COORDINATOR' },
      { id: 'u2', displayName: 'Root', role: 'ROLE_SUPER_ADMIN' },
      { id: 'u3', displayName: 'Paul Secrétaire', role: 'ROLE_CE_SECRETARY' },
    ]));
    api.messages.and.returnValue(of(messages));
    api.sendMessage.and.callFake((_id, content) => of({ id: 'm', requestId: 'r1', senderId: 's', senderType: SenderType.INTERNAL, senderTypeLabel: '', content, sentAt: '2026-01-02T00:00:00' }));
    api.updateStatus.and.callFake((_id, status) => of({ ...r, status }));
    const studies = jasmine.createSpyObj<StudyService>('StudyService', ['searchStudies']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations(), { provide: ExchangeRequestsService, useValue: api }, { provide: StudyService, useValue: studies }],
    });
    const f = TestBed.createComponent(ExchangeRequestDetailComponent);
    f.componentRef.setInput('id', 'r1');
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    // Les fenêtres (gds-modal) sont rendues hors du composant : on cherche dans tout le document.
    const body = document.body;
    const labels = () => Array.from(el.querySelectorAll('[aria-label="Traitement de la demande"] button')).map(b => b.textContent?.trim());
    const button = (text: string) => Array.from(body.querySelectorAll('button')).find(b => b.textContent?.trim() === text) as HTMLButtonElement | undefined;
    const click = (text: string) => {
      button(text)!.click();
      f.detectChanges();
    };
    return { f, c: f.componentInstance, api, el, body, labels, click, button };
  }

  it('SUBMITTED : prendre en charge, demander des informations, rejeter (pas d\'acceptation directe)', () => {
    expect(create(request()).labels()).toEqual(['Prendre en charge', 'Demander des informations', 'Rejeter']);
  });

  it('UNDER_REVIEW : accepter, demander des informations, rejeter', () => {
    expect(create(request({ status: ExchangeStatus.UNDER_REVIEW })).labels()).toEqual(['Accepter', 'Demander des informations', 'Rejeter']);
  });

  it('MORE_INFO : reprendre en charge ou rejeter', () => {
    expect(create(request({ status: ExchangeStatus.MORE_INFO })).labels()).toEqual(['Prendre en charge', 'Rejeter']);
  });

  it('statuts finaux : aucune action, messagerie fermée', () => {
    const { labels, el } = create(request({ status: ExchangeStatus.REJECTED }));
    expect(labels()).toEqual([]);
    expect(el.textContent).toContain('La messagerie est fermée');
  });

  it('prendre en charge demande une confirmation puis change le statut', () => {
    const { click, api, body, c } = create(request());
    click('Prendre en charge');
    expect(body.querySelector('[data-testid="confirm"]')).not.toBeNull();
    expect(api.updateStatus).not.toHaveBeenCalled();
    click('Confirmer');
    expect(api.updateStatus).toHaveBeenCalledWith('r1', ExchangeStatus.UNDER_REVIEW);
    expect(c.request()?.status).toBe(ExchangeStatus.UNDER_REVIEW);
  });

  it('le message de « Demander des informations » est obligatoire et envoyé avant le statut', () => {
    const { click, api, f, button, body } = create(request());
    click('Demander des informations');
    expect(button('Confirmer')!.disabled).toBeTrue();
    const area = body.querySelector('[data-testid="confirm"] textarea') as HTMLTextAreaElement;
    area.value = 'Merci de fournir le protocole';
    area.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(button('Confirmer')!.disabled).toBeFalse();
    button('Confirmer')!.click();
    expect(api.sendMessage).toHaveBeenCalledWith('r1', 'Merci de fournir le protocole');
    expect(api.updateStatus).toHaveBeenCalledWith('r1', ExchangeStatus.MORE_INFO);
  });

  it('le motif du rejet est obligatoire et préfixé', () => {
    const { click, api, c, f } = create(request());
    click('Rejeter');
    expect(c.textMissing()).toBeTrue();
    c.confirm();
    expect(api.updateStatus).not.toHaveBeenCalled();
    c.confirmText.set('Hors périmètre');
    f.detectChanges();
    c.confirm();
    expect(api.sendMessage).toHaveBeenCalledWith('r1', 'Motif du rejet : Hors périmètre');
    expect(api.updateStatus).toHaveBeenCalledWith('r1', ExchangeStatus.REJECTED);
  });

  it('une transition refusée par le serveur affiche l\'erreur', () => {
    const { click, api, el } = create(request());
    api.updateStatus.and.returnValue(throwError(() => ({ status: 409, error: { detail: 'Transition interdite' } })));
    click('Prendre en charge');
    click('Confirmer');
    expect(el.textContent).toContain('Transition interdite');
  });

  it('envoie un message au demandeur', () => {
    const { c, api } = create(request());
    c.draft.set('Bonjour');
    c.send();
    expect(api.sendMessage).toHaveBeenCalledWith('r1', 'Bonjour');
    expect(c.messages().length).toBe(1);
    expect(c.draft()).toBe('');
  });

  it('signale la réponse du demandeur sur MORE_INFO', () => {
    const msg = { id: 'm', requestId: 'r1', senderId: 'x', senderType: SenderType.EXTERNAL, senderTypeLabel: '', content: 'Voici', sentAt: '2026-01-03T00:00:00' };
    expect(create(request({ status: ExchangeStatus.MORE_INFO }), [msg]).el.querySelector('[data-testid="replied"]')).not.toBeNull();
  });

  it('ACCEPTED NEW_STUDY sans étude : « Créer l\'étude » et « Lier à une étude existante »', () => {
    const { el } = create(request({ status: ExchangeStatus.ACCEPTED }));
    const texts = Array.from(el.querySelectorAll('a, button')).map(e => e.textContent?.trim());
    expect(texts).toContain('Créer l\'étude');
    expect(texts).toContain('Lier à une étude existante');
    const link = Array.from(el.querySelectorAll('a')).find(a => a.textContent?.trim() === 'Créer l\'étude')!;
    expect(link.getAttribute('href')).toContain('/studies/new?fromRequest=r1');
  });

  it('un amendement accepté n\'offre pas « Créer l\'étude »', () => {
    const { el } = create(request({ status: ExchangeStatus.ACCEPTED, requestType: ExchangeRequestType.AMENDMENT }));
    expect(Array.from(el.querySelectorAll('a')).some(a => a.textContent?.trim() === 'Créer l\'étude')).toBeFalse();
  });

  it('ACCEPTED avec étude liée : lien vers la fiche et rappel de la soumission', () => {
    const { el } = create(request({ status: ExchangeStatus.ACCEPTED, internalStudyId: 's9' }));
    expect(el.querySelector('a[href="/studies/s9"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="next-step"]')?.textContent).toContain('soumettre l\'étude');
  });

  it('lie une étude existante', () => {
    const { c, api } = create(request({ status: ExchangeStatus.ACCEPTED }));
    api.linkStudy.and.returnValue(of(request({ status: ExchangeStatus.ACCEPTED, internalStudyId: 's1' })));
    c.linkExisting({ id: 's1' } as never);
    expect(api.linkStudy).toHaveBeenCalledWith('r1', 's1');
    expect(c.request()?.internalStudyId).toBe('s1');
  });

  it('affiche le propriétaire et « Non attribuée » sans propriétaire', () => {
    expect(create(request({ assignedToName: 'Marie Coordinatrice' })).el.querySelector('[data-testid="owner"]')?.textContent).toContain('Marie Coordinatrice');
    TestBed.resetTestingModule();
    expect(create(request()).el.querySelector('[data-testid="owner"]')?.textContent).toContain('Non attribuée');
  });

  it('attribue la demande à l\'identifiant saisi', () => {
    const { c, api } = create(request());
    api.assign.and.returnValue(of(request({ assignedTo: 'u9', assignedToName: 'Paul' })));
    c.assigneeId.set(' u9 ');
    c.assign();
    expect(api.assign).toHaveBeenCalledWith('r1', 'u9');
    expect(c.request()?.assignedToName).toBe('Paul');
  });

  it('affiche le détail d\'un refus 400 d\'attribution', () => {
    const { c, api } = create(request());
    api.assign.and.returnValue(throwError(() => ({ status: 400, error: { detail: 'Utilisateur inactif' } })));
    c.assigneeId.set('u9');
    c.assign();
    expect(c.actionError()).toContain('Utilisateur inactif');
  });

  it('un rôle de file (pharmacien) traite la demande mais ne peut ni attribuer ni créer d\'étude', () => {
    login('ROLE_PHARMACIST');
    const { labels, el, c } = create(request({ canProcess: true, canAssign: false }));
    expect(labels()).toContain('Prendre en charge');
    expect(el.textContent).not.toContain('Attribuer à…');
    expect(el.textContent).not.toContain('Transmettre au CE');
    expect(c.canCreateStudy()).toBeFalse();
    expect(el.querySelector('textarea')).not.toBeNull();
  });

  it('affiche l\'entité de la demande', () => {
    expect(create(request({ destination: 'PHARMACY', destinationLabel: 'Pharmacie' })).el.querySelector('[data-testid="destination"]')?.textContent).toBe('Pharmacie');
  });

  it('lecture seule sur une demande hors de sa file : aucune action, messagerie conservée', () => {
    login('ROLE_CE_SECRETARY');
    const { labels, el, c } = create(request({ canProcess: false, canAssign: false, canOpine: false }));
    expect(labels()).toEqual([]);
    expect(el.textContent).not.toContain('Attribuer à…');
    expect(c.canCreateStudy()).toBeFalse();
    expect(el.querySelector('[data-testid="opinion-form"]')).toBeNull();
  });

  it('les boutons suivent canProcess et canAssign, quel que soit le rôle', () => {
    login('ROLE_PHARMACIST');
    const { labels, el } = create(request({ canProcess: true, canAssign: true }));
    expect(labels()).toContain('Prendre en charge');
    expect(el.textContent).toContain('Attribuer à…');
    expect(el.textContent).toContain('Transmettre au CE');
  });

  it('le rôle CTC peut créer une étude, pas la facturation', () => {
    expect(create(request()).c.canCreateStudy()).toBeTrue();
    TestBed.resetTestingModule();
    login('ROLE_CTC_COFI');
    expect(create(request()).c.canCreateStudy()).toBeFalse();
    TestBed.resetTestingModule();
    login('ROLE_CTC_MANAGER');
    expect(create(request({ canProcess: false })).c.canCreateStudy()).toBeFalse();
  });

  it('CTC_MANAGER voit « Attribuer à… »', () => {
    expect(create(request()).el.textContent).toContain('Attribuer à…');
  });

  it('charge les utilisateurs à l\'ouverture, sans super administrateur, avec libellé français, et filtre', () => {
    const { c, api, f } = create(request());
    c.openAssign();
    f.detectChanges();
    expect(api.assignableUsers).toHaveBeenCalled();
    expect(c.filteredUsers().map(u => u.id)).toEqual(['u1', 'u3']);
    expect(c.roleLabel('ROLE_CTC_COORDINATOR')).toBe("Coordinateur d'études (terrain)");
    expect(c.userOptions().map(o => o.label)).toEqual(["Marie Coordinatrice (Coordinateur d'études (terrain))", "Paul Secrétaire (Secrétaire du comité d'éthique)"]);
  });

  it('affiche une erreur de chargement des utilisateurs', () => {
    const { c, api, f, body } = create(request());
    api.assignableUsers.and.returnValue(throwError(() => ({ status: 403 })));
    c.openAssign();
    f.detectChanges();
    expect(body.querySelector('[data-testid="assign-panel"]')?.textContent).toContain('Impossible de charger les utilisateurs');
  });

  it('CTC_MANAGER lit les avis (libellés français) mais n\'a pas le formulaire', () => {
    const { el } = create(request());
    expect(el.querySelector('[data-testid="opinions"]')?.textContent).toContain('Complément requis');
    expect(el.querySelector('[data-testid="opinions"]')?.textContent).toContain('Pièces manquantes');
    expect(el.querySelector('[data-testid="opinion-form"]')).toBeNull();
  });

  it('le comité rend un avis : commentaire obligatoire, puis l\'avis rejoint l\'historique', () => {
    login('ROLE_CE_SECRETARY');
    const { c, api, el } = create(request({ status: ExchangeStatus.UNDER_REVIEW, canOpine: true, canAssign: false }));
    expect(el.querySelector('[data-testid="opinion-form"]')).not.toBeNull();
    c.verdict.set('FAVORABLE');
    expect(c.opinionValid()).toBeFalse();
    c.opinionComment.set('  Avis favorable  ');
    expect(c.opinionValid()).toBeTrue();
    c.submitOpinion();
    expect(api.postOpinion).toHaveBeenCalledWith('r1', 'FAVORABLE', 'Avis favorable');
    expect(c.opinions().length).toBe(2);
    expect(c.opinionComment()).toBe('');
  });

  it('le formulaire d\'avis suit canOpine du serveur', () => {
    login('ROLE_CE_SECRETARY');
    expect(create(request({ status: ExchangeStatus.UNDER_REVIEW, canOpine: false })).c.canGiveOpinion()).toBeFalse();
    TestBed.resetTestingModule();
    expect(create(request({ status: ExchangeStatus.UNDER_REVIEW, canOpine: true })).c.canGiveOpinion()).toBeTrue();
  });

  it('refuse un commentaire de plus de 4000 caractères', () => {
    login('ROLE_CE_SECRETARY');
    const { c } = create(request({ status: ExchangeStatus.UNDER_REVIEW, canOpine: true }));
    c.verdict.set('FAVORABLE');
    c.opinionComment.set('x'.repeat(4001));
    expect(c.opinionValid()).toBeFalse();
  });

  it('« Transmettre au CE » ne propose que le comité et affiche « Transmise par »', () => {
    const { c, el, f, body } = create(request({ assignedToName: 'Marie', assignedByName: 'Jean Manager' }));
    expect(el.textContent).toContain('Transmise par Jean Manager');
    c.openAssign('committee');
    f.detectChanges();
    expect(c.filteredUsers().map(u => u.id)).toEqual(['u3']);
    expect(body.textContent).toContain('Transmettre au comité d’éthique');
  });

  it('une demande prise en charge par son propre propriétaire n\'affiche pas « Transmise par »', () => {
    const { el } = create(request({ assignedTo: 'u1', assignedToName: 'Jean Manager', assignedBy: 'u1', assignedByName: 'Jean Manager' }));
    expect(el.textContent).not.toContain('Transmise par');
  });

  it('un membre du comité ne voit pas « Transmettre au CE »', () => {
    login('ROLE_CE_SECRETARY');
    expect(create(request({ canAssign: false })).el.textContent).not.toContain('Transmettre au CE');
  });
});
