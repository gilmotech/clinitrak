import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';
import { ExchangeDestination, TargetModule, targetModuleForDestination } from '../../../core/models/exchange.model';
import { ExchangeService } from '../../../core/services/exchange.service';
import { EXCHANGE_CUSTOM_OBJECTS } from '../exchange.custom-objects';
import { RequestWizardComponent } from './request-wizard.component';

const DESTS: ExchangeDestination[] = [
  { code: 'ETHICS_COMMITTEE', label: 'Comité d\'éthique', description: 'Avis éthique' },
  { code: 'CTC', label: 'CTC', description: 'Centre de thérapie cellulaire' },
];

describe('RequestWizardComponent : entité à contacter', () => {
  function create(dests: ExchangeDestination[] | 'error') {
    const api = jasmine.createSpyObj<ExchangeService>('ExchangeService', ['getDestinations', 'getCustomFieldDefinitions', 'createRequest', 'submitRequest']);
    api.getDestinations.and.returnValue(dests === 'error' ? throwError(() => ({ status: 500 })) : of(dests));
    api.getCustomFieldDefinitions.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations(),
        provideCustomObjectTypes(...EXCHANGE_CUSTOM_OBJECTS), { provide: ExchangeService, useValue: api }],
    });
    const f = TestBed.createComponent(RequestWizardComponent);
    f.detectChanges();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { c: f.componentInstance as any, el: f.nativeElement as HTMLElement, f };
  }

  it('propose les entités de l\'API avec leur description, CTC présélectionnée', () => {
    const { c, el } = create(DESTS);
    expect(el.querySelector('[data-testid="destinations"]')?.textContent).toContain('Avis éthique');
    expect(c.wizardData()['destination']).toBe('CTC');
    expect(c.wizardData()['targetModule']).toBe(TargetModule.CTC);
  });

  it('choisir le comité d\'éthique envoie targetModule CE', () => {
    const { c } = create(DESTS);
    c.selectDestination(DESTS[0]);
    expect(c.wizardData()['destination']).toBe('ETHICS_COMMITTEE');
    expect(c.wizardData()['targetModule']).toBe(TargetModule.CE);
  });

  it('affiche une erreur si la liste est indisponible', () => {
    const { el } = create('error');
    expect(el.textContent).toContain('Impossible de charger la liste des entités');
  });

  it('targetModuleForDestination : CE seulement pour le comité', () => {
    expect(targetModuleForDestination('ETHICS_COMMITTEE')).toBe(TargetModule.CE);
    expect(targetModuleForDestination('PHARMACY')).toBe(TargetModule.CTC);
  });
});
