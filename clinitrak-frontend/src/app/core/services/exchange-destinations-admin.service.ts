import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { Observable } from 'rxjs';
import { ExchangeDestinationAdmin, ExchangeDestinationCreate, ExchangeDestinationUpdate } from '../models/exchange.model';

/**
 * Administration des entités destinataires des demandes d'échange (ADMIN_TENANT, SUPER_ADMIN), via le gateway
 * ({@code /api/v1/exchange/admin/destinations}, jeton interne et {@code X-Tenant-ID} ajoutés par les intercepteurs).
 */
@Injectable({ providedIn: 'root' })
export class ExchangeDestinationsAdminService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/v1/exchange/admin/destinations`;

  /** @returns toutes les entités du tenant, actives ou non */
  list(): Observable<ExchangeDestinationAdmin[]> {
    return this.http.get<ExchangeDestinationAdmin[]>(this.base);
  }

  /**
   * Crée une entité (409 si le code existe, 400 si un rôle est refusé).
   *
   * @param body code, libellé, description, rôles destinataires, ordre, activation
   * @returns l'entité créée
   */
  create(body: ExchangeDestinationCreate): Observable<ExchangeDestinationAdmin> {
    return this.http.post<ExchangeDestinationAdmin>(this.base, body);
  }

  /**
   * Modifie une entité (le code est immuable ; 409 si on désactive CTC).
   *
   * @param id identifiant
   * @param body nouvelles valeurs
   * @returns l'entité mise à jour
   */
  update(id: string, body: ExchangeDestinationUpdate): Observable<ExchangeDestinationAdmin> {
    return this.http.put<ExchangeDestinationAdmin>(`${this.base}/${id}`, body);
  }
}
