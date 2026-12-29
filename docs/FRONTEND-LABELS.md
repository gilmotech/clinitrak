# Libellés centralisés (préparation v2 « modules modulables »)

Les écrans n'écrivent plus les noms de champs en dur : ils demandent un libellé par une **clé stable**.

- `core/labels/labels.service.ts` : `LabelService` (`t(clé)`, `register(dico)`, `setOverrides(dico)`) et le pipe `| t`.
- `core/labels/<module>.labels.ts` : dictionnaire par défaut (français) d'un module, clés `<module>.<objet>.<champ>`.
- Priorité : personnalisation de l'établissement → défaut → la clé elle-même (une clé oubliée se voit à l'écran).

```html
<label>{{ 'billing.customer.name' | t }} *</label>
```

## Personnalisation par établissement (livrée)
- **Stockage** : auth-service, table `tenant_labels` (V7) — une ligne par libellé redéfini ; pas de ligne = libellé par défaut.
- **API** : `GET /api/v1/tenants/me/labels` (tout utilisateur connecté, pour afficher les écrans), `PUT` (ADMIN_TENANT / SUPER_ADMIN, **remplacement complet** ; map vide = tout rétablir). Validation : clé `module.objet.champ` (minuscule en tête, 2 à 5 segments), texte de 1 à 80 caractères sans caractère de contrôle, 500 libellés maximum. Le serveur ne connaît pas le catalogue des clés : une clé inconnue est stockée sans effet.
- **Chargement** : après connexion et à la restauration de session (`LabelsApiService.load`), vidé à la déconnexion. Échec de chargement = libellés par défaut.
- **Écran** : Administration → « Libellés » (`/admin/labels`, administrateurs) : texte par défaut, champ de saisie, « Enregistrer », « Tout rétablir ». Seules les valeurs renseignées et différentes du défaut sont envoyées.
- Pas d'historique des modifications ni de journal d'audit dédié (l'audit générique des contrôleurs s'applique).

## État
- **Migré** : facturation (en-têtes et champs de la facture : liste, formulaire, détail, paramètres ; statuts) CTC (tableau des contrats financiers, champs du plan de facturation), pharmacie (stock, dispensation, levée d'aveugle) éthique (avis, réunions, correspondance, rapports annuels), études (formulaire, liste, fiche : contacts, patients, soumissions, changement de statut) et documents — en-têtes de tableaux et noms de champs de formulaires.
- **Non migré** : phrases d'aide, messages, boutons, titres, écran des profils d'export (termes de configuration plutôt que champs métier), admin, et le reste du CTC (hors tableau des contrats) ; dans pharmacie et éthique, les titres, boutons, filtres, badges et libellés construits en TypeScript (ex. options de listes).
- **Pour migrer un module** : créer `core/labels/<module>.labels.ts` (dictionnaire + `register<Module>Labels()`), remplacer les textes par `{{ 'clé' | t }}`, l'enregistrer dans `LabelsAdminComponent` (il propose automatiquement ses clés), ajouter le titre dans `GROUP_TITLES`. Ne jamais renommer une clé existante.

## Reste pour la v2 complète (non fait)
1. Champs ajoutables : réutiliser `custom-fields` pour les objets de facturation (quels objets ? comment les exporter ?).
2. Libellés par langue.
3. Les libellés ne modifient ni le PDF des factures, ni les e-mails, ni les colonnes d'export (côté serveur). Les mentions légales ne doivent pas être modifiables sans validation comptable.

**Limite des études** : dans la fiche d'une étude, une même clé sert à tous les endroits où le même texte apparaît (ex. « Statut » du tableau et du changement de statut). Renommer l'un renomme l'autre. Les champs configurables (`custom-fields`) gardent leurs propres libellés, définis par l'établissement.
