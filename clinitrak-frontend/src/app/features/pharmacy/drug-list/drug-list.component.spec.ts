import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { DrugListComponent } from './drug-list.component';
import { PharmacyService } from '../../../core/services/pharmacy.service';
import { InvestigationalDrug } from '../../../core/models/pharmacy.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';

describe('DrugListComponent', () => {
  afterEach(() => clearAuthState());

  function create(role: string) {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
    const pharmacy = jasmine.createSpyObj<PharmacyService>('PharmacyService', ['getDrugs']);
    pharmacy.getDrugs.and.returnValue(of([{ id: 'd1', drugName: 'Alpha', formLabel: 'Comprimé', categoryLabel: 'IMP', regulatoryStatus: 'PENDING', regulatoryStatusLabel: 'En attente' } as InvestigationalDrug]));
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: PharmacyService, useValue: pharmacy }],
    });
    const f = TestBed.createComponent(DrugListComponent);
    f.detectChanges();
    return f;
  }

  it('liste les médicaments et propose la création au pharmacien', () => {
    const f = create('ROLE_PHARMACIST');
    expect(f.nativeElement.textContent).toContain('Alpha');
    expect(f.nativeElement.textContent).toContain('Nouveau médicament');
  });

  it('masque la création aux autres rôles', () => {
    const f = create('ROLE_CTC_MANAGER');
    expect(f.nativeElement.textContent).not.toContain('Nouveau médicament');
  });
});
