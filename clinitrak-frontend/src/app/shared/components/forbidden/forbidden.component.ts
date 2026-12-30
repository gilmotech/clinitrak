import { Component, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { inject } from '@angular/core';
import { MODULE_LABEL } from '../../../core/models/module-labels';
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
      @if (moduleLabel(); as label) {
        <p class="mb-8 max-w-md text-sm text-ink-soft" data-testid="module-message">
          Le module « {{ label }} » n'est pas inclus dans l'abonnement de votre établissement.
          Contactez votre administrateur pour l'activer.
        </p>
      } @else {
        <p class="mb-8 max-w-md text-sm text-ink-soft">
          Vous n'avez pas les permissions nécessaires pour accéder à cette page.
          Contactez votre administrateur si vous pensez qu'il s'agit d'une erreur.
        </p>
      }
      <a routerLink="/dashboard" class="no-underline">
        <gds-button variant="primary">
          <gds-icon gdsIconLeading name="home" [size]="18" />
          Retour au tableau de bord
        </gds-button>
      </a>
    </main>
  `,
})
export class ForbiddenComponent {
  private readonly route = inject(ActivatedRoute);

  /** Libellé du module refusé (paramètre `module` posé par le moduleGuard), absent pour un refus de rôle. */
  protected moduleLabel(): string | null {
    const code = this.route.snapshot.queryParamMap.get('module');
    return code ? (MODULE_LABEL[code] ?? code) : null;
  }
}
