import { test } from '@playwright/test';
import { env } from './env';
import { mailhogProblem } from './mailhog';

async function reachable(label: string, url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    return res.status >= 500 ? `${label} répond HTTP ${res.status} (${url})` : null;
  } catch (e) {
    return `${label} injoignable (${url}) : ${(e as Error).message}`;
  }
}

/**
 * Contrôle de santé de l'environnement : retourne la raison pour laquelle la recette ne peut pas tourner,
 * ou `null` si tout répond. Il ne vérifie que la disponibilité : tout autre échec reste un échec de test.
 */
export async function environmentProblem(options: { mail?: boolean } = {}): Promise<string | null> {
  const problems: string[] = [];
  if (!env.password) {
    problems.push(`mot de passe des comptes de développement absent (variable DEV_PASSWORD, ou ${env.generatedFile})`);
  }
  for (const p of [
    await reachable('Frontend', env.baseUrl),
    await reachable('Passerelle (auth-service)', `${env.apiUrl}/api/v1/auth/health`),
    options.mail ? await mailhogProblem() : null,
  ]) {
    if (p) {
      problems.push(p);
    }
  }
  return problems.length === 0 ? null : `Environnement de recette non prêt : ${problems.join(' ; ')}. Lancez scripts/dev/up.sh puis scripts/dev/seed.sh.`;
}

/**
 * Enregistre un `beforeAll` qui saute tout le fichier, avec la raison, quand l'environnement n'est pas démarré.
 * Avec `E2E_STRICT=1` (CI), l'absence d'environnement fait échouer au lieu de sauter.
 */
export function requireEnvironment(options: { mail?: boolean } = {}): void {
  test.beforeAll(async () => {
    const problem = await environmentProblem(options);
    if (problem && process.env['E2E_STRICT'] === '1') {
      throw new Error(problem);
    }
    test.skip(problem !== null, problem ?? '');
  });
}
