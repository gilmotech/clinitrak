import { PageResponse } from '../../../core/models/study.model';
import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { CustomFieldsApiService } from '../../../core/custom-fields/custom-fields-api.service';
import { CustomValuesApiService } from '../../../core/custom-fields/custom-values-api.service';
import { FileDownloadService } from '../../../core/services/file-download.service';
import { StudyService } from '../../../core/services/study.service';
import { SystemRole } from '../../../core/models/user.model';
import { clearAuthState, setAuthenticated } from '../../../core/store/auth.store';
import { StudyListComponent } from './study-list.component';

describe('StudyListComponent', () => {
  let studies: jasmine.SpyObj<StudyService>;
  let downloads: jasmine.SpyObj<FileDownloadService>;

  function create() {
    studies = jasmine.createSpyObj('StudyService', ['searchStudies', 'exportStudies']);
    studies.searchStudies.and.returnValue(of({ content: [], totalElements: 0 } as unknown as PageResponse<never>));
    downloads = jasmine.createSpyObj('FileDownloadService', ['saveResponse', 'errorDetail']);
    TestBed.configureTestingModule({
      imports: [NoopAnimationsModule],
      providers: [
        provideRouter([]),
        { provide: StudyService, useValue: studies },
        { provide: FileDownloadService, useValue: downloads },
        { provide: CustomFieldsApiService, useValue: { definitions: () => of([]) } },
        { provide: CustomValuesApiService, useValue: { supports: () => true, search: () => of({ ids: [], hasMore: false }) } },
      ],
    });
    const fixture = TestBed.createComponent(StudyListComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as {
      onCustomSelection(s: { key: string; value: string } | null): void;
      exportExcel(): void;
      errorMessage(): string | null;
      isExporting(): boolean;
      currentPage: { set(n: number): void; (): number };
    };
  }

  describe('droits de création', () => {
    afterEach(() => clearAuthState());

    function hasNewButton(role: SystemRole): boolean {
      setAuthenticated({ id: 'u', email: 'a@b.c', firstName: '', lastName: '', tenantId: 't', roles: [role], displayName: '' }, 'tok', 'r');
      studies = jasmine.createSpyObj('StudyService', ['searchStudies', 'exportStudies']);
      studies.searchStudies.and.returnValue(of({ content: [], totalElements: 0 } as unknown as PageResponse<never>));
      TestBed.configureTestingModule({
        imports: [NoopAnimationsModule],
        providers: [
          provideRouter([]),
          { provide: StudyService, useValue: studies },
          { provide: FileDownloadService, useValue: jasmine.createSpyObj('FileDownloadService', ['saveResponse', 'errorDetail']) },
          { provide: CustomFieldsApiService, useValue: { definitions: () => of([]) } },
          { provide: CustomValuesApiService, useValue: { supports: () => true, search: () => of({ ids: [], hasMore: false }) } },
        ],
      });
      const fixture = TestBed.createComponent(StudyListComponent);
      fixture.detectChanges();
      return (fixture.nativeElement as HTMLElement).textContent!.includes('Nouvelle étude');
    }

    it('CTC_MANAGER voit « Nouvelle étude »', () => expect(hasNewButton(SystemRole.CTC_MANAGER)).toBeTrue());
    it('CTC_COORDINATOR voit « Nouvelle étude »', () => expect(hasNewButton(SystemRole.CTC_COORDINATOR)).toBeTrue());
    it('PHARMACIST ne voit pas « Nouvelle étude »', () => expect(hasNewButton(SystemRole.PHARMACIST)).toBeFalse());
  });

  it('envoie le filtre de champ à la liste et revient à la première page', () => {
    const c = create();
    c.currentPage.set(3);
    c.onCustomSelection({ key: 'k', value: 'v' });
    const last = studies.searchStudies.calls.mostRecent().args[0];
    expect(last.customKey).toBe('k');
    expect(last.customValue).toBe('v');
    expect(last.page).toBe(0);
    c.onCustomSelection(null);
    expect(studies.searchStudies.calls.mostRecent().args[0].customKey).toBeUndefined();
  });

  it('affiche le détail d une erreur 404 du filtre', async () => {
    const c = create();
    downloads.errorDetail.and.resolveTo('Champ inconnu');
    studies.searchStudies.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    c.onCustomSelection({ key: 'zz', value: 'v' });
    await Promise.resolve();
    await Promise.resolve();
    expect(c.errorMessage()).toBe('Champ inconnu');
  });

  it('exporte avec les critères courants et enregistre le fichier', () => {
    const c = create();
    c.onCustomSelection({ key: 'k', value: 'v' });
    const response = new HttpResponse({ body: new Blob(['x']), headers: new HttpHeaders() });
    studies.exportStudies.and.returnValue(of(response));
    c.exportExcel();
    expect(studies.exportStudies.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ customKey: 'k', customValue: 'v' }));
    expect(downloads.saveResponse).toHaveBeenCalledWith(response, 'etudes.xlsx');
    expect(c.isExporting()).toBeFalse();
  });

  it('affiche l erreur d export (trop de lignes)', async () => {
    const c = create();
    downloads.errorDetail.and.resolveTo('Trop de lignes');
    studies.exportStudies.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    c.exportExcel();
    await Promise.resolve();
    await Promise.resolve();
    expect(c.errorMessage()).toBe('Trop de lignes');
    expect(c.isExporting()).toBeFalse();
  });
});
