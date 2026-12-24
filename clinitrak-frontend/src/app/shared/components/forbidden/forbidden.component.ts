import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';

/**
 * Page d'acces refuse (403).
 *
 * <p>Affichee lorsqu'un utilisateur tente d'acceder
 * a une ressource pour laquelle il n'a pas les droits.
 */
@Component({
  selector: 'app-forbidden',
  standalone: true,
  imports: [RouterLink, ButtonModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex flex-col items-center justify-center min-h-screen bg-gray-50 text-center px-4">
      <div class="bg-red-100 rounded-full w-20 h-20 flex items-center justify-center mb-6">
        <i class="pi pi-lock text-4xl text-red-500"></i>
      </div>
      <h1 class="text-4xl font-bold text-gray-800 mb-2">403</h1>
      <h2 class="text-xl font-semibold text-gray-600 mb-4">Acces refuse</h2>
      <p class="text-sm text-gray-500 mb-8 max-w-md">
        Vous n'avez pas les permissions necessaires pour acceder a cette page.
        Contactez votre administrateur si vous pensez qu'il s'agit d'une erreur.
      </p>
      <p-button
        label="Retour au tableau de bord"
        icon="pi pi-home"
        routerLink="/dashboard"
      />
    </div>
  `,
})
export class ForbiddenComponent {}
