import { api } from './support/api';
import { loadState } from './support/state';

/**
 * Désactive les champs configurables créés par l'exécution (les valeurs saisies sont conservées par le serveur).
 * Un échec de nettoyage n'invalide pas la recette : il est seulement signalé.
 */
export default async function globalTeardown(): Promise<void> {
  if (process.env['E2E_KEEP_STATE'] === '1') {
    return; // les données sont réutilisées par l'exécution suivante : on garde aussi les champs actifs
  }
  const created = loadState().fields?.created ?? [];
  for (const field of created) {
    try {
      await api().deactivateField('ADMIN_TENANT', field.objectType, field.id);
    } catch (e) {
      console.warn(`[e2e] champ ${field.objectType}/${field.id} non désactivé : ${(e as Error).message.split('\n')[0]}`);
    }
  }
  await api().dispose();
}
