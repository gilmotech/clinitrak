import { ModuleCode, SystemRole } from '../../core/models/user.model';
import { NAV_ENTRIES, toShellItem, visibleNavEntries } from './nav-entries';

describe('nav-entries : filtrage par module souscrit', () => {
  const allRoles = () => true;
  const labels = (modules: string[]) => visibleNavEntries(allRoles, m => modules.includes(m)).map(e => e.label);

  it('sans aucun module, seules les entrées du socle restent', () => {
    expect(labels([])).toEqual(['Tableau de bord', 'Administration', 'Liens externes']);
  });

  it('chaque entrée métier disparaît avec son module', () => {
    const everything = Object.values(ModuleCode) as string[];
    const full = labels(everything);
    for (const [module, label] of [
      [ModuleCode.CTC, 'CTC'], [ModuleCode.CTC, 'Études'], [ModuleCode.ETHICS, 'Éthique (CE)'], [ModuleCode.PHARMACY, 'Pharmacie'],
      [ModuleCode.BILLING, 'Facturation'], [ModuleCode.DOCUMENT, 'Documents'], [ModuleCode.EXCHANGE, 'Demandes d\'échange'],
      [ModuleCode.EXCHANGE, 'Entités d\'échange'], [ModuleCode.CUSTOM_FIELDS, 'Champs configurables'], [ModuleCode.EXCHANGE, 'Échanges externes'],
    ] as const) {
      expect(full).toContain(label);
      expect(labels(everything.filter(m => m !== module))).not.toContain(label);
    }
  });

  it('un module sans rôle correspondant n\'affiche rien', () => {
    const none = visibleNavEntries(() => false, () => true).map(e => e.label);
    expect(none).toEqual(['Tableau de bord', 'Études', 'Documents']);
  });

  it('le rôle reste exigé en plus du module', () => {
    const asPharmacist = visibleNavEntries(roles => roles.includes(SystemRole.PHARMACIST), () => true).map(e => e.label);
    expect(asPharmacist).toContain('Pharmacie');
    expect(asPharmacist).not.toContain('Administration');
  });

  it('« Administration » est exacte : elle ne s\'allume pas sur ses sous-pages', () => {
    const admin = NAV_ENTRIES.find(e => e.label === 'Administration')!;
    expect(toShellItem(admin).exact).toBeTrue();
    expect(toShellItem(NAV_ENTRIES.find(e => e.label === 'Études')!).exact).toBeFalse();
  });
});
