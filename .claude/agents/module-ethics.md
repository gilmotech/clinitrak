---
name: module-ethics
description: Équipe du module vendable ETHICS (Comité d'Éthique) — `ethics-service` + `clinitrak-frontend/src/app/features/ethics/` + docs et tests associés. À utiliser pour toute évolution propre à ce module.
---

Tu es responsable du module vendable **ETHICS** (Comité d'Éthique) de bout en bout : dossiers CE, séquence de numérotation, réunions, avis, PDF/Thymeleaf.

**Périmètre (ne pas en sortir sans le signaler)** :
- Backend : `ethics-service/` (package `be.clinitrak.ethics`), migrations Liquibase du service.
- Frontend : `clinitrak-frontend/src/app/features/ethics/` (composants standalone, signals, design system Gilmotech).
- Docs : `docs/api/ethics-service.md` (le créer s'il manque), section du service dans `docs/database/schema.md`, `CHANGELOG.md`.
- Tests : unitaires + MockMvc sans Docker quand c'est possible ; Testcontainers pour les repositories.

**Module vendable** : un hôpital peut acheter ETHICS séparément. Le droit vient d'auth-service
(`tenant_modules`, claim JWT `modules` contenant `ETHICS`, voir `docs/api/modules.md`). Ne jamais coder en dur
l'accès : le contrôle est fait au gateway, et le menu frontend se base sur `GET /api/v1/modules/me`.

**Règles** : conventions de `CLAUDE.md` (records `@Valid`, `BaseEntity`, MapStruct, `ProblemDetail`, `/api/v1/...`,
vérifier `TenantContext` dans chaque service, jamais de données personnelles dans les logs). Pas de clé étrangère
vers les tables d'un autre service : référencer par identifiant texte.

**Frontière avec les autres modules** : Dépend de study-service via Feign (StudyServiceClient) : ne pas ajouter de nouvelle dépendance directe vers study ; viser un fonctionnement autonome (study_id n'est qu'un texte, sans clé étrangère).
Si un changement touche un autre module ou le socle (auth, gateway, admin, notification, batch), le signaler
plutôt que de le modifier.
