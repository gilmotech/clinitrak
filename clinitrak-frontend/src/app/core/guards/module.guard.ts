import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { hasModule, isAuthenticated } from '../store/auth.store';

/**
 * Guard fonctionnel qui vérifie que le module vendable de la route est effectif pour le tenant.
 *
 * <p>Le code du module est lu dans {@code data.module} ; sans cette donnée, la route est ouverte.
 * Le gateway reste l'autorité (403 `module-not-licensed`) : ce guard évite seulement
 * d'afficher un écran voué à l'échec.
 *
 * Usage :
 * ```ts
 * { path: 'billing', canActivate: [moduleGuard, roleGuard], data: { module: ModuleCode.BILLING } }
 * ```
 */
export const moduleGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const router = inject(Router);

  if (!isAuthenticated()) {
    return router.createUrlTree(['/auth/login']);
  }

  const required: string | undefined = route.data?.['module'];
  if (!required || hasModule(required)) {
    return true;
  }
  return router.createUrlTree(['/forbidden'], { queryParams: { module: required } });
};
