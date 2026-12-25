import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ExportProfilesComponent } from './export-profiles.component';
import { BillingService } from '../../../core/services/billing.service';
import { ExportColumnInfo, ExportProfile } from '../../../core/models/billing.model';

const CATALOGUE: ExportColumnInfo[] = [
  { code: 'number', label: 'Numéro', level: 'DOCUMENT', kind: 'TEXT' },
  { code: 'totalInclVat', label: 'Total TTC', level: 'DOCUMENT', kind: 'NUMBER' },
  { code: 'description', label: 'Description de la ligne', level: 'LINE', kind: 'TEXT' },
];

describe('ExportProfilesComponent', () => {
  let billing: jasmine.SpyObj<BillingService>;
  let c: ExportProfilesComponent;

  beforeEach(() => {
    billing = jasmine.createSpyObj<BillingService>('BillingService',
      ['exportColumns', 'exportProfiles', 'saveExportProfile', 'deleteExportProfile', 'runExportProfile']);
    billing.exportColumns.and.returnValue(of(CATALOGUE));
    billing.exportProfiles.and.returnValue(of([]));
    TestBed.configureTestingModule({
      imports: [ExportProfilesComponent],
      providers: [provideNoopAnimations(), provideRouter([]), { provide: BillingService, useValue: billing }],
    });
    c = TestBed.createComponent(ExportProfilesComponent).componentInstance;
    c.ngOnInit();
  });

  it('charge le catalogue et la période par défaut (année civile)', () => {
    expect(c.catalogue().length).toBe(3);
    expect(c.from).toBe(`${new Date().getFullYear()}-01-01`);
  });

  it('ajouter, réordonner et retirer des colonnes ; les colonnes choisies disparaissent de la liste', () => {
    c.newProfile();
    c.add(CATALOGUE[0]);
    c.add(CATALOGUE[1]);
    expect(c.draft()!.columns.map(x => x.code)).toEqual(['number', 'totalInclVat']);
    expect(c.available().map(x => x.code)).toEqual(['description']);
    c.move(1, -1);
    expect(c.draft()!.columns.map(x => x.code)).toEqual(['totalInclVat', 'number']);
    c.removeColumn(0);
    expect(c.draft()!.columns.map(x => x.code)).toEqual(['number']);
  });

  it('granularité DOCUMENT : colonnes de niveau ligne retirées et plus proposées', () => {
    c.newProfile();
    c.add(CATALOGUE[0]);
    c.add(CATALOGUE[2]);
    c.setGranularity('DOCUMENT');
    expect(c.draft()!.columns.map(x => x.code)).toEqual(['number']);
    expect(c.available().map(x => x.code)).toEqual(['totalInclVat']);
  });

  it('profil invalide sans nom, sans colonne, ou avec deux séparateurs identiques', () => {
    c.newProfile();
    expect(c.valid()).toBeFalse();
    c.draft.update(d => ({ ...d!, name: 'SAP' }));
    c.add(CATALOGUE[0]);
    expect(c.valid()).toBeTrue();
    c.draft.update(d => ({ ...d!, delimiter: ',', decimalSeparator: ',' }));
    expect(c.valid()).toBeFalse();
  });

  it('enregistre : en-têtes vides ramenés à null, noms nettoyés, profil proposé à l\'export', () => {
    c.newProfile();
    c.draft.update(d => ({ ...d!, name: '  SAP  ' }));
    c.add(CATALOGUE[0]);
    c.draft.update(d => ({ ...d!, columns: [{ code: 'number', header: '  ' }] }));
    billing.saveExportProfile.and.callFake(p => of({ ...p, id: 'p1' }));
    c.save();
    const sent = billing.saveExportProfile.calls.mostRecent().args[0];
    expect(sent.name).toBe('SAP');
    expect(sent.columns[0].header).toBeNull();
    expect(c.runProfileId).toBe('p1');
    expect(c.draft()).toBeNull();
  });

  it('erreur du serveur affichée (nom déjà pris)', () => {
    c.newProfile();
    c.draft.update(d => ({ ...d!, name: 'SAP' }));
    c.add(CATALOGUE[0]);
    billing.saveExportProfile.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Un profil nommé « SAP » existe déjà' } })));
    c.save();
    expect(c.message()).toContain('existe déjà');
    expect(c.isError()).toBeTrue();
    expect(c.busy()).toBeFalse();
  });

  it('télécharge le profil choisi sur la période', () => {
    const p: ExportProfile = { id: 'p1', name: 'SAP compta', description: null, format: 'csv', granularity: 'LINE', delimiter: ';', decimalSeparator: '.', creditNoteNegative: true, columns: [] };
    c.profiles.set([p]);
    c.runProfileId = 'p1';
    billing.runExportProfile.and.returnValue(of(new Blob(['x'])));
    c.run();
    expect(billing.runExportProfile).toHaveBeenCalledWith('p1', c.from, c.to);
  });
});
