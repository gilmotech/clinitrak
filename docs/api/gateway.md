# Gateway

Point d'entrée unique (port 8080) : routage, validation du JWT (`GlobalJwtFilter`), contrôle des modules
(`ModuleAccessFilter`, voir `docs/api/modules.md`), limitation de débit (Redis), CORS.

## Règles (audit)

- **Chemins ambigus refusés (400)** : `//`, segments `.` / `..`, `;`, antislash, `%2e`, `%2f`, `%5c`, `%00`.
  Le gateway applique les règles de modules sur le chemin brut alors que les services le normalisent : un client
  disposant de CTC mais pas de CTC_MONITORING pouvait atteindre `/api/v1/ctc/monitoring-visits` par
  `/api/v1/ctc/./monitoring-visits`.
- **En-têtes d'identité forgés** : sur les chemins publics (connexion, etc.) le gateway ne réécrivait pas
  `X-User-Email|Id|Roles|Modules` ; ils sont maintenant retirés. Sur les chemins authentifiés ils sont toujours
  réécrits depuis le jeton. `X-Tenant-ID` reste transmis tel quel sur les chemins publics (nécessaire à la connexion).
- **Comptes externes (Exchange)** : `/api/v1/exchange/auth/**` (inscription, connexion) a maintenant la même limitation
  de débit que l'authentification interne (20/s, rafale 40, par IP) — il n'en avait aucune.
- **Flux SSE des notifications** : le délai de réponse global de 30 s coupait `/api/v1/notifications/stream` ; la route
  notifications n'a plus de délai de réponse.
- **Actuator** : `metrics` et `gateway` (liste des routes et hôtes internes, lisible par tout utilisateur authentifié,
  externes compris) ne sont plus exposés par défaut (`GATEWAY_ACTUATOR_EXPOSURE` pour les rouvrir) ; le détail de
  `/actuator/health`, public, n'est plus affiché.

## Limites connues

- CORS accepte `http://localhost:*` avec cookies/credentials, y compris en production : à restreindre par environnement.
- La limitation de débit s'appuie sur Redis ; s'il tombe, elle ne bloque plus (comportement par défaut de Spring Cloud Gateway).
- Le gateway fait confiance à l'adresse source vue par Netty : derrière nginx, la clé « IP » est celle du proxy tant que
  `X-Forwarded-For` n'est pas pris en compte.
- Route billing : `/api/v1/billing/**` → billing-service (8087).
