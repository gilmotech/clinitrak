import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CtcService } from '../../../core/services/ctc.service';
import { FileDownloadService } from '../../../core/services/file-download.service';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { SponsorStudyDashboardComponent } from './sponsor-study-dashboard.component';

describe('SponsorStudyDashboardComponent export Excel', () => {
  afterEach(() => clearAuthState());

  function create(role: string) {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
    const ctc = jasmine.createSpyObj<CtcService>('CtcService', ['getSponsorStudies', 'exportSponsorStudies']);
    ctc.getSponsorStudies.and.returnValue(of([]));
    const downloads = jasmine.createSpyObj<FileDownloadService>('FileDownloadService', ['saveResponse', 'errorDetail']);
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: CtcService, useValue: ctc }, { provide: FileDownloadService, useValue: downloads }],
    });
    const f = TestBed.createComponent(SponsorStudyDashboardComponent);
    f.detectChanges();
    return { f, ctc, downloads, c: f.componentInstance as unknown as { exportExcel(): void; exportError(): string | null } };
  }

  it('le bouton est visible pour CTC_MANAGER et caché pour CTC_CRA', () => {
    expect(create('ROLE_CTC_MANAGER').f.nativeElement.textContent).toContain('Exporter (Excel)');
    TestBed.resetTestingModule();
    expect(create('ROLE_CTC_CRA').f.nativeElement.textContent).not.toContain('Exporter (Excel)');
  });

  it('télécharge l export sous dossiers-ctc.xlsx par défaut', () => {
    const { ctc, downloads, c } = create('ROLE_CTC_MANAGER');
    const response = new HttpResponse<Blob>({ body: new Blob(['x']) });
    ctc.exportSponsorStudies.and.returnValue(of(response));
    c.exportExcel();
    expect(downloads.saveResponse).toHaveBeenCalledWith(response, 'dossiers-ctc.xlsx');
  });

  it('affiche le détail de l erreur', async () => {
    const { ctc, downloads, c } = create('ROLE_CTC_MANAGER');
    downloads.errorDetail.and.resolveTo('Trop de dossiers');
    ctc.exportSponsorStudies.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    c.exportExcel();
    await Promise.resolve();
    await Promise.resolve();
    expect(c.exportError()).toBe('Trop de dossiers');
  });
});
