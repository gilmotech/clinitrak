# Manques du design system Gilmotech (0.7.0)

Composants ou fonctions absents de `@gilmotech/design-system` rencontrés pendant la refonte de `clinitrak-frontend`.
Pour chacun : écran concerné et contournement provisoire. Le dépôt du design system n'est jamais modifié.

| Manque | Écran(s) concerné(s) | Contournement provisoire |
| --- | --- | --- |
| Emplacement d'actions dans `GtAppShell` (la topbar n'accepte aucun contenu projeté) | Layout principal (tenant switcher, notifications) | `gds-shell` + `gds-topbar` + `gds-sidebar` utilisés directement dans `MainLayoutComponent` |
| Popover à contenu libre (type OverlayPanel) ; `gds-menu` ne porte que des actions | Panneau de notifications | `gds-drawer` (tiroir latéral) |
| p-pickList (listes source/cible avec transfert) | admin/user-management | Deux listes bordées de `gds-checkbox` + deux `gds-button iconOnly` (attribuer / retirer), signaux `availableRoles`/`assignedRoles` conservés |
| p-knob (jauge circulaire de santé) | admin/system-dashboard | `gds-score variant="ring"` avec libellés de paliers francisés |
| Variantes de sévérité PrimeNG (`PrimeNGSeverity`, `TENANT_STATUS_SEVERITY`, `SUBSCRIPTION_SEVERITY`) dans `core/models/admin.model.ts` (fichier partagé) | admin/tenant-list, audit-log-viewer | Tables locales statut/abonnement/action -> `GdsBadgeVariant` dans les composants ; le modèle devrait être nettoyé par le coordinateur |
| gds-progress coloré (barre de progression avec couleur sémantique) | admin/system-dashboard | `gt-progress` (couleur marque) + `gds-badge` UP/DOWN porte le sens |
| Timeline verticale (type `p-timeline`) | Tableau de bord (échéances cliniques) | `<ol>` Tailwind : pastille ronde `gds-icon` + trait vertical `bg-border` |
| Palette d'accent limitée à 5 teintes (blue, green, amber, red, indigo) : pas de cyan/orange/gris coloré pour distinguer 8 modules | Tableau de bord (cartes modules) | Teintes mappées sur les accents disponibles, `brand` et `neutral` (`text-ink-soft` sur `bg-muted`) pour les modules restants |
| `gds-kpi` n'accepte pas de teinte d'icône ni de pied de carte libre | Tableau de bord (KPI) | Texte secondaire passé par l'entrée `hint` ; icône à la teinte par défaut |
| Icône de téléchargement (`download`) absente du registre ; pas d'icônes par type de fichier (pdf/word/excel) | Documents (liste) | `upload` pour télécharger, `file-text` / `image` selon le MIME |
| `gds-table` lazy : pas d'input pour remettre la page courante à 0 quand les filtres externes changent (le paginateur garde sa page affichée) | Documents (liste) | Les filtres rechargent la page 0 côté données ; l'indicateur de page peut rester décalé |
| `gds-file-drop` émet les fichiers dès la sélection (pas de file d'attente avec bouton « Envoyer ») | Documents (dépôt) | Fichier mémorisé dans un signal, bouton « Déposer » dans le pied de `gds-modal` |
| `gds-select` et `gt-password-field` sans entrée `required` (astérisque de label) | auth/exchange (inscription, connexion) | Pas d'astérisque sur « Rôle » et « Mot de passe » ; l'obligation reste validée (`Validators.required`) et signalée par le message d'erreur |
| `gt-auth-card` sans emplacement logo/pied de carte ni mise en page à deux panneaux | auth/login | Logo « CT » et pied de page projetés dans le contenu de la carte (Tailwind + jetons) ; le panneau de branding split-screen est abandonné |
