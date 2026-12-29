import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { environment } from '@env/environment';
import { Observable, tap } from 'rxjs';

/** Liens externes configurés pour l'établissement. */
export interface TenantLinks {
  /** Adresse de DataCollect, ou null si aucune n'est renseignée. */
  dataCollectUrl: string | null;
}

/**
 * Liens externes de l'établissement ({@code /api/v1/tenant/links}) : lecture pour tout utilisateur authentifié, écriture
 * réservée à ADMIN_TENANT et SUPER_ADMIN. La valeur est mise en cache dans un signal que le menu lit ; un échec de lecture
 * laisse simplement le lien absent.
 */
@Injectable({ providedIn: 'root' })
export class TenantLinksService {
  private readonly http = inject(HttpClient);
  private readonly api = `${environment.apiBaseUrl}/v1/tenant/links`;

  /** Adresse de DataCollect en cache (null = aucun lien). */
  readonly dataCollectUrl = signal<string | null>(null);

  /**
   * Charge les liens ; en cas d'échec, le menu reste intact et le lien absent.
   *
   * @param onLoaded rappel facultatif avec l'adresse chargée
   */
  load(onLoaded?: (url: string | null) => void): void {
    this.http.get<TenantLinks>(this.api).subscribe({
      next: l => { this.dataCollectUrl.set(l?.dataCollectUrl || null); onLoaded?.(this.dataCollectUrl()); },
      error: () => this.dataCollectUrl.set(null),
    });
  }

  /**
   * Enregistre l'adresse de DataCollect (null ou vide pour l'effacer) et met le menu à jour immédiatement.
   * Erreur 400 (ProblemDetail) si l'adresse est refusée.
   *
   * @param url nouvelle adresse
   * @returns les liens enregistrés
   */
  saveDataCollectUrl(url: string | null): Observable<TenantLinks> {
    return this.http.put<TenantLinks>(this.api, { dataCollectUrl: url?.trim() || null }).pipe(
      tap(l => this.dataCollectUrl.set(l?.dataCollectUrl || null)));
  }
}
