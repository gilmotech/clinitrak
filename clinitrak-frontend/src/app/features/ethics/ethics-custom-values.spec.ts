import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { MeetingDetailComponent } from './meeting-detail/meeting-detail.component';
import { AnnualReportTrackerComponent } from './annual-report-tracker/annual-report-tracker.component';
import { CorrespondenceGeneratorComponent } from './correspondence-generator/correspondence-generator.component';
import { CustomValuesPanelComponent } from '../../shared/components/custom-values-panel/custom-values-panel.component';
import { EthicsService } from '../../core/services/ethics.service';
import { registerAppLocales } from '../../core/locale';
import { clearAuthState, setAuthenticated } from '../../core/store/auth.store';
import { canWriteEthics } from './ethics.permissions';

function login(role: string): void {
  setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
}

function panel(f: ComponentFixture<unknown>) {
  return f.debugElement.query(By.directive(CustomValuesPanelComponent));
}

describe('Champs configurables des écrans éthique', () => {
  beforeAll(() => { registerAppLocales(); registerLocaleData(localeFr, 'fr'); });
  beforeEach(() => login('ROLE_CE_SECRETARY'));
  afterEach(() => clearAuthState());

  function configure(ethics: Partial<jasmine.SpyObj<EthicsService>>, providers: unknown[] = []) {
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: EthicsService, useValue: ethics },
        ...(providers as never[]),
      ],
    });
  }

  it('canWriteEthics : secrétaire oui, rôle externe non', () => {
    TestBed.runInInjectionContext(() => {
      expect(canWriteEthics()()).toBeTrue();
      login('ROLE_EXTERNAL');
      expect(canWriteEthics()()).toBeFalse();
    });
  });

  it('détail de réunion : panneau ETHICS_MEETING avec l\'id de la réunion', () => {
    const ethics = jasmine.createSpyObj<EthicsService>('EthicsService', ['getMeetings', 'getAgendaItems']);
    ethics.getMeetings.and.returnValue(of([{ id: 'm1', meetingDate: '2026-01-01', location: 'Salle', status: 'PLANNED', agendaItemCount: 0 } as never]));
    ethics.getAgendaItems.and.returnValue(of([]));
    configure(ethics, [{ provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'm1' }) } } }]);
    const f = TestBed.createComponent(MeetingDetailComponent);
    f.detectChanges();
    const p = panel(f).componentInstance as CustomValuesPanelComponent;
    expect(p.objectType()).toBe('ETHICS_MEETING');
    expect(p.objectId()).toBe('m1');
    expect(p.editable()).toBeTrue();
  });

  it('courrier : panneau affiché seulement après génération', () => {
    const ethics = jasmine.createSpyObj<EthicsService>('EthicsService', ['getTemplates', 'generateCorrespondence', 'getCorrespondenceByStudy']);
    ethics.getTemplates.and.returnValue(of([{ templateCode: 'T1', name: 'T', subject: 's', language: 'fr' } as never]));
    ethics.generateCorrespondence.and.returnValue(of({ id: 'c1', studyId: 's1', subject: 's', recipientName: 'n', recipientEmail: 'e', generatedDate: '2026-01-01', sent: false }) as never);
    ethics.getCorrespondenceByStudy.and.returnValue(of({ content: [] }) as never);
    configure(ethics);
    const f = TestBed.createComponent(CorrespondenceGeneratorComponent);
    f.detectChanges();
    expect(panel(f)).toBeNull();
    const c = f.componentInstance as never as Record<string, unknown>;
    c['selectedTemplateCode'] = 'T1'; c['studyIdInput'] = 's1'; c['recipientEmail'] = 'e@x.be'; c['recipientName'] = 'N';
    (c['generateCorrespondence'] as () => void).call(c);
    f.detectChanges();
    const p = panel(f).componentInstance as CustomValuesPanelComponent;
    expect(p.objectType()).toBe('ETHICS_CORRESPONDENCE');
    expect(p.objectId()).toBe('c1');
  });

  it('rapport annuel : panneau dans le dialogue pour le rapport sélectionné', () => {
    const ethics = jasmine.createSpyObj<EthicsService>('EthicsService', ['getAnnualReports']);
    ethics.getAnnualReports.and.returnValue(of({ content: [], totalElements: 0 }) as never);
    configure(ethics);
    const f = TestBed.createComponent(AnnualReportTrackerComponent);
    f.detectChanges();
    const c = f.componentInstance as never as Record<string, unknown>;
    (c['openReceiveDialog'] as (r: unknown) => void).call(c, { id: 'r1', studyId: 'abcdefghij', reportYear: 2026, dueDate: '2026-06-01', status: 'PENDING' });
    f.detectChanges();
    const p = document.body.querySelector('app-custom-values-panel');
    expect(p).not.toBeNull();
  });
});
