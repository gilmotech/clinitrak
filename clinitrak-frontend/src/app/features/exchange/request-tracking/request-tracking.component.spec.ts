import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ExchangeRequest, ExchangeRequestType, ExchangeStatus, TargetModule } from '../../../core/models/exchange.model';
import { provideCustomObjectTypes } from '../../../core/custom-fields/custom-object-types';
import { ExchangeService } from '../../../core/services/exchange.service';
import { EXCHANGE_CUSTOM_OBJECTS } from '../exchange.custom-objects';
import { RequestTrackingComponent } from './request-tracking.component';

function request(over: Partial<ExchangeRequest> = {}): ExchangeRequest {
  return {
    id: 'r1', externalUserId: 'x', externalUserName: 'Moi', targetModule: TargetModule.CE, targetModuleLabel: 'CE',
    requestType: ExchangeRequestType.NEW_STUDY, requestTypeLabel: 'Nouvelle étude', title: 'Étude X', status: ExchangeStatus.UNDER_REVIEW,
    statusLabel: 'En cours', documents: [], createdAt: '2026-01-01T00:00:00', ...over,
  };
}

describe('RequestTrackingComponent (portail) : interlocuteur', () => {
  function create(r: ExchangeRequest) {
    const api = jasmine.createSpyObj<ExchangeService>('ExchangeService', ['getMyRequests', 'getCustomFieldDefinitions', 'getCustomValues', 'putCustomValues']);
    api.getMyRequests.and.returnValue(of([r]));
    api.getCustomFieldDefinitions.and.returnValue(of([]));
    api.getCustomValues.and.returnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations(),
        provideCustomObjectTypes(...EXCHANGE_CUSTOM_OBJECTS),
        { provide: ExchangeService, useValue: api },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'r1' }) } } },
      ],
    });
    const f = TestBed.createComponent(RequestTrackingComponent);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  }

  it('affiche « Votre interlocuteur » avec un lien vers la messagerie quand le nom est présent', () => {
    const contact = create(request({ assignedToName: 'Marie Dupont' })).querySelector('[data-testid="contact"]');
    expect(contact?.textContent).toContain('Votre interlocuteur : Marie Dupont');
    expect(contact?.querySelector('a')?.getAttribute('href')).toBe('/exchange/messages/r1');
  });

  it('n\'affiche rien sans interlocuteur', () => {
    expect(create(request()).querySelector('[data-testid="contact"]')).toBeNull();
  });

  it('annonce l\'avis du comité sans jamais montrer verdict ni texte', () => {
    const el = create(request({ committeeOpinionReceived: true, latestOpinionVerdict: 'UNFAVORABLE', opinionsCount: 1 }));
    expect(el.querySelector('[data-testid="opinion-received"]')?.textContent).toContain('Le comité d\'éthique a rendu son avis');
    expect(el.textContent).not.toContain('Défavorable');
    expect(el.textContent).not.toContain('UNFAVORABLE');
  });

  it('n\'annonce rien tant que le comité n\'a pas rendu d\'avis', () => {
    expect(create(request()).querySelector('[data-testid="opinion-received"]')).toBeNull();
  });

  it('affiche le libellé de l\'entité contactée', () => {
    expect(create(request({ destination: 'PHARMACY', destinationLabel: 'Pharmacie' })).querySelector('[data-testid="destination"]')?.textContent).toBe('Pharmacie');
  });
});
