import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/**
 * Hub « Personnalisation » : un seul endroit pour adapter CliniTrak à l’établissement — onglet Libellés (renommer les textes des
 * écrans) et onglet Champs (ajouter des champs aux objets). Chaque onglet est une route enfant.
 */
@Component({
  selector: 'app-personalization',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="tw-px-6 tw-pt-6">
      <h1 class="tw-text-2xl tw-font-bold tw-text-gray-900">Personnalisation</h1>
      <nav class="tw-flex tw-gap-4 tw-border-b tw-mt-3" aria-label="Personnalisation">
        <a routerLink="labels" routerLinkActive="tw-border-b-2 tw-border-blue-600 tw-text-blue-700" class="tw-py-2 tw-text-sm tw-font-medium">Libellés</a>
        <a routerLink="fields" routerLinkActive="tw-border-b-2 tw-border-blue-600 tw-text-blue-700" class="tw-py-2 tw-text-sm tw-font-medium">Champs configurables</a>
      </nav>
    </div>
    <router-outlet />
  `,
})
export class PersonalizationComponent {}
