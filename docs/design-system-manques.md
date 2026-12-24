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
| `gds-select` sans entrée `required` (déjà noté) ; `gds-input` sans `type="date"` | studies/study-form, study-detail (dialogues) | Astérisque ajouté dans le texte du label des `gds-select` ; champs date remplacés par `gds-date-picker` avec conversion Date <-> `yyyy-MM-dd` |
| p-stepper / étapes d'un formulaire (indicateur d'étapes) | studies/study-form | Liste `<ol>` Tailwind (pastille numérotée + jetons brand) et panneaux affichés par `@if` selon l'étape active |
| p-timeline (déjà noté) | studies/study-detail (onglet Historique) | `<ol>` Tailwind : pastille ronde + trait vertical `bg-border` |
| Pas de stepper / assistant à étapes (p-steps) | exchange/request-wizard | Liste ordonnée Tailwind (pastilles numérotées, `bg-brand-600`/`bg-brand-50`/`border-border`, `aria-current="step"`), navigation Précédent/Suivant par `gds-button` |
| Pas de timeline verticale (p-timeline) | exchange/request-tracking | `<ol>` Tailwind : pastille `gds-icon` (jetons `accent-*-soft`) + trait vertical `bg-border` |
| `gds-option-tiles` exige un gabarit de dessin (pas de simple tuile texte sélectionnable) | exchange/request-wizard (module cible, type de demande) | Boutons Tailwind `aria-pressed` avec `border-brand-600 bg-brand-50` quand sélectionnés |
| `p-timeline` : pas de composant timeline verticale | CTC (timeline d'étude) | `<ol>` Tailwind : pastille d'icône + trait vertical `bg-border` + carte, couleurs par jetons `severity-*`/`accent-*` |
| Pas d'icône `flag`, `shield`, `euro`, `file-edit`, `building` dans le registre | CTC (tableau de bord, timeline) | `triangle-alert`, `clipboard-list`, `credit-card`, `file-text`, `building-2` |
| `gds-select` sans entrée `required` (astérisque de label) | CTC (guichet, contrats) | Pas d'astérisque sur les listes ; l'obligation reste validée par `Validators.required` |
| Icône de déverrouillage (`lock-open`) et icônes par type de fichier (PDF/Excel) absentes du registre | Pharmacie (levée d'aveugle, rapports, tableau de bord) | `lock` pour la levée d'aveugle, `file-text` pour les rapports, `table` pour l'export |
| `gds-select`, `gds-date-picker` sans entrée `required` (astérisque de label) | Pharmacie (réception de stock, dispensation) | Pas d'astérisque sur Médicament/dates ; obligation validée par `Validators.required` et message d'erreur à la sortie du champ |
| `gds-card` ne reçoit pas de bordure/anneau sémantique par classe hôte (le style est sur l'élément interne) | Pharmacie (KPI et sections d'alertes) | `<div class="rounded-card ring-2 ring-accent-red">` autour de la carte |
| `gds-file-drop` émet dès la sélection (pas de file d'attente) | Pharmacie (import CSV/XLSX de stocks) | Fichier mémorisé dans un signal, bouton « Importer » séparé |
| Timeline verticale (p-timeline) | ctc-study-detail (onglet Timeline) | `<ol>` Tailwind : pastille `gds-icon` colorée par jetons + trait vertical `bg-border` |
| Barre de progression colorée par seuil (gt-progress est monochrome, marque) | sponsor-study-dashboard (budget consommé) | `div role="progressbar"` Tailwind avec `bg-success` / `bg-warning` / `bg-danger` selon le pourcentage |
| Icône `download` / `filter-slash` absentes du registre | statistics-request-form, monitoring-plan | `x` pour « Réinitialiser » les filtres ; pas d'export dans ces écrans |
| Stepper / étapes (p-stepper) | ethics-review-form | Indicateur d'étapes `<ol>` Tailwind (pastilles `bg-brand-600`) + deux `gds-card` affichées/masquées selon le signal `activeStep` |
| Splitter (p-splitter) | correspondence-generator | `grid grid-cols-1 lg:grid-cols-5` avec deux `gds-card` |
| Vue « liste » du calendrier (FullCalendar listMonth) | meeting-calendar | `gds-event-calendar` en vue mois uniquement (sélecteur de vue masqué) ; la vue liste n'est pas reproduite |
| Icônes `play`, `send`, `download`, `file-edit`, `circle` absentes du registre | meeting-detail, correspondence-generator, annual-report-tracker | `chevron-right` (en cours), `arrow-right` (envoyer), `file-text` (PDF / générer), pastille Tailwind bordée (rappel non envoyé) |
| `gds-select` sans entrée `required` (pas d'astérisque) et `role=combobox` sans nom accessible lié au label | ethics-review-form, ethics-study-list, correspondence-generator | Attribut `required` laissé (validateur Angular) ; tests Playwright ciblent `gds-select` filtré par texte |
