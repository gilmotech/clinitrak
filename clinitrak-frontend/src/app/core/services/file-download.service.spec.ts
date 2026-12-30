import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FileDownloadService } from './file-download.service';

describe('FileDownloadService', () => {
  let service: FileDownloadService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(FileDownloadService);
  });

  it('lit le nom dans Content-Disposition', () => {
    expect(service.filenameFrom('attachment; filename="etudes-2026-01-02.xlsx"', 'x.xlsx')).toBe('etudes-2026-01-02.xlsx');
    expect(service.filenameFrom('attachment; filename*=UTF-8\'\'%C3%A9tudes.xlsx', 'x.xlsx')).toBe('études.xlsx');
  });

  it('utilise le repli sans en-tête exploitable', () => {
    expect(service.filenameFrom(null, 'etudes.xlsx')).toBe('etudes.xlsx');
    expect(service.filenameFrom('attachment', 'etudes.xlsx')).toBe('etudes.xlsx');
  });

  it('saveResponse enregistre le blob sous le nom de l en-tête', () => {
    const save = spyOn(service, 'save');
    const blob = new Blob(['x']);
    const response = new HttpResponse({ body: blob, headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="a.xlsx"' }) });
    expect(service.saveResponse(response, 'b.xlsx')).toBe('a.xlsx');
    expect(save).toHaveBeenCalledWith(blob, 'a.xlsx');
  });

  it('errorDetail lit le detail d un corps blob', async () => {
    const body = new Blob([JSON.stringify({ detail: 'Trop de lignes : 12000' })]);
    const err = new HttpErrorResponse({ status: 400, error: body });
    expect(await service.errorDetail(err, 'repli')).toBe('Trop de lignes : 12000');
  });

  it('errorDetail se replie si le corps est illisible', async () => {
    const err = new HttpErrorResponse({ status: 500, error: new Blob(['pas du json']) });
    expect(await service.errorDetail(err, 'repli')).toBe('repli');
  });
});
