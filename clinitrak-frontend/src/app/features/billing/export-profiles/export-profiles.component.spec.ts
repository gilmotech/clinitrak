import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ExportProfilesComponent } from './export-profiles.component';
import { BillingService } from '../../../core/services/billing.service';
import { ExportColumnInfo, ExportDelivery, ExportProfile } from '../../../core/models/billing.model';

const CATALOGUE: ExportColumnInfo[] = [
  { code: 'number', label: 'Numéro', level: 'DOCUMENT', kind: 'TEXT' },
  { code: 'totalInclVat', label: 'Total TTC', level: 'DOCUMENT', kind: 'NUMBER' },
  { code: 'description', label: 'Description de la ligne', level: 'LINE', kind: 'TEXT' },
  { code: 'custom:po_number', label: 'N° de commande', level: 'DOCUMENT', kind: 'TEXT' },
];

describe('ExportProfilesComponent', () => {
  let billing: jasmine.SpyObj<BillingService>;
  let c: ExportProfilesComponent;

  beforeEach(() => {
    billing = jasmine.createSpyObj<BillingService>('BillingService',
      ['exportColumns', 'exportProfiles', 'saveExportProfile', 'deleteExportProfile', 'runExportProfile',
        'exportDestinations', 'saveExportDestination', 'deleteExportDestination', 'sendExport', 'exportDeliveries',
        'exportSchedules', 'saveExportSchedule', 'deleteExportSchedule']);
    billing.exportSchedules.and.returnValue(of([]));
    billing.exportDestinations.and.returnValue(of([]));
    billing.exportDeliveries.and.returnValue(of([]));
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
    expect(c.catalogue().length).toBe(4);
    expect(c.from).toBe(`${new Date().getFullYear()}-01-01`);
  });

  it('ajouter, réordonner et retirer des colonnes ; les colonnes choisies disparaissent de la liste', () => {
    c.newProfile();
    c.add(CATALOGUE[0]);
    c.add(CATALOGUE[1]);
    expect(c.draft()!.columns.map(x => x.code)).toEqual(['number', 'totalInclVat']);
    expect(c.available().map(x => x.code)).toEqual(['description', 'custom:po_number']);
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
    expect(c.available().map(x => x.code)).toEqual(['totalInclVat', 'custom:po_number']);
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

  it('destination : le jeton saisi part au serveur, vide = null (conservé), jamais relu', () => {
    c.newDestination();
    c.destDraft.update(d => ({ ...d!, name: 'ERP', url: 'https://erp.example.org/hook' }));
    c.destToken = ' Bearer abc ';
    billing.saveExportDestination.and.returnValue(of({ id: 'd1', name: 'ERP', url: 'https://erp.example.org/hook', headerName: 'Authorization', hasToken: true }));
    c.saveDestination();
    const [id, body] = billing.saveExportDestination.calls.mostRecent().args;
    expect(id).toBeUndefined();
    expect(body.token).toBe('Bearer abc');
    expect(c.destToken).toBe('');
    c.editDestination({ id: 'd1', name: 'ERP', url: 'https://erp.example.org/hook', headerName: 'Authorization', hasToken: true });
    expect(c.destToken).toBe('');
    c.saveDestination();
    expect(billing.saveExportDestination.calls.mostRecent().args[1].token).toBeNull();
  });

  it('envoi : demande confirmation, annulation = rien d\'envoyé', () => {
    c.profiles.set([{ id: 'p1', name: 'SAP', description: null, format: 'csv', granularity: 'LINE', delimiter: ';', decimalSeparator: '.', creditNoteNegative: true, columns: [] }]);
    c.destinations.set([{ id: 'd1', name: 'ERP', url: 'https://erp.example.org/hook', headerName: 'Authorization', hasToken: true }]);
    c.runProfileId = 'p1';
    c.sendDestinationId = 'd1';
    spyOn(window, 'confirm').and.returnValue(false);
    c.send();
    expect(billing.sendExport).not.toHaveBeenCalled();
    (window.confirm as jasmine.Spy).and.returnValue(true);
    const ok: ExportDelivery = { id: 'x', profileName: 'SAP', destinationName: 'ERP', periodFrom: c.from, periodTo: c.to, status: 'SENT', httpStatus: 200, bytesSent: 10, error: null, sentBy: 'u', createdAt: '2026-12-25T10:00:00', attempts: 1, trigger: 'MANUAL' };
    billing.sendExport.and.returnValue(of(ok));
    c.send();
    expect(billing.sendExport).toHaveBeenCalledWith('p1', 'd1', c.from, c.to);
    expect(c.message()).toBe('Export envoyé');
    expect(c.isError()).toBeFalse();
  });

  it('envoi échoué côté distant : signalé comme erreur avec le motif', () => {
    c.profiles.set([{ id: 'p1', name: 'SAP', description: null, format: 'csv', granularity: 'LINE', delimiter: ';', decimalSeparator: '.', creditNoteNegative: true, columns: [] }]);
    c.destinations.set([{ id: 'd1', name: 'ERP', url: 'https://erp.example.org/hook', headerName: 'Authorization', hasToken: false }]);
    c.runProfileId = 'p1';
    c.sendDestinationId = 'd1';
    spyOn(window, 'confirm').and.returnValue(true);
    billing.sendExport.and.returnValue(of({ id: 'x', profileName: 'SAP', destinationName: 'ERP', periodFrom: c.from, periodTo: c.to, status: 'FAILED', httpStatus: 401, bytesSent: 0, error: 'Le serveur distant a répondu 401', sentBy: 'u', createdAt: '2026-12-25T10:00:00', attempts: 3, trigger: 'MANUAL' }));
    c.send();
    expect(c.isError()).toBeTrue();
    expect(c.message()).toContain('401');
  });

  it('planification : jour entre 1 et 28, profil et destination obligatoires', () => {
    c.newSchedule();
    expect(c.scheduleValid()).toBeFalse();
    c.scheduleDraft.update(s => ({ ...s!, profileId: 'p1', destinationId: 'd1' }));
    expect(c.scheduleValid()).toBeTrue();
    c.scheduleDraft.update(s => ({ ...s!, dayOfMonth: 31 }));
    expect(c.scheduleValid()).toBeFalse();
    c.scheduleDraft.update(s => ({ ...s!, dayOfMonth: 0 }));
    expect(c.scheduleValid()).toBeFalse();
  });

  it('planification : enregistre puis recharge ; invalide = aucun appel', () => {
    c.newSchedule();
    c.saveSchedule();
    expect(billing.saveExportSchedule).not.toHaveBeenCalled();
    c.scheduleDraft.update(s => ({ ...s!, profileId: 'p1', destinationId: 'd1', dayOfMonth: 3 }));
    billing.saveExportSchedule.and.returnValue(of({ id: 's1', profileId: 'p1', destinationId: 'd1', dayOfMonth: 3, enabled: true }));
    c.saveSchedule();
    expect(billing.saveExportSchedule).toHaveBeenCalledTimes(1);
    expect(c.scheduleDraft()).toBeNull();
    expect(billing.exportSchedules).toHaveBeenCalledTimes(2);
  });

  it('secret de signature : saisi = envoyé, vide = null (conservé), jamais prérempli', () => {
    c.editDestination({ id: 'd1', name: 'ERP', url: 'https://erp.example.org/hook', headerName: 'Authorization', hasToken: true, hasSigningSecret: true });
    expect(c.destSigningSecret).toBe('');
    billing.saveExportDestination.and.returnValue(of({ id: 'd1', name: 'ERP', url: 'https://erp.example.org/hook', headerName: 'Authorization' }));
    c.saveDestination();
    expect(billing.saveExportDestination.calls.mostRecent().args[1].signingSecret).toBeNull();
    c.editDestination({ id: 'd1', name: 'ERP', url: 'https://erp.example.org/hook', headerName: 'Authorization' });
    c.destSigningSecret = ' un-secret-assez-long ';
    c.saveDestination();
    expect(billing.saveExportDestination.calls.mostRecent().args[1].signingSecret).toBe('un-secret-assez-long');
  });

  it('regroupe les champs personnalisés, les ajoute en granularité LINE ou DOCUMENT et affiche leur libellé', () => {
    c.newProfile();
    expect(c.availableCustom().map(x => x.code)).toEqual(['custom:po_number']);
    expect(c.availableFixed().some(x => x.code.startsWith('custom:'))).toBeFalse();
    c.add(CATALOGUE[3]);
    expect(c.draft()!.columns).toEqual([{ code: 'custom:po_number', header: null }]);
    expect(c.label('custom:po_number')).toBe('N° de commande');
    c.setGranularity('DOCUMENT');
    expect(c.draft()!.columns.map(x => x.code)).toEqual(['custom:po_number']);
    expect(c.label('custom:retire')).toBe('retire');
  });
});
