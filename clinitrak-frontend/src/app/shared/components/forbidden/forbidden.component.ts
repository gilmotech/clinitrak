import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GdsButton, GdsIcon } from '@gilmotech/design-system';

/**
 * Page d'accès refusé (403).
 *
 * <p>Affichée lorsqu'un utilisateur tente d'accéder
 * à une ressource pour laquelle il n'a pas les droits.
 */
@Component({
  selector: 'app-forbidden',
  standalone: true,
  imports: [RouterLink, GdsButton, GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <main class="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-center">
      <div class="mb-6 flex size-20 items-center justify-center rounded-full bg-accent-red-soft text-accent-red">
        <gds-icon name="lock" [size]="40" aria-hidden="true" />
      </div>
      <h1 class="m-0 mb-2 text-4xl font-bold text-ink">403</h1>
      <h2 class="m-0 mb-4 text-xl font-semibold text-ink-soft">Accès refusé</h2>
      <p class="mb-8 max-w-md text-sm text-ink-soft">
        Vous n'avez pas les permissions nécessaires pour accéder à cette page.
        Contactez votre administrateur si vous pensez qu'il s'agit d'une erreur.
      </p>
      <a routerLink="/dashboard" class="no-underline">
        <gds-button variant="primary">
          <gds-icon gdsIconLeading name="home" [size]="18" />
          Retour au tableau de bord
        </gds-button>
      </a>
    </main>
  `,
})
export class ForbiddenComponent {}
