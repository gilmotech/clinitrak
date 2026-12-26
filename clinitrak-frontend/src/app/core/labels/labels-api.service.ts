import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { Observable, tap } from 'rxjs';
import { LabelService } from './labels.service';

/** Accès à l'API des libellés personnalisés du tenant (auth-service) ; les applique au {@link LabelService}. */
@Injectable({ providedIn: 'root' })
export class LabelsApiService {
  private readonly http = inject(HttpClient);
  private readonly labels = inject(LabelService);
  private readonly URL = `${environment.apiBaseUrl}/v1/tenants/me/labels`;

  /** Charge les libellés du tenant après connexion. Échec silencieux : les libellés par défaut restent affichés. */
  load(): void {
    this.http.get<Record<string, string>>(this.URL).subscribe({
      next: l => this.labels.setOverrides(l),
      error: () => this.labels.setOverrides({}),
    });
  }

  /** Revient aux libellés par défaut (déconnexion : ne pas laisser ceux d'un autre établissement). */
  clear(): void {
    this.labels.setOverrides({});
  }

  /**
   * Remplace toutes les personnalisations du tenant (administrateur) et les applique tout de suite.
   *
   * @param overrides clé → texte ; vide = tout rétablir
   * @returns les libellés enregistrés
   */
  save(overrides: Record<string, string>): Observable<Record<string, string>> {
    return this.http.put<Record<string, string>>(this.URL, { labels: overrides }).pipe(tap(l => this.labels.setOverrides(l)));
  }
}
