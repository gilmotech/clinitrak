import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env/environment';
import { Observable, map, throwError } from 'rxjs';
import { AssignableUser, ExchangeMessage, ExchangeOpinion, OpinionVerdict, ExchangeRequest, ExchangeStatus } from '../models/exchange.model';

/**
 * Accès du personnel (CE, CTC) aux demandes d'échange déposées par les sponsors, via le gateway
 * ({@code /api/v1/exchange/internal/**}, jeton interne et en-tête {@code X-Tenant-ID} ajoutés par les intercepteurs).
 *
 * <p>Distinct de {@code ExchangeService}, qui sert le portail externe avec son jeton propre. Le serveur n'expose pas de
 * lecture d'une demande par identifiant ni de filtre : {@link #get} relit la liste du tenant.
 */
@Injectable({ providedIn: 'root' })
export class ExchangeRequestsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/v1/exchange/internal/requests`;

  /** @returns toutes les demandes du tenant, tous statuts confondus (brouillons compris) */
  list(): Observable<ExchangeRequest[]> {
    return this.http.get<ExchangeRequest[]>(this.base);
  }

  /**
   * Lit une demande (le serveur n'a pas de lecture unitaire : filtre la liste du tenant).
   *
   * @param id identifiant de la demande
   * @returns la demande, ou une erreur 404 simulée si elle n'existe pas
   */
  get(id: string): Observable<ExchangeRequest> {
    return this.list().pipe(map(all => all.find(r => r.id === id)), map(r => {
      if (!r) { throw { status: 404 }; }
      return r;
    }));
  }

  /**
   * Change le statut (409 si la transition est interdite).
   *
   * @param id demande
   * @param status nouveau statut
   * @returns la demande mise à jour
   */
  updateStatus(id: string, status: ExchangeStatus): Observable<ExchangeRequest> {
    return this.http.patch<ExchangeRequest>(`${this.base}/${id}/status`, { status });
  }

  /**
   * Lie la demande à une étude (409 si elle n'est pas acceptée).
   *
   * @param id demande
   * @param studyId identifiant de l'étude
   * @returns la demande mise à jour
   */
  linkStudy(id: string, studyId: string): Observable<ExchangeRequest> {
    if (!studyId) { return throwError(() => ({ status: 400 })); }
    return this.http.patch<ExchangeRequest>(`${this.base}/${id}/link-study`, { studyId });
  }

  /**
   * Utilisateurs internes actifs du tenant auxquels une demande peut être attribuée (200 au plus, triés).
   *
   * @param role rôle facultatif (avec ou sans préfixe ROLE_) pour restreindre la liste
   * @returns les utilisateurs attribuables
   */
  assignableUsers(role?: string): Observable<AssignableUser[]> {
    const params = role ? { role } : undefined;
    return this.http.get<AssignableUser[]>(`${environment.apiBaseUrl}/v1/users/assignable`, { params });
  }

  /**
   * Attribue (ou réattribue) la demande à un utilisateur interne actif du même établissement.
   * Erreurs : 400 utilisateur inconnu/inactif/autre établissement, 403, 404, 409 brouillon, 503.
   *
   * @param id demande
   * @param userId identifiant de l'utilisateur interne
   * @returns la demande mise à jour
   */
  assign(id: string, userId: string): Observable<ExchangeRequest> {
    return this.http.put<ExchangeRequest>(`${environment.apiBaseUrl}/v1/exchange/requests/${id}/assignee`, { userId });
  }

  /**
   * Avis officiels du comité sur une demande, chronologiques (403 pour un rôle non concerné, 404 pour un comité non concerné).
   *
   * @param id demande
   * @returns les avis
   */
  opinions(id: string): Observable<ExchangeOpinion[]> {
    return this.http.get<ExchangeOpinion[]>(`${environment.apiBaseUrl}/v1/exchange/requests/${id}/opinions`);
  }

  /**
   * Rend un avis officiel (comité d'éthique ou super administrateur ; 409 sur brouillon, acceptée ou rejetée).
   *
   * @param id demande
   * @param verdict verdict
   * @param comment commentaire obligatoire (4000 caractères au plus)
   * @returns l'avis créé
   */
  postOpinion(id: string, verdict: OpinionVerdict, comment: string): Observable<ExchangeOpinion> {
    return this.http.post<ExchangeOpinion>(`${environment.apiBaseUrl}/v1/exchange/requests/${id}/opinions`, { verdict, comment });
  }

  /** @param id demande @returns le fil de messages, chronologique */
  messages(id: string): Observable<ExchangeMessage[]> {
    return this.http.get<ExchangeMessage[]>(`${this.base}/${id}/messages`);
  }

  /**
   * Répond au demandeur (409 si la demande est en brouillon ou clôturée).
   *
   * @param id demande
   * @param content texte du message
   * @returns le message créé
   */
  sendMessage(id: string, content: string): Observable<ExchangeMessage> {
    return this.http.post<ExchangeMessage>(`${this.base}/${id}/messages`, { content });
  }
}
