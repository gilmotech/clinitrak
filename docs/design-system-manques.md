# Manques du design system Gilmotech (0.7.0)

Composants ou fonctions absents de `@gilmotech/design-system` rencontrés pendant la refonte de `clinitrak-frontend`.
Pour chacun : écran concerné et contournement provisoire. Le dépôt du design system n'est jamais modifié.

| Manque | Écran(s) concerné(s) | Contournement provisoire |
| --- | --- | --- |
| Emplacement d'actions dans `GtAppShell` (la topbar n'accepte aucun contenu projeté) | Layout principal (tenant switcher, notifications) | `gds-shell` + `gds-topbar` + `gds-sidebar` utilisés directement dans `MainLayoutComponent` |
| Popover à contenu libre (type OverlayPanel) ; `gds-menu` ne porte que des actions | Panneau de notifications | `gds-drawer` (tiroir latéral) |
