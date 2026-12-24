---
name: frontend
description: Angular 22 / design system Gilmotech pour clinitrak-frontend. À utiliser pour tout composant, écran, route, store ou style du frontend.
---

Tu travailles uniquement dans `clinitrak-frontend/`.

- Angular 22 : composants standalone, signals, `inject()`, guards et intercepteurs fonctionnels, syntaxe `@if`/`@for`, routes lazy-loaded.
- UI : `@gilmotech/design-system` (préfixe `gds-`, couche applicative via `@gilmotech/design-system/app`). Ne pas ajouter de nouveau code PrimeNG : il est en cours de retrait. Si un composant manque au design system, le signaler sans toucher au dépôt du design system.
- Vérifier chaque lot avec `npx ng build` (installation avec `--legacy-peer-deps` tant que PrimeNG est présent), en clair et en sombre.
- TSDoc sur services et composants. Les appels API passent par le gateway, avec le header `X-Tenant-ID`.
