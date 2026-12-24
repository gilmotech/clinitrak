# Installation locale (chez l'hôpital) et vente par modules

Un même code sert deux modèles : **SaaS** (plateforme multi-tenant, droits en base) et **installation locale**
(licence signée, un seul tenant). Les droits sont toujours exprimés par la claim JWT `modules` ; seule leur source change
(voir `docs/api/modules.md` et `docs/architecture/chantier-6-deploiement-licence.md`).

## Bundles

| Bundle | Profils compose | Contenu (en plus du socle : postgres, redis, auth, gateway, admin, notification) |
|---|---|---|
| `ethics` | `ethics` | Comité d'Éthique seul (référentiel d'études local, sans CTC) |
| `pharmacy` | `pharmacy,batch` | Pharmacie seule + rapport hebdomadaire des stocks |
| `ctc` | `ctc` | study-service + ctc-service (les sous-modules `CTC_*` se règlent par la licence) |
| `full` | tous | tous les modules ayant un service (`billing` : pas encore de service) |

Le bundle choisit **ce qui est livré** ; la licence décide **ce qui est autorisé**. Les deux doivent concorder.

## Côté vendeur : émettre une licence

```bash
java scripts/license/LicenseTool.java genkey ~/clinitrak-keys          # une fois ; private.key reste secrète, hors git
java scripts/license/LicenseTool.java issue ~/clinitrak-keys/private.key hopital-x.license \
     LIC-2026-001 "Hôpital X" hopital-x 2026-07-01 2027-06-30 CTC CTC_PATIENTS ETHICS:2027-03-31
```

- `validUntil` : fin de licence incluse, puis **30 jours de grâce** (fonctionnement normal) et **60 jours de lecture
  seule** (les écritures sont refusées, les données restent consultables et exportables), puis les modules sont refusés.
- `MODULE:AAAA-MM-JJ` donne à un module une fin propre, sans grâce. Un sous-module (`CTC_*`) exige son parent.
- La clé publique (`public.key`) se met dans `CLINITRAK_LICENSE_PUBLIC_KEY` de l'installation. Tenez un registre des
  licences émises (client, modules, dates). Pas de révocation avant l'échéance : préférer des licences annuelles.

## Côté hôpital

1. `deploy/` : copier `.env.example` en `.env`, renseigner les secrets (l'installateur de la 6.6 les génère).
2. `CLINITRAK_DEPLOYMENT_MODE=ON_PREMISE` et la clé publique du vendeur.
3. `docker compose --env-file bundles/<bundle>.env --env-file .env up -d`.
4. Importer la licence : `POST /api/v1/license` `{"license": "<contenu du fichier>"}` (SUPER_ADMIN) ou la déposer dans
   le volume `license`. Le tenant est créé à partir de la licence. Seule la passerelle (8080) est exposée.
5. Renouveler = importer la nouvelle licence ; aucune modification de modules par l'API en installation locale (409).

Limites actuelles : aucune image n'a été construite ni lancée en conditions réelles ; pas de limite d'utilisateurs ni de
stockage appliquée ; un recul de l'horloge système n'est pas détecté ; le frontend n'est pas livré par ce compose.
