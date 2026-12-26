import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { LabelsAdminComponent } from './labels-admin.component';
import { LabelsApiService } from '../../../core/labels/labels-api.service';
import { LabelService } from '../../../core/labels/labels.service';

describe('LabelsAdminComponent', () => {
  let c: LabelsAdminComponent;
  let api: jasmine.SpyObj<LabelsApiService>;
  let labels: LabelService;
  let fixture: ComponentFixture<LabelsAdminComponent>;

  beforeEach(() => {
    api = jasmine.createSpyObj<LabelsApiService>('LabelsApiService', ['save', 'load', 'clear']);
    TestBed.configureTestingModule({ imports: [LabelsAdminComponent], providers: [{ provide: LabelsApiService, useValue: api }] });
    labels = TestBed.inject(LabelService);
    fixture = TestBed.createComponent(LabelsAdminComponent);
    c = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('propose les libellés de facturation avec leur texte par défaut', () => {
    expect(c.groups()).toEqual(['billing', 'ctc', 'document', 'ethics', 'pharmacy', 'study']);
    const customer = c.rows().find(r => r.key === 'billing.invoice.customer')!;
    expect(customer.defaultText).toBe('Client');
    expect(customer.custom).toBe('');
  });

  it('n’envoie que les libellés renseignés et différents du défaut, rognés', () => {
    const customer = c.rows().find(r => r.key === 'billing.invoice.customer')!;
    const study = c.rows().find(r => r.key === 'billing.invoice.study')!;
    const number = c.rows().find(r => r.key === 'billing.invoice.number')!;
    customer.custom = '  Sponsor ';
    study.custom = 'Étude';      // identique au défaut : ignoré
    number.custom = '   ';       // vide : ignoré
    expect(c.pending()).toEqual({ 'billing.invoice.customer': 'Sponsor' });
  });

  it('enregistre via l’API puis reconstruit les lignes avec la personnalisation appliquée', () => {
    c.rows().find(r => r.key === 'billing.invoice.customer')!.custom = 'Sponsor';
    api.save.and.callFake(o => { labels.setOverrides(o); return of(o); });
    c.save();
    expect(api.save).toHaveBeenCalledWith({ 'billing.invoice.customer': 'Sponsor' });
    expect(c.message()).toBe('Libellés enregistrés');
    expect(c.rows().find(r => r.key === 'billing.invoice.customer')!.custom).toBe('Sponsor');
  });

  it('erreur serveur : message du serveur affiché, rien de perdu', () => {
    api.save.and.returnValue(throwError(() => ({ error: { detail: 'Libellé invalide pour « x »' } })));
    c.save();
    expect(c.isError()).toBeTrue();
    expect(c.message()).toContain('invalide');
    expect(c.busy()).toBeFalse();
  });

  it('tout rétablir : demande confirmation, annulation = aucun appel', () => {
    spyOn(window, 'confirm').and.returnValue(false);
    c.resetAll();
    expect(api.save).not.toHaveBeenCalled();
    (window.confirm as jasmine.Spy).and.returnValue(true);
    api.save.and.returnValue(of({}));
    c.resetAll();
    expect(api.save).toHaveBeenCalledWith({});
  });
});
