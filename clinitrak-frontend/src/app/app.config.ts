import { ApplicationConfig, LOCALE_ID, inject, provideAppInitializer } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { tenantInterceptor } from './core/interceptors/tenant.interceptor';
import { provideGilmotech } from '@gilmotech/design-system/app';
import { AuthService } from './core/services/auth.service';
import { provideCustomObjectTypes } from './core/custom-fields/custom-object-types';
import { EXCHANGE_CUSTOM_OBJECTS } from './features/exchange/exchange.custom-objects';
import { STUDY_CUSTOM_OBJECTS } from './features/studies/studies.custom-objects';
import { ETHICS_CUSTOM_OBJECTS } from './features/ethics/ethics.custom-objects';
import { PHARMACY_CUSTOM_OBJECTS } from './features/pharmacy/pharmacy.custom-objects';
import { CTC_CUSTOM_OBJECTS } from './features/ctc/ctc.custom-objects';
import { BILLING_CUSTOM_OBJECTS } from './features/billing/billing.custom-objects';
import { DOCUMENTS_CUSTOM_OBJECTS } from './features/documents/documents.custom-objects';

registerLocaleData(localeFr);

/**
 * Configuration principale de l'application Angular 20.
 *
 * <p>Utilise la nouvelle API {@code ApplicationConfig} (standalone, sans NgModule).
 * Les intercepteurs sont déclarés comme fonctions (functional interceptors).
 */
export const appConfig: ApplicationConfig = {
  providers: [
    // Router avec title strategy activée
    provideRouter(
      routes,
      withComponentInputBinding(),
      withRouterConfig({ paramsInheritanceStrategy: 'always' })
    ),

    // HttpClient avec intercepteurs fonctionnels (ordre important : tenant → auth)
    provideHttpClient(withXhr(), 
      withInterceptors([tenantInterceptor, authInterceptor])
    ),

    // Animations (encore requises par PrimeNG jusqu'à son retrait)
    provideAnimationsAsync(),

    // Dates, nombres et devises en français (pipes date/number/currency)
    { provide: LOCALE_ID, useValue: 'fr' },

    // Design system Gilmotech : textes en français, thème clair/sombre dès le premier écran
    provideGilmotech({ language: 'fr' }),

    // Types d'objets à champs configurables
    provideCustomObjectTypes(
      ...STUDY_CUSTOM_OBJECTS, ...ETHICS_CUSTOM_OBJECTS, ...PHARMACY_CUSTOM_OBJECTS, ...CTC_CUSTOM_OBJECTS,
      ...BILLING_CUSTOM_OBJECTS, ...DOCUMENTS_CUSTOM_OBJECTS, ...EXCHANGE_CUSTOM_OBJECTS,
    ),

    // Initialisation : restauration de la session depuis localStorage
    provideAppInitializer(() => {
      const authService = inject(AuthService);
      authService.initFromStorage();
    }),
  ],
};
