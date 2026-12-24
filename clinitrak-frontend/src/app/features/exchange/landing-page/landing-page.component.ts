import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';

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
  imports: [RouterLink, CardModule, ButtonModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="min-h-screen bg-gradient-to-b from-blue-50 to-white">

      <!-- Header -->
      <header class="bg-white shadow-sm px-8 py-4 flex justify-between items-center">
        <h1 class="text-2xl font-bold text-blue-700">CliniTrak Exchange</h1>
        <div class="flex gap-3">
          <a routerLink="login" pButton label="Connexion" severity="secondary"></a>
          <a routerLink="register" pButton label="S'inscrire"></a>
        </div>
      </header>

      <!-- Hero -->
      <main class="max-w-4xl mx-auto px-8 py-16 text-center">
        <h2 class="text-4xl font-bold text-gray-900 mb-6">
          Portail de soumission clinique
        </h2>
        <p class="text-xl text-gray-600 mb-12">
          Déposez vos demandes d'étude clinique en toute sécurité.
        </p>

        <!-- Cartes avantages -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
          <p-card header="Soumission en ligne" styleClass="border border-gray-100">
            <p class="text-sm text-gray-600">
              Déposez vos dossiers directement depuis votre navigateur, sans installation logicielle.
            </p>
          </p-card>

          <p-card header="Suivi en temps réel" styleClass="border border-gray-100">
            <p class="text-sm text-gray-600">
              Suivez l'état de votre demande à chaque étape du processus d'examen.
            </p>
          </p-card>

          <p-card header="Communication sécurisée" styleClass="border border-gray-100">
            <p class="text-sm text-gray-600">
              Échangez directement avec les équipes du CTC et du Comité d'Éthique.
            </p>
          </p-card>
        </div>

        <!-- CTA -->
        <div class="mt-12 flex flex-col items-center gap-4">
          <a
            routerLink="register"
            pButton
            label="Soumettre une demande"
            icon="pi pi-arrow-right"
            iconPos="right"
            class="text-lg px-8 py-3"
          ></a>
          <p class="text-sm text-gray-500">
            Déjà inscrit ?
            <a routerLink="login" class="text-blue-600 hover:underline">Se connecter</a>
          </p>
        </div>
      </main>

      <!-- Footer -->
      <footer class="bg-gray-50 border-t border-gray-200 py-6 text-center">
        <p class="text-xs text-gray-400">
          CliniTrak Exchange — Cliniques Universitaires Saint-Luc · Bruxelles
        </p>
      </footer>
    </div>
  `,
})
export class LandingPageComponent {}
