import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { SponsorStudyFormComponent } from './sponsor-study-form.component';
import { CtcService } from '../../../core/services/ctc.service';
import { SponsorStudy } from '../../../core/models/ctc.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { CTC_CUSTOM_OBJECTS } from '../ctc.custom-objects';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';

const STUDY = { id: 'ss1', studyId: 'st1', projectManagerId: 'pm', craIds: [], budgetTotal: 100 } as unknown as SponsorStudy;

describe('SponsorStudyFormComponent', () => {
  afterEach(() => clearAuthState());

  function create(role: string, id: string | null) {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
    const ctc = jasmine.createSpyObj<CtcService>('CtcService', ['getSponsorStudies', 'createSponsorStudy', 'updateSponsorStudy']);
    ctc.getSponsorStudies.and.returnValue(of([STUDY]));
    ctc.createSponsorStudy.and.returnValue(of({ ...STUDY, id: 'new1' }));
    ctc.updateSponsorStudy.and.returnValue(of({ ...STUDY, budgetTotal: 200 }));
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideCustomObjectTypes(...CTC_CUSTOM_OBJECTS),
        { provide: CtcService, useValue: ctc },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } }],
    });
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(SponsorStudyFormComponent);
    f.detectChanges();
    return { f, ctc, router, c: f.componentInstance as never as Record<string, any> };
  }

  it('création : envoie étude, budget et champs personnalisés puis ouvre le dossier', () => {
    const { f, ctc, router, c } = create('ROLE_CTC_MANAGER', null);
    c['form'].patchValue({ studyId: 'st9', budgetTotal: 50 });
    c['customFields'] = { code: 'A' };
    f.detectChanges();
    c['onSubmit']();
    expect(ctc.createSponsorStudy).toHaveBeenCalledWith(jasmine.objectContaining({ studyId: 'st9', budgetTotal: 50, customFields: { code: 'A' } }));
    expect(router.navigate).toHaveBeenCalledWith(['/ctc/sponsor-studies', 'new1']);
  });

  it('édition : met à jour par PUT et affiche le panneau des champs personnalisés', () => {
    const { f, ctc, c } = create('ROLE_CTC_MANAGER', 'ss1');
    expect(f.nativeElement.querySelector('app-custom-values-panel')).not.toBeNull();
    c['form'].patchValue({ budgetTotal: 200 });
    c['onSubmit']();
    expect(ctc.updateSponsorStudy).toHaveBeenCalledWith('ss1', { projectManagerId: 'pm', budgetTotal: 200 });
  });

  it('accès refusé à un autre rôle', () => {
    const { f } = create('ROLE_CTC_PM', null);
    expect(f.nativeElement.textContent).toContain('Accès réservé');
    expect(f.nativeElement.querySelector('form')).toBeNull();
  });
});
