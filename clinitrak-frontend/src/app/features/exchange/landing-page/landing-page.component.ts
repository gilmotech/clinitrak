import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { GdsButton, GdsCard, GdsIcon } from '@gilmotech/design-system';

/**
 * Page d'accueil publique du portail Exchange.
 *
 * <p>Présente les avantages du portail de soumission clinique et invite
 * les utilisateurs externes à s'inscrire ou se connecter.
 * Layout autonome (pas de sidebar ni topbar interne).
 */
@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [RouterLink, GdsButton, GdsCard, GdsIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="min-h-screen bg-canvas">

      <!-- Header -->
      <header class="flex items-center justify-between border-b border-border bg-surface px-8 py-4">
        <h1 class="m-0 text-2xl font-bold text-brand-700">CliniTrak Exchange</h1>
        <div class="flex gap-3">
          <a routerLink="login" class="no-underline"><gds-button variant="secondary">Connexion</gds-button></a>
          <a routerLink="register" class="no-underline"><gds-button>S'inscrire</gds-button></a>
        </div>
      </header>

      <!-- Hero -->
      <main class="mx-auto max-w-4xl px-8 py-16 text-center">
        <h2 class="m-0 mb-6 text-4xl font-bold text-ink">Portail de soumission clinique</h2>
        <p class="m-0 mb-12 text-xl text-ink-soft">
          Déposez vos demandes d'étude clinique en toute sécurité.
        </p>

        <!-- Cartes avantages -->
        <div class="grid grid-cols-1 gap-8 text-left md:grid-cols-3">
          <gds-card variant="outlined">
            <h3 class="m-0 mb-2 text-lg font-semibold text-ink">Soumission en ligne</h3>
            <p class="m-0 text-sm text-ink-soft">
              Déposez vos dossiers directement depuis votre navigateur, sans installation logicielle.
            </p>
          </gds-card>

          <gds-card variant="outlined">
            <h3 class="m-0 mb-2 text-lg font-semibold text-ink">Suivi en temps réel</h3>
            <p class="m-0 text-sm text-ink-soft">
              Suivez l'état de votre demande à chaque étape du processus d'examen.
            </p>
          </gds-card>

          <gds-card variant="outlined">
            <h3 class="m-0 mb-2 text-lg font-semibold text-ink">Communication sécurisée</h3>
            <p class="m-0 text-sm text-ink-soft">
              Échangez directement avec les équipes du CTC et du Comité d'Éthique.
            </p>
          </gds-card>
        </div>

        <!-- CTA -->
        <div class="mt-12 flex flex-col items-center gap-4">
          <a routerLink="register" class="no-underline">
            <gds-button size="lg">
              Soumettre une demande
              <gds-icon gdsIconTrailing name="arrow-right" [size]="18" />
            </gds-button>
          </a>
          <p class="m-0 text-sm text-ink-soft">
            Déjà inscrit ?
            <a routerLink="login" class="text-brand-700 hover:underline">Se connecter</a>
          </p>
        </div>
      </main>

      <!-- Footer -->
      <footer class="border-t border-border bg-muted py-6 text-center">
        <p class="m-0 text-xs text-ink-faint">
          CliniTrak Exchange — Cliniques Universitaires Saint-Luc · Bruxelles
        </p>
      </footer>
    </div>
  `,
})
export class LandingPageComponent {}
