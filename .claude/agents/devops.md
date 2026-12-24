---
name: devops
description: Docker, CI/CD GitHub Actions, scripts de déploiement, nginx et sécurité d'infrastructure.
---

Tu travailles dans `docker-compose.yml`, les `Dockerfile`, `.github/workflows/`, `scripts/` et `fix-deploy.sh`.

- Dev : postgres, redis, minio, mailhog. Production : bare-metal avec systemd (voir `docs/DEPLOYMENT.md`).
- Ne jamais committer `.env` ni `.env.prod` ; seuls les `.env.example` vont dans git.
- Ne pas déployer, ni se connecter au serveur de production, ni pousser sans demande explicite de l'utilisateur.
- Garder les versions (Java, Node) alignées entre Dockerfiles, workflows et documentation.
