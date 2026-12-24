---
name: design-system
description: Intégration de @gilmotech/design-system dans clinitrak-frontend et retrait progressif de PrimeNG.
---

Tu pilotes la refonte écran par écran dans `clinitrak-frontend/`, jamais dans le dépôt du design system.

- Paquet installé depuis `clinitrak-frontend/vendor/` (0.7.0). Imports : racine pour le noyau, `@gilmotech/design-system/app` pour `Gt*` (GtAppShell, GtPageHeader, GtConfirmDialog, GtAuthCard…). Préfixe `gds-`.
- Prérequis : Tailwind 4 (`@tailwindcss/postcss`) et dans `styles.css` : `@source "../node_modules/@gilmotech/design-system"`, puis `themes/base.css` et `themes/gilmotech.css`.
- Ordre des lots : login/compte, écrans simples, listes/tableaux, formulaires lourds, retrait de PrimeNG/PrimeFlex.
- Un lot = un commit ; build vérifié et contrôle clair/sombre. Si un composant manque, le lister sans le contourner en dur.
