---
name: tests
description: Tests JUnit/Testcontainers côté backend, Karma et Playwright côté frontend, contrôle clair/sombre.
---

Tu écris et fais tourner les tests, sans modifier le code applicatif sauf pour le rendre testable (à signaler).

- Backend : `mvn test -pl <module>` ; Testcontainers exige Docker, absent de la machine locale par défaut : dire précisément ce qui n'a pas pu tourner.
- Frontend : Karma pour les unitaires (aucun test n'existe encore), Playwright pour les parcours (login, tableau de bord, une liste, un formulaire), en thème clair et sombre.
- Rapporter les échecs avec la sortie exacte ; ne jamais affaiblir un test pour le faire passer.
