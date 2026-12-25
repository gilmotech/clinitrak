import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CommitteeMembersComponent } from './committee-members.component';
import { EthicsService } from '../../../core/services/ethics.service';
import { CommitteeMemberResponse } from '../../../core/models/ethics.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';

const MEMBER: CommitteeMemberResponse = { id: 'm1', fullName: 'Dr Dupont', email: null, specialty: 'Cardiologie', memberRole: 'MEMBER', userId: null, active: true };

function login(role: string): void {
  setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
}

describe('CommitteeMembersComponent', () => {
  afterEach(() => clearAuthState());

  function create(role: string) {
    login(role);
    const ethics = jasmine.createSpyObj<EthicsService>('EthicsService', ['getCommitteeMembers', 'createCommitteeMember', 'updateCommitteeMember']);
    ethics.getCommitteeMembers.and.returnValue(of([MEMBER]));
    ethics.createCommitteeMember.and.returnValue(of({ ...MEMBER, id: 'new1', fullName: 'Dr Neuf' }));
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: EthicsService, useValue: ethics }],
    });
    const f = TestBed.createComponent(CommitteeMembersComponent);
    f.detectChanges();
    return { f, ethics, c: f.componentInstance as never as Record<string, unknown> };
  }

  it('liste les membres', () => {
    const { f, ethics } = create('ROLE_CE_COORDINATOR');
    expect(ethics.getCommitteeMembers).toHaveBeenCalledWith(false);
    expect(f.nativeElement.textContent).toContain('Dr Dupont');
    expect(f.nativeElement.textContent).toContain('Cardiologie');
  });

  it('création : appelle l\'API puis passe en édition avec l\'id retourné', () => {
    const { f, ethics, c } = create('ROLE_CE_COORDINATOR');
    (c['openCreate'] as () => void).call(c);
    c['fullName'] = 'Dr Neuf';
    (c['save'] as () => void).call(c);
    f.detectChanges();
    expect(ethics.createCommitteeMember).toHaveBeenCalledWith(jasmine.objectContaining({ fullName: 'Dr Neuf', memberRole: 'MEMBER' }));
    expect((c['editing'] as () => CommitteeMemberResponse)().id).toBe('new1');
    const panel = document.body.querySelector('app-custom-values-panel');
    expect(panel).not.toBeNull();
  });

  it('droit d\'écriture : bouton Ajouter masqué pour un rôle externe', () => {
    const { f } = create('ROLE_EXTERNAL');
    expect(f.nativeElement.textContent).not.toContain('Ajouter un membre');
  });

  it('droit d\'écriture : bouton Ajouter visible pour le secrétariat', () => {
    const { f } = create('ROLE_CE_SECRETARY');
    expect(f.nativeElement.textContent).toContain('Ajouter un membre');
  });
});
