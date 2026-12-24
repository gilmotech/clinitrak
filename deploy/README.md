# CliniTrak — installation locale (bundles docker compose)

Ce dossier installe CliniTrak chez un hôpital : un **socle** (postgres, redis, auth, gateway, admin, notification)
plus les **modules achetés**, choisis par un bundle.

| Bundle | Modules démarrés |
|--------|------------------|
| `ethics` | socle + Comité d'Éthique (référentiel d'études local) |
| `pharmacy` | socle + Pharmacie + batch (rapport hebdomadaire des stocks) |
| `ctc` | socle + study + CTC |
| `full` | tous les modules (ctc, ethics, pharmacy, exchange, document + MinIO, batch) |

Seule la passerelle est publiée (port 8080 par défaut, `GATEWAY_PORT`). Base, Redis et services restent sur le réseau
interne. Le module `billing` a son service (profil `billing`, bundle `billing.env`).

> État de vérification : les scripts ont été contrôlés sans Docker (syntaxe, génération des secrets, masquage).
> Le démarrage réel des conteneurs, la sauvegarde, la restauration et la mise à jour n'ont **pas** encore été exécutés
> sur une machine avec Docker : faire une répétition complète avant la première livraison chez un client.

## 1. Prérequis

- Linux avec Docker Engine 24+ et le plugin `docker compose` v2 ; l'utilisateur appartient au groupe `docker`.
- 10 Go d'espace libre (variable `CLINITRAK_MIN_DISK_GB` pour modifier le seuil), port 8080 libre.
- Un outil BCrypt, au choix : `htpasswd` (paquet `apache2-utils`), ou Python 3 avec le module `bcrypt`
  (`pip install bcrypt`), ou Docker (l'image `httpd:2.4-alpine` est alors utilisée).
- Le fichier de licence signé fourni par l'éditeur et la clé publique de licence (Base64 X.509, une ligne).
- Hôpital hors ligne : l'archive d'images (`docker save`) fournie par l'éditeur, à charger avec `docker load -i`.

## 2. Installation pas à pas

```bash
cd deploy
./install.sh ethics --mode ON_PREMISE --license /chemin/clinitrak.license --public-key /chemin/cle-publique.txt
```

Options : bundle (`ethics`, `pharmacy`, `ctc`, `full`) ; `--mode SAAS|ON_PREMISE` (défaut `ON_PREMISE`) ;
`--license <fichier>` ; `--public-key <fichier|valeur>` (ou variable `CLINITRAK_LICENSE_PUBLIC_KEY`) ; `--force` ;
`--no-start` (génère le `.env` seulement).

Le script :

1. vérifie Docker et compose, le port de la passerelle et l'espace disque ;
2. génère `deploy/.env` (permissions 600) à partir de `.env.example` avec tous les secrets aléatoires : mot de passe
   base, paire Ed25519 `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` (la privée reste dans auth-service), `EXCHANGE_JWT_SECRET`, `PHARMACY_ENCRYPTION_KEY` (32 caractères), clés MinIO,
   secrets de service `BATCH_*` / `EXCHANGE_*` et leurs hash BCrypt (force 12, `$` doublés en `$$`) ;
3. **refuse d'écraser un `.env` existant** sans `--force` (avec `--force`, l'ancien est copié en `.env.bak-<date>`).
   Écraser les secrets rendrait illisibles les données chiffrées de la pharmacie et invaliderait les sessions ;
4. copie la licence dans le volume `license` (lisible et remplaçable par auth-service) ;
5. lance `docker compose --env-file bundles/<bundle>.env --env-file .env up -d` et attend la santé de la passerelle.

Les secrets ne sont jamais affichés. Conservez une copie du `.env` dans un coffre (gestionnaire de mots de passe de l'hôpital).

Vérification : `curl http://localhost:8080/actuator/health` doit répondre `UP`.
Sans licence à l'installation, importez-la ensuite avec `POST /api/v1/license` (compte SUPER_ADMIN local).

Essai à blanc sans Docker : `./install.sh ethics --dry-run /tmp/essai` écrit seulement `/tmp/essai/.env`.

## 3. Sauvegarde et restauration

```bash
./backup.sh                 # -> deploy/backups/clinitrak-backup-AAAAMMJJ-HHMMSS.tar.gz (chmod 600)
./backup.sh --dir /mnt/nas  # ou CLINITRAK_BACKUP_DIR
./restore.sh deploy/backups/clinitrak-backup-....tar.gz
```

Contenu de l'archive : `pg_dump -Fc` de chaque base `clinitrak_*`, volume MinIO (profil `document` actif), licence,
copie du `.env`, `MANIFEST` et `SHA256SUMS`. **Elle contient des secrets et des données patients** : à chiffrer et à
copier hors du serveur (planification conseillée : cron quotidien, `0 2 * * * /opt/clinitrak/deploy/backup.sh`, avec
rotation des archives par l'exploitant).

`restore.sh` vérifie les sommes SHA-256, exige de taper `RESTAURER`, arrête les services applicatifs, remplace toutes
les bases (`DROP/CREATE` puis `pg_restore`), le volume MinIO et la licence, puis redémarre et attend la passerelle.
Sur un serveur neuf, le `.env` de l'archive est restauré automatiquement ; sur une installation existante, ajoutez
`--restore-env` pour le remplacer (l'actuel est copié en `.env.bak-<date>`).

Redis (cache) n'est pas sauvegardé : il se reconstruit.

## 4. Mise à jour

```bash
./upgrade.sh 1.4.0                              # images tirées du registre
./upgrade.sh 1.4.0 --archive clinitrak-1.4.0.tar # site hors ligne (docker load)
```

1. sauvegarde préalable **obligatoire** (si elle échoue, rien n'est modifié) ;
2. les images actuelles sont conservées sous l'étiquette `pre-upgrade-<date>` ;
3. `CLINITRAK_VERSION` est changée dans `.env`, les images sont tirées ou chargées, `up -d` lance la nouvelle version
   (migrations Liquibase automatiques au démarrage) ;
4. tous les services doivent devenir sains ; sinon **retour arrière automatique** : ancien `.env`, images re-étiquetées,
   restauration du dump pris à l'étape 1, redémarrage.

La sauvegarde reste dans `deploy/backups` après une mise à jour réussie. Lisez les notes de version avant de mettre à jour :
la restauration du dump annule aussi les données saisies pendant la tentative échouée.

## 5. Rotation des secrets

Faites d'abord `./backup.sh`. Modifiez ensuite la valeur dans `deploy/.env` (jamais dans git) puis appliquez avec
`docker compose --env-file bundles/<bundle>.env --env-file .env up -d`.

| Secret | Effet et procédure |
|--------|--------------------|
| `JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY` | Nouvelle paire : `openssl genpkey -algorithm ed25519 -outform DER \| base64 -w0` (privée) et `openssl pkey -inform DER -pubout -outform DER \| base64 -w0` (publique), à remplacer ensemble puis redémarrer tous les services. Toutes les sessions sont invalidées (reconnexion). |
| `EXCHANGE_JWT_SECRET` | Idem pour le portail externe (≥ 32 caractères). |
| `BATCH_CLIENT_SECRET` / `EXCHANGE_CLIENT_SECRET` | Changer le secret **et** son `*_HASH` (BCrypt force 12, `$` doublés en `$$`) ; auth et le service concerné sont recréés. |
| `DB_PASSWORD` | Changer aussi le mot de passe dans la base : `docker compose ... exec postgres psql -U clinitrak -d postgres -c "ALTER USER clinitrak PASSWORD '...'"`, puis le `.env`, puis `up -d`. |
| `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` | Les variables initialisent MinIO au premier démarrage seulement : changer les identifiants dans MinIO d'abord, puis le `.env`. |
| `PHARMACY_ENCRYPTION_KEY` | **Ne pas changer** sans procédure de rechiffrement des données : les données existantes deviendraient illisibles. Conservez-la dans la sauvegarde du `.env`. |

Après rotation, refaites une sauvegarde (elle embarque le `.env`).

## 6. Bundle de support

```bash
./support-bundle.sh [--tail 5000]   # -> deploy/support/clinitrak-support-AAAAMMJJ-HHMMSS.tar.gz
```

Contenu : `resume.txt` (date, bundle, version, mode, hôte, présence de licence oui/non), `compose-ps.txt`, `images.txt`,
versions Docker, espace disque, configuration (`config/env.masque`, bundle, compose résolu), santé de la passerelle et
journaux de chaque service (2000 dernières lignes par défaut).

Masquage : la valeur de toute variable dont le nom contient `SECRET`, `PASSWORD`, `KEY`, `HASH` ou `TOKEN` est
remplacée par `***MASQUE***` (y compris `CLINITRAK_LICENSE_PUBLIC_KEY` et les clés MinIO). Dans les journaux sont aussi
masqués les jetons JWT, les en-têtes `Bearer`, les paires `secret=...` et les adresses e-mail.

Jamais inclus : fichier de licence, dump ou contenu de base de données, documents MinIO, `docker inspect` (qui expose
les variables d'environnement). Les journaux applicatifs ne devraient pas contenir de données patients ; relisez-les
néanmoins avant de les transmettre, le filtrage étant fondé sur des motifs.

## 7. Fichiers

| Fichier | Rôle |
|---------|------|
| `docker-compose.yml`, `bundles/*.env`, `.env.example` | Définition des services et des bundles |
| `check-bundles.py` | Contrôle statique des bundles (sans Docker) |
| `install.sh`, `backup.sh`, `restore.sh`, `upgrade.sh`, `support-bundle.sh` | Installation et exploitation |
| `lib.sh` | Fonctions communes (ne pas exécuter) |

Ne jamais committer `deploy/.env`, `deploy/.env.bak-*`, `deploy/.env.pre-upgrade-*`, `deploy/backups/`, `deploy/support/`.
