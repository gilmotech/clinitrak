import { HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { isAuthenticated } from '../store/auth.store';

/**
 * Intercepteur HTTP fonctionnel qui ajoute automatiquement le JWT Bearer token
 * à chaque requête sortante vers l'API.
 *
 * <p>En cas de réponse 401, tente un refresh automatique du token (une seule fois)
 * avant de répercuter l'erreur.
 *
 * <p>Une requête qui porte déjà un en-tête {@code Authorization} (le portail externe Exchange pose son propre jeton) et les
 * appels publics d'authentification du portail ({@code /exchange/auth/**}) ne sont jamais modifiés : ni jeton interne ajouté,
 * ni refresh ou déconnexion interne sur un 401. Une session interne et une session externe peuvent ainsi coexister.
 *
 * @param req requête HTTP entrante
 * @param next handler suivant dans la chaîne
 * @returns Observable de la réponse HTTP
 */
export const authInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn
) => {
  const authService = inject(AuthService);

  const token = authService.getStoredAccessToken();

  if (!token || !isAuthenticated() || isManagedElsewhere(req)) {
    return next(req);
  }

  const authReq = addBearerToken(req, token);

  return next(authReq).pipe(
    catchError(error => {
      if (error.status === 401) {
        // Tente un refresh silencieux puis rejoue la requête originale
        return authService.refreshToken().pipe(
          switchMap(tokens => {
            const retryReq = addBearerToken(req, tokens.accessToken);
            return next(retryReq);
          }),
          catchError(refreshError => {
            authService.logout();
            return throwError(() => refreshError);
          })
        );
      }
      return throwError(() => error);
    })
  );
};

/** Ajoute le header Authorization: Bearer <token> à la requête. */
function addBearerToken(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({
    setHeaders: { Authorization: `Bearer ${token}` },
  });
}

/** Chemin des appels publics d'authentification du portail externe (login, inscription, vérification). */
const PORTAL_AUTH_PATH = '/v1/exchange/auth/';

/**
 * @param req requête sortante
 * @returns vrai si la requête gère elle-même son authentification (en-tête {@code Authorization} déjà posé) ou relève de
 *          l'authentification publique du portail externe
 */
function isManagedElsewhere(req: HttpRequest<unknown>): boolean {
  return req.headers.has('Authorization') || req.url.includes(PORTAL_AUTH_PATH);
}
