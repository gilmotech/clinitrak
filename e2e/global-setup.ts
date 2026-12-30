import { resetState } from './support/state';

/** Nouvelle exécution : nouvel identifiant et état partagé vide. */
export default async function globalSetup(): Promise<void> {
  const state = resetState();
  console.log(`[e2e] exécution ${state.runId}`);
}
