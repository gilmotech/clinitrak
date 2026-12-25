# Libellés centralisés (préparation v2 « modules modulables »)

Les écrans n'écrivent plus les noms de champs en dur : ils demandent un libellé par une **clé stable**.

- `core/labels/labels.service.ts` : `LabelService` (`t(clé)`, `register(dico)`, `setOverrides(dico)`) et le pipe `| t`.
- `core/labels/<module>.labels.ts` : dictionnaire par défaut (français) d'un module, clés `<module>.<objet>.<champ>`.
- Priorité : personnalisation de l'établissement → défaut → la clé elle-même (une clé oubliée se voit à l'écran).

```html
<label>{{ 'billing.customer.name' | t }} *</label>
```

## État (v1)
- **Migré** : en-têtes et libellés de champs de la facture (liste, formulaire, détail, paramètres) et les statuts.
- **Non migré** : phrases d'aide, messages d'erreur/succès, boutons, titres, écran des profils d'export, autres modules (CTC, pharmacie, éthique, études).
- **Aucun réglage ni API** : `setOverrides` n'est appelé nulle part. Rien n'est stocké côté serveur.

## Pour la v2 (non fait)
1. Stocker les libellés personnalisés par tenant (auth-service, qui possède déjà la configuration du tenant) et les charger après connexion → `setOverrides`.
2. Écran d'administration de renommage (clé, défaut, libellé personnalisé).
3. Champs ajoutables : réutiliser le module `custom-fields` (déjà utilisé par les études CTC) pour les objets de facturation ; il faut décider quels objets (facture, ligne, contrat) et comment les exporter (colonnes d'export, PDF).
4. Migrer progressivement les autres écrans et modules, une clé par champ ; ne jamais renommer une clé existante.
5. Langues : le même mécanisme peut porter une traduction (défaut par langue).

Limites à connaître : un libellé renommé n'affecte ni le PDF des factures, ni les e-mails, ni les colonnes d'export (côté serveur) ; les mentions légales ne doivent pas être rendues modifiables sans validation comptable.
