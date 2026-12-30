import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { DrugFormComponent } from './drug-form.component';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { InvestigationalDrug } from '../../../core/models/pharmacy.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { PHARMACY_CUSTOM_OBJECTS } from '../pharmacy.custom-objects';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';

const DRUG = { id: 'd1', studyId: 's1', drugName: 'Alpha', formLabel: 'Comprimé', categoryLabel: 'IMP', regulatoryStatusLabel: 'En attente' } as InvestigationalDrug;

function login(role: string): void {
  setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
}

describe('DrugFormComponent', () => {
  afterEach(() => clearAuthState());

  function create(role: string, id: string | null) {
    login(role);
    const pharmacy = jasmine.createSpyObj<PharmacyService>('PharmacyService', ['getDrug', 'createDrug']);
    pharmacy.getDrug.and.returnValue(of(DRUG));
    pharmacy.createDrug.and.returnValue(of({ ...DRUG, id: 'new1' }));
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideCustomObjectTypes(...PHARMACY_CUSTOM_OBJECTS),
        { provide: PharmacyService, useValue: pharmacy },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } }],
    });
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(DrugFormComponent);
    f.detectChanges();
    return { f, pharmacy, router, c: f.componentInstance as never as Record<string, any> };
  }

  it('création : envoie les champs du DTO et les champs personnalisés puis ouvre la fiche', () => {
    const { f, pharmacy, router, c } = create('ROLE_PHARMACIST', null);
    c['form'].patchValue({ studyId: 's1', drugName: 'Alpha', form: 'TABLET', category: 'IMP' });
    c['customFields'] = { lot_interne: 'X1' };
    f.detectChanges();
    c['onSubmit']();
    expect(pharmacy.createDrug).toHaveBeenCalledWith(jasmine.objectContaining({
      studyId: 's1', drugName: 'Alpha', form: 'TABLET', category: 'IMP', customFields: { lot_interne: 'X1' },
    }));
    expect(router.navigate).toHaveBeenCalledWith(['/pharmacy/drugs', 'new1']);
  });

  it('création : formulaire invalide, rien n\'est envoyé', () => {
    const { pharmacy, c } = create('ROLE_PHARMACIST', null);
    c['onSubmit']();
    expect(pharmacy.createDrug).not.toHaveBeenCalled();
  });

  it('création refusée à un rôle non pharmacien', () => {
    const { f } = create('ROLE_CTC_PM', null);
    expect(f.nativeElement.textContent).toContain('Seul le rôle pharmacien');
    expect(f.nativeElement.querySelector('form')).toBeNull();
  });

  it('édition : fiche en lecture seule et panneau des champs personnalisés', () => {
    const { f, pharmacy } = create('ROLE_PHARMACIST', 'd1');
    expect(pharmacy.getDrug).toHaveBeenCalledWith('d1');
    expect(f.nativeElement.textContent).toContain('Alpha');
    expect(f.nativeElement.querySelector('app-custom-values-panel')).not.toBeNull();
    expect(f.nativeElement.querySelector('form')).toBeNull();
  });
});
