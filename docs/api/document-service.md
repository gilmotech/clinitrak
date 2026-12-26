# Document Service API

GED : stockage MinIO (un bucket, clés `tenant/étude|global/type/uuid.ext`), versions, génération de PDF.
Préfixe `/api/v1/documents` ; module vendable `DOCUMENT` (contrôlé au gateway).

| Méthode | Chemin | Rôle | Effet |
|---|---|---|---|
| POST | `/upload` (multipart `file` + `metadata` JSON) | authentifié | 201. Métadonnées : `moduleSource`, `documentType` obligatoires, `studyId`, `description` |
| GET | `/{id}/download` (alias `/download-url`) | authentifié | URL présignée valable 15 min |
| GET | `/` | authentifié | Liste paginée (`studyId`, `type`, `page`, `size` ≤ 100) |
| GET | `/{id}/versions` | authentifié | Série complète, de la plus ancienne à la plus récente |
| POST | `/generate-pdf` | authentifié | PDF depuis un modèle `templates/pdf/<nom>.html` |
| DELETE | `/{id}` | SUPER_ADMIN, ADMIN_TENANT, CE_COORDINATOR, CTC_PM | Suppression **logique** |

## Règles (audit)

- **Isolation par tenant** (faille corrigée) : le service n'avait aucune notion de tenant, tout utilisateur
  authentifié pouvait lister, télécharger et supprimer les documents de n'importe quel établissement. Le tenant est
  maintenant celui du **claim `tenantId` du JWT** (jamais un en-tête) ; un jeton sans ce claim reçoit 403 ; un
  document d'un autre tenant répond 404, comme s'il n'existait pas.
- **Migration `V2__tenant_isolation.sql`** : colonne `tenant_id`. **Les documents existants restent à `NULL` et
  deviennent invisibles** tant qu'on ne les rattache pas : `UPDATE documents SET tenant_id = '<uuid>' WHERE tenant_id IS NULL;`
  (non automatique : deviner le tenant exposerait des documents au mauvais établissement). Les anciennes clés MinIO
  (sans préfixe tenant) restent valides, elles sont stockées dans la ligne.
- **Versions** : racine = premier fichier d'une série (même étude, module, type, nom d'origine) ; les suivantes y sont
  rattachées et numérotées 2, 3… L'ancien chaînage (chaque version rattachée à la précédente) rendait l'historique
  incomplet au-delà de deux versions ; la lecture gère les deux formes. Deux envois simultanés du même fichier peuvent
  encore recevoir le même numéro (pas de contrainte d'unicité).
- **Suppression logique seulement** : l'objet MinIO est conservé (documents de recherche soumis à conservation). La
  purge physique est à décider ; l'ancien code supprimait l'objet, rendant la suppression irréversible.
- **Entrées nettoyées** : nom d'origine sans chemin ni caractères de contrôle, extension alphanumérique ≤ 10 (avant, un
  nom contenant `/` pouvait écrire hors du préfixe de l'étude), fichier vide refusé, métadonnées validées (400, avant
  500), modèle de PDF limité à `[a-z0-9-]` et existant, `studyId`/`moduleSource` invalides → 400.
- Un rôle insuffisant renvoie **403** (avant : 500).

## Limites connues

- Pas de liste blanche de types de fichiers ni d'analyse antivirus ; le type MIME vient du client.
- Tout utilisateur authentifié d'un tenant voit tous les documents du tenant : pas de droits par étude ni par
  module d'origine (un externe `ROLE_EXTERNAL` y compris). Décision métier à prendre.
- Le download n'est pas tracé au-delà de l'audit générique ; les URL présignées ne sont pas révocables (15 min).
- Ethics référence des documents par identifiant sans vérifier leur existence (ni leur tenant) à l'enregistrement.
