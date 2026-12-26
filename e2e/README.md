# CliniTrak — recette de bout en bout (Playwright)

Projet Playwright autonome (TypeScript, son propre `package.json`) qui déroule le flux décrit dans
[`docs/RECETTE-FLUX.md`](../docs/RECETTE-FLUX.md) : demande d'étude (portail externe ou saisie interne), comité d'éthique,
contrat financier, facturation, pharmacie, champs personnalisés. Chaque test enregistre une **vidéo** ; la trace et la
capture d'écran sont conservées en cas d'échec.

> Ces scénarios ont été écrits sans pouvoir démarrer l'application (pas de Docker sur la machine d'écriture) : les
> locators viennent de la lecture du code des composants Angular. Le premier passage réel servira à les ajuster ;
> la section « Points incertains » de `docs/RECETTE-FLUX.md` dit où regarder en premier.

## Prérequis

- Node.js 20 ou plus récent, et Docker (pour l'environnement de développement).
- Un environnement démarré et alimenté :

```bash
scripts/dev/up.sh        # base, services, MailHog, frontend
scripts/dev/seed.sh      # tenant, modules, un compte par rôle -> scripts/dev/.generated/dev-accounts.json
```

## Installation

```bash
cd e2e
npm install
```

Le navigateur par défaut est **Google Chrome du système** (`/usr/bin/google-chrome`, canal `chrome`) : rien à télécharger.
Pour utiliser le Chromium de Playwright à la place : `npx playwright install chromium` puis `E2E_BROWSER_CHANNEL=chromium`.

## Lancer

```bash
npx playwright test                       # toute la suite, dans l'ordre 01 -> 11
npx playwright test tests/06-facturation.spec.ts
npx playwright test -g "C3.3"             # un seul test (par son numéro)
npx playwright test --headed              # avec le navigateur visible
npx playwright test --ui                  # mode interactif (pas à pas, locators, rejeu)
npx playwright test --list                # liste les tests sans les exécuter
npm run typecheck                         # tsc --noEmit
```

Les scénarios **s'enchaînent** (l'étude créée en A sert au comité, au contrat, à la pharmacie). Lancer un seul fichier
après une exécution complète : `E2E_KEEP_STATE=1 npx playwright test tests/06-facturation.spec.ts` réutilise les
données de l'exécution précédente (dossier `.state/`). Sans cette variable, chaque lancement repart de zéro ; un fichier
lancé seul prépare alors lui-même ses prérequis **par l'API** (et l'indique dans le rapport, annotation « préparation »).

Les données sont uniques par exécution (suffixe horodaté dans les noms, clés de champs, e-mail du sponsor) : la suite est
relançable sans nettoyer la base. Les champs configurables créés sont désactivés à la fin de l'exécution.

## Où sont les résultats

| Quoi | Où |
|---|---|
| Rapport HTML (étapes nommées, vidéo, trace, captures) | `playwright-report/` — `npx playwright show-report` |
| Vidéos (une par test), traces des échecs | `test-results/<test>/` |
| Données partagées de l'exécution | `.state/run.json` |

## Configuration

Priorité : variable d'environnement, puis `scripts/dev/.generated/dev-accounts.json` (écrit par `seed.sh`), puis défaut.

| Variable | Défaut | Rôle |
|---|---|---|
| `BASE_URL` | `http://localhost:4200` | frontend Angular |
| `API_URL` | `http://localhost:18080` | passerelle (`GATEWAY_PORT` de `.env`) |
| `MAILHOG_URL` | `http://localhost:18025` | interface MailHog (`MAILHOG_UI_PORT`) ; l'API lue est `/api/v2/messages` |
| `TENANT` | `saintluc` | en-tête `X-Tenant-ID` des appels API |
| `DEV_PASSWORD` | `commonPassword` du JSON | mot de passe des comptes de développement |
| `E2E_EMAIL_<RÔLE>` | `accounts.<rôle>.email` du JSON, sinon `<rôle>@dev.clinitrak.local` | e-mail d'un rôle |
| `E2E_KEEP_STATE` | — | `1` : réutilise `.state/` de l'exécution précédente |
| `E2E_BROWSER_CHANNEL` | `chrome` | canal du navigateur : `chrome` (Chrome système), `msedge`, ou `chromium` (Chromium de Playwright) |
| `E2E_STRICT` | — | `1` : environnement absent = échec (CI) au lieu d'un test sauté |
| `E2E_VERIFY_COMMAND` | — | commande shell qui force la vérification d'e-mail du sponsor, `{email}` remplacé (voir ci-dessous) |

Rôles utilisés : `CTC_PM`, `CTC_MANAGER`, `CTC_COFI`, `CE_SECRETARY`, `CE_COORDINATOR`, `CE_MEMBER`, `PHARMACIST`, `ADMIN_TENANT`.

Si l'environnement ne répond pas, chaque fichier est **sauté avec la raison** (« lancez scripts/dev/up.sh ») par un
contrôle de santé en `beforeAll`. Tout autre problème fait **échouer** le test avec un message explicite.

### Vérification d'e-mail du sponsor (portail externe)

Le test A1 lit le courriel de vérification dans MailHog, en extrait le jeton et ouvre la page `/exchange/verify?token=...`
du frontend. Si aucun courriel n'arrive (SMTP mal configuré), il échoue en le disant. **Repli facultatif** pour dérouler
quand même la suite (dérogation tracée dans le rapport) : une commande qui marque le compte vérifié, par exemple :

```bash
E2E_VERIFY_COMMAND="docker compose exec -T postgres psql -U clinitrak -d clinitrak_exchange -c \"UPDATE exchange_external_users SET verified_email = true WHERE email = '{email}'\"" \
  npx playwright test
```

## Structure

```
e2e/
  playwright.config.ts      un projet chromium (canal Chrome système), 1 worker, vidéo 'on', trace/capture sur échec, locale fr-BE
  global-setup.ts / -teardown.ts   état de l'exécution / désactivation des champs créés
  tests/                    un fichier par scénario (01 champs, 02 portail, 03 interne, 04 comité, 05 contrat, 06 facturation, 07 pharmacie, 08 coordinateur, 09 circuit CTC-CE avec avis, 10 demande directe au CE, 11 entités d'échange)
  support/
    env.ts                  configuration (variables, dev-accounts.json)
    api.ts                  client API typé, jetons par rôle (POST /api/v1/auth/login)
    mailhog.ts              lecture des courriels (API MailHog v2)
    state.ts                données partagées et uniques par exécution
    ui.ts                   connexion par le vrai formulaire, listes PrimeNG, calendriers
    flows.ts                parcours réutilisés (créer une étude, changer son statut, préparer par API)
    health.ts               contrôle de santé (saut avec raison)
```

Aucun `data-testid` n'existe dans le frontend : les locators utilisent `getByRole`, `getByLabel`, `getByText`, les
placeholders réels et, faute de mieux, les identifiants de champs (`#cf-<clé>`, `#ss-study`, `#drug-name`...).
Les listes déroulantes PrimeNG sans identifiant sont repérées par leur rang (`dropdown(page, n)`).

## Ajouter à la CI plus tard

Le job devra démarrer l'environnement avant les tests :

```yaml
e2e:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - run: scripts/dev/up.sh && scripts/dev/seed.sh
    - uses: actions/setup-node@v4
      with: { node-version: 22 }
    - run: npm ci
      working-directory: e2e
    - run: npx playwright install --with-deps chromium
    # puis E2E_BROWSER_CHANNEL=chromium dans l'environnement du job
      working-directory: e2e
    - run: npx playwright test
      working-directory: e2e
      env: { E2E_STRICT: '1', CI: '1' }
    - uses: actions/upload-artifact@v4
      if: always()
      with: { name: playwright-report, path: 'e2e/playwright-report', retention-days: 14 }
    - uses: actions/upload-artifact@v4
      if: always()
      with: { name: playwright-videos, path: 'e2e/test-results', retention-days: 7 }
```

Les vidéos étant systématiques (`video: 'on'`), prévoir une rétention courte, ou passer à `'retain-on-failure'` en CI.
