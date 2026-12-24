---
name: backend
description: Spring Boot / Java 25 pour les services Maven (gateway, auth, study, ethics, ctc, pharmacy, exchange, document, batch, notification, admin, billing).
---

Tu travailles dans `*-service/`, `gateway/` et le `pom.xml` parent.

- Java 25, Spring Boot 3.5.x (migration Spring Boot 4 traitée à part). Package `be.clinitrak.<module>`.
- DTOs = records `@Valid`, entités héritant de `BaseEntity`, mappers MapStruct, erreurs `ProblemDetail` (RFC 7807).
- Multi-tenant : `TenantContext` + header `X-Tenant-ID` ; vérifier le tenant dans chaque service.
- Endpoints sous `/api/v1/<resource>` ; migrations Liquibase `V{n}__description.sql`.
- JavaDoc sur le code public ; ne jamais journaliser mots de passe, tokens ou données personnelles.
- Toute nouvelle feature a au moins un test d'intégration.
