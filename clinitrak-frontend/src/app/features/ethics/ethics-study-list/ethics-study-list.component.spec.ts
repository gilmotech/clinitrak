import { PageResponse } from '../../../core/models/study.model';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { EthicsService } from '../../../core/services/ethics.service';
import { FileDownloadService } from '../../../core/services/file-download.service';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { EthicsStudyListComponent } from './ethics-study-list.component';

describe('EthicsStudyListComponent export Excel', () => {
  afterEach(() => clearAuthState());

  function create(role: string) {
    setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
    const ethics = jasmine.createSpyObj<EthicsService>('EthicsService', ['getReviews', 'exportReviews']);
    ethics.getReviews.and.returnValue(of({ content: [], totalElements: 0 } as unknown as PageResponse<never>));
    const downloads = jasmine.createSpyObj<FileDownloadService>('FileDownloadService', ['saveResponse', 'errorDetail']);
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: EthicsService, useValue: ethics }, { provide: FileDownloadService, useValue: downloads }],
    });
    const f = TestBed.createComponent(EthicsStudyListComponent);
    f.detectChanges();
    return { f, ethics, downloads, c: f.componentInstance as unknown as { exportExcel(): void; exportError(): string | null } };
  }

  it('le bouton est visible pour le secrétariat et caché pour un autre rôle', () => {
    expect(create('ROLE_CE_SECRETARY').f.nativeElement.textContent).toContain('Exporter (Excel)');
    TestBed.resetTestingModule();
    expect(create('ROLE_PHARMACIST').f.nativeElement.textContent).not.toContain('Exporter (Excel)');
  });

  it('télécharge l export et l enregistre sous avis-ce.xlsx par défaut', () => {
    const { ethics, downloads, c } = create('ROLE_CE_SECRETARY');
    const response = new HttpResponse<Blob>({ body: new Blob(['x']) });
    ethics.exportReviews.and.returnValue(of(response));
    c.exportExcel();
    expect(downloads.saveResponse).toHaveBeenCalledWith(response, 'avis-ce.xlsx');
  });

  it('affiche le détail de l erreur', async () => {
    const { ethics, downloads, c } = create('ROLE_CE_SECRETARY');
    downloads.errorDetail.and.resolveTo('Plus de 10 000 avis');
    ethics.exportReviews.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    c.exportExcel();
    await Promise.resolve();
    await Promise.resolve();
    expect(c.exportError()).toBe('Plus de 10 000 avis');
  });
});
