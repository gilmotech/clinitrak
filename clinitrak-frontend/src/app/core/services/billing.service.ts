import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BillingSettings,
  CreditNoteRequest,
  Invoice,
  InvoiceFromContractRequest,
  InvoiceRequest,
  InvoiceStatus,
  Page,
  ExportColumnInfo,
  ExportDelivery,
  ExportDestination,
  ExportDestinationRequest,
  ExportProfile,
  ExportSchedule,
} from '../models/billing.model';

/**
 * Service Angular du module Facturation (billing-service via la gateway).
 *
 * <p>Les montants sont toujours calculés côté serveur : ce service n'envoie que des quantités, prix et taux.
 */
@Injectable({ providedIn: 'root' })
export class BillingService {

  private readonly http = inject(HttpClient);

  /** URL de base des factures. */
  private readonly API = `${environment.apiBaseUrl}/v1/billing/invoices`;
  private readonly SCHEDULES = `${environment.apiBaseUrl}/v1/billing/export-schedules`;
  private readonly DESTINATIONS = `${environment.apiBaseUrl}/v1/billing/export-destinations`;
  private readonly PROFILES = `${environment.apiBaseUrl}/v1/billing/export-profiles`;

  /**
   * Recherche paginée des factures du tenant.
   *
   * @param page   numéro de page (à partir de 0)
   * @param size   taille de page (100 maximum)
   * @param status filtre de statut facultatif
   * @param studyId filtre d'étude facultatif
   * @returns la page de factures
   */
  search(page: number, size: number, status?: InvoiceStatus | null, studyId?: string | null): Observable<Page<Invoice>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status) {
      params = params.set('status', status);
    }
    if (studyId) {
      params = params.set('studyId', studyId);
    }
    return this.http.get<Page<Invoice>>(this.API, { params });
  }

  /** @returns le nombre de factures émises en retard */
  overdueCount(): Observable<{ overdue: number }> {
    return this.http.get<{ overdue: number }>(`${this.API}/overdue-count`);
  }

  /** @param id identifiant @returns la facture */
  get(id: string): Observable<Invoice> {
    return this.http.get<Invoice>(`${this.API}/${id}`);
  }

  /** @param request contenu @returns le brouillon créé */
  create(request: InvoiceRequest): Observable<Invoice> {
    return this.http.post<Invoice>(this.API, request);
  }

  /** @param request contrat source et paramètres @returns le brouillon de l'échéance suivante */
  createFromContract(request: InvoiceFromContractRequest): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.API}/from-contract`, request);
  }

  /** @param id facture émise ou payée @param request motif et lignes éventuelles @returns le brouillon de note de crédit */
  createCreditNote(id: string, request: CreditNoteRequest): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.API}/${id}/credit-notes`, request);
  }

  /** @returns les paramètres du vendeur, ou null s'ils ne sont pas encore renseignés (204) */
  getSettings(): Observable<BillingSettings | null> {
    return this.http.get<BillingSettings | null>(`${environment.apiBaseUrl}/v1/billing/settings`);
  }

  /** @param settings nouvelles valeurs @returns les paramètres enregistrés */
  saveSettings(settings: BillingSettings): Observable<BillingSettings> {
    return this.http.put<BillingSettings>(`${environment.apiBaseUrl}/v1/billing/settings`, settings);
  }

  /** @returns formats d'export comptable disponibles (ex. csv, json) */
  exportFormats(): Observable<string[]> {
    return this.http.get<string[]>(`${this.API}/exports`);
  }

  /** @returns colonnes exportables */
  exportColumns(): Observable<ExportColumnInfo[]> {
    return this.http.get<ExportColumnInfo[]>(`${this.PROFILES}/columns`);
  }

  /** @returns profils d'export de l'établissement */
  exportProfiles(): Observable<ExportProfile[]> {
    return this.http.get<ExportProfile[]>(`${this.PROFILES}`);
  }

  /** @param profile profil à créer (sans id) ou à remplacer (avec id) @returns le profil enregistré */
  saveExportProfile(profile: ExportProfile): Observable<ExportProfile> {
    return profile.id
      ? this.http.put<ExportProfile>(`${this.PROFILES}/${profile.id}`, profile)
      : this.http.post<ExportProfile>(`${this.PROFILES}`, profile);
  }

  /** @param id profil à supprimer */
  deleteExportProfile(id: string): Observable<void> {
    return this.http.delete<void>(`${this.PROFILES}/${id}`);
  }

  /** @param id profil @param from première date d'émission @param to dernière date incluse @returns le fichier */
  runExportProfile(id: string, from: string, to: string): Observable<Blob> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get(`${this.PROFILES}/${id}/file`, { params, responseType: 'blob' });
  }

  /** @returns destinations webhook de l'établissement */
  exportDestinations(): Observable<ExportDestination[]> {
    return this.http.get<ExportDestination[]>(this.DESTINATIONS);
  }

  /** @param id destination existante ou absent pour créer @param body valeurs @returns la destination enregistrée */
  saveExportDestination(id: string | undefined, body: ExportDestinationRequest): Observable<ExportDestination> {
    return id ? this.http.put<ExportDestination>(`${this.DESTINATIONS}/${id}`, body) : this.http.post<ExportDestination>(this.DESTINATIONS, body);
  }

  /** @param id destination à supprimer */
  deleteExportDestination(id: string): Observable<void> {
    return this.http.delete<void>(`${this.DESTINATIONS}/${id}`);
  }

  /** @returns envois d'export planifiés */
  exportSchedules(): Observable<ExportSchedule[]> {
    return this.http.get<ExportSchedule[]>(this.SCHEDULES);
  }

  /** @param s planification (id présent = modification) @returns la planification enregistrée */
  saveExportSchedule(s: ExportSchedule): Observable<ExportSchedule> {
    const body = { profileId: s.profileId, destinationId: s.destinationId, dayOfMonth: s.dayOfMonth, enabled: s.enabled };
    return s.id ? this.http.put<ExportSchedule>(`${this.SCHEDULES}/${s.id}`, body) : this.http.post<ExportSchedule>(this.SCHEDULES, body);
  }

  /** @param id planification à supprimer */
  deleteExportSchedule(id: string): Observable<void> {
    return this.http.delete<void>(`${this.SCHEDULES}/${id}`);
  }

  /** @param profileId profil @param destinationId destination @param from début @param to fin @returns la trace de l'envoi */
  sendExport(profileId: string, destinationId: string, from: string, to: string): Observable<ExportDelivery> {
    return this.http.post<ExportDelivery>(`${this.PROFILES}/${profileId}/send`, { destinationId, from, to });
  }

  /** @returns derniers envois d'export */
  exportDeliveries(): Observable<ExportDelivery[]> {
    return this.http.get<ExportDelivery[]>(`${this.PROFILES}/deliveries`);
  }

  /** @param format format @param from première date d'émission (AAAA-MM-JJ) @param to dernière date incluse @returns le fichier */
  exportDocuments(format: string, from: string, to: string): Observable<Blob> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get(`${this.API}/exports/${format}`, { params, responseType: 'blob' });
  }

  /** @param id facture ou note de crédit émise @returns le PDF */
  pdf(id: string): Observable<Blob> {
    return this.http.get(`${this.API}/${id}/pdf`, { responseType: 'blob' });
  }

  /** @param id facture @returns ses notes de crédit */
  creditNotes(id: string): Observable<Invoice[]> {
    return this.http.get<Invoice[]>(`${this.API}/${id}/credit-notes`);
  }

  /** @param contractId contrat avec échéancier @param upTo date limite facultative @returns les brouillons créés (peut être vide) */
  generateDue(contractId: string, upTo?: string): Observable<Invoice[]> {
    return this.http.post<Invoice[]>(`${this.API}/from-contract/${contractId}/due`, upTo ? { upTo } : {});
  }

  /** @param id brouillon @param request nouveau contenu @returns le brouillon mis à jour */
  update(id: string, request: InvoiceRequest): Observable<Invoice> {
    return this.http.put<Invoice>(`${this.API}/${id}`, request);
  }

  /** @param id brouillon à supprimer */
  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.API}/${id}`);
  }

  /** @param id brouillon @param date date d'émission facultative (AAAA-MM-JJ) @returns la facture émise */
  issue(id: string, date?: string): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.API}/${id}/issue`, date ? { date } : {});
  }

  /** @param id facture émise @param date date de paiement facultative @returns la facture payée */
  pay(id: string, date?: string): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.API}/${id}/pay`, date ? { date } : {});
  }

  /** @param id facture @param reason motif obligatoire @returns la facture annulée */
  cancel(id: string, reason: string): Observable<Invoice> {
    return this.http.post<Invoice>(`${this.API}/${id}/cancel`, { reason });
  }
}
