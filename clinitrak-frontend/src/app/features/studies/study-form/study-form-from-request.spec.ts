import { ExchangeRequest } from '../../../core/models/exchange.model';
import { StudyResponse } from '../../../core/models/study.model';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ExchangeRequestsService } from '../../../core/services/exchange-requests.service';
import { StudyService } from '../../../core/services/study.service';
import { StudyFormComponent } from './study-form.component';

/** Création d'une étude depuis une demande d'échange (?fromRequest=). */
describe('StudyFormComponent depuis une demande d\'échange', () => {
  function create(linkResult: 'ok' | 'ko') {
    const exch = jasmine.createSpyObj<ExchangeRequestsService>('ExchangeRequestsService', ['get', 'linkStudy']);
    exch.get.and.returnValue(of({ title: 'Étude sponsor', description: 'Desc' } as unknown as ExchangeRequest));
    exch.linkStudy.and.returnValue(linkResult === 'ok' ? of({} as unknown as ExchangeRequest) : throwError(() => ({ status: 409 })));
    const studies = jasmine.createSpyObj<StudyService>('StudyService', ['createStudy']);
    studies.createStudy.and.returnValue(of({ id: 'st1', studyNumber: 'S-1' } as unknown as StudyResponse));
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ExchangeRequestsService, useValue: exch }, { provide: StudyService, useValue: studies },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}), queryParamMap: convertToParamMap({ fromRequest: 'r1' }) } } }],
    });
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    const f = TestBed.createComponent(StudyFormComponent);
    f.componentInstance.ngOnInit(); // sans rendu : le stepper PrimeNG n'est pas l'objet du test
    const c = f.componentInstance as unknown as { studyForm: { patchValue(v: object): void; value: { title: string } }; onSubmit(): void };
    return { exch, router, c };
  }

  it('préremplit le titre depuis la demande', () => {
    expect(create('ok').c.studyForm.value.title).toBe('Étude sponsor');
  });

  it('lie la demande après création puis revient sur la demande', () => {
    const { exch, router, c } = create('ok');
    c.studyForm.patchValue({ studyType: 'INTERVENTIONAL', sponsorType: 'COMMERCIAL' });
    c.onSubmit();
    expect(exch.linkStudy).toHaveBeenCalledWith('r1', 'st1');
    expect(router.navigate).toHaveBeenCalledWith(['/exchange-requests', 'r1']);
  });

  it('si la liaison échoue, ouvre la fiche de l\'étude créée', () => {
    const { router, c } = create('ko');
    c.studyForm.patchValue({ studyType: 'INTERVENTIONAL', sponsorType: 'COMMERCIAL' });
    c.onSubmit();
    expect(router.navigate).toHaveBeenCalledWith(['/studies', 'st1']);
  });
});
