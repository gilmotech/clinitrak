import { APIRequestContext, request } from '@playwright/test';
import { account, env } from './env';
import { Role } from './roles';

/** Erreur HTTP de l'API avec la requête et le corps de réponse, pour un message d'échec exploitable. */
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly method: string, public readonly url: string, public readonly body: string) {
    super(`${method} ${url} -> HTTP ${status}\n${body.slice(0, 1500)}`);
  }
}

/** Date locale du jour au format ISO (yyyy-MM-dd), décalée de `offsetDays` jours. */
export function isoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ───────────────────────── Types (uniquement les champs lus par les tests) ─────────────────────────

export interface Session { token: string; userId: string; roles: string[]; }
export interface StudyDto { id: string; studyNumber: string; title: string; currentStatus: string; currentStatusLabel: string; customFields?: Record<string, unknown> | null; }
export interface ExchangeRequestDto { id: string; title: string; status: string; statusLabel: string; internalStudyId?: string | null; targetModule: string; requestType: string; assignedTo?: string | null; assignedToName?: string | null;
  destination?: string; destinationLabel?: string; canProcess?: boolean; canOpine?: boolean; canAssign?: boolean;
  assignedBy?: string | null; assignedByName?: string | null; latestOpinionVerdict?: string | null; opinionsCount?: number; committeeOpinionReceived?: boolean; }
export interface OpinionDto { id: string; authorName: string; verdict: string; comment: string; createdAt: string; }
export interface DestinationAdminDto { id: string; code: string; label: string; description?: string | null; recipientRoles: string[]; active: boolean; sortOrder: number; }
export interface DestinationPublicDto { code: string; label: string; description?: string | null; }
export interface ExternalLoginDto { accessToken: string; user: { id: string; email: string; verifiedEmail: boolean }; }
export interface ReviewDto { id: string; studyId: string; ethicsNumber: string; decision: string; decisionLabel: string; }
export interface ContractDto { id: string; studyId: string; status: string; statusLabel: string; amount: number; installments?: { position: number; dueDate: string; amount: number }[]; }
export interface InvoiceDto { id: string; invoiceNumber: string | null; status: string; docType: string; customerName: string; studyId?: string; contractId?: string; totalExclVat: number; totalInclVat: number; }
export interface InvoicePage { content: InvoiceDto[]; totalElements: number; }
export interface FieldDef { id: string; objectType: string; fieldKey: string; label: string; active: boolean; sensitive: boolean; printable: boolean; systemField: boolean; }
export interface DrugDto { id: string; drugName: string; studyId: string; }
export interface StockDto { id: string; drugId: string; quantity: number; batchNumber: string; status?: string; }

/** Préfixes de définition de champs par type d'objet (identiques à `*.custom-objects.ts` du frontend). */
export const FIELD_PATHS: Record<string, { definitions: string; values: string }> = {
  STUDY: { definitions: '/api/v1/studies/field-definitions', values: '/api/v1/studies/custom-values' },
  ETHICS_REVIEW: { definitions: '/api/v1/ethics/field-definitions', values: '/api/v1/ethics/custom-values' },
  CTC_CONTRACT: { definitions: '/api/v1/ctc/field-definitions', values: '/api/v1/ctc/custom-values' },
  DRUG: { definitions: '/api/v1/pharmacy/field-definitions', values: '/api/v1/pharmacy/custom-values' },
  DISPENSATION: { definitions: '/api/v1/pharmacy/field-definitions', values: '/api/v1/pharmacy/custom-values' },
  INVOICE: { definitions: '/api/v1/billing/field-definitions', values: '/api/v1/billing/custom-values' },
  EXCHANGE_REQUEST: { definitions: '/api/v1/exchange/field-definitions', values: '/api/v1/exchange/custom-values' },
};

/**
 * Client HTTP typé de l'API (via la passerelle). Un jeton est obtenu par rôle avec `POST /api/v1/auth/login`
 * puis réutilisé ; les appels du portail externe utilisent le jeton du compte externe (en-tête `X-Tenant-ID`).
 */
export class Api {
  private ctx?: APIRequestContext;
  private readonly sessions = new Map<Role, Session>();

  private async context(): Promise<APIRequestContext> {
    this.ctx ??= await request.newContext({ baseURL: env.apiUrl, extraHTTPHeaders: { 'X-Tenant-ID': env.tenant } });
    return this.ctx;
  }

  /** Ferme le contexte HTTP. */
  async dispose(): Promise<void> {
    await this.ctx?.dispose();
    this.ctx = undefined;
  }

  /** Ouvre (ou réutilise) la session d'un rôle interne. */
  async session(role: Role): Promise<Session> {
    const known = this.sessions.get(role);
    if (known) {
      return known;
    }
    const { email, password } = account(role);
    const ctx = await this.context();
    const res = await ctx.post('/api/v1/auth/login', { data: { email, password } });
    if (!res.ok()) {
      throw new ApiError(res.status(), 'POST', `/api/v1/auth/login (${role} <${email}>)`, await res.text());
    }
    const json = (await res.json()) as { accessToken: string; user: { id: string; roles: string[] } };
    const session = { token: json.accessToken, userId: json.user.id, roles: json.user.roles };
    this.sessions.set(role, session);
    return session;
  }

  /** Requête authentifiée en tant que `who` (rôle interne, jeton externe, ou aucun). */
  async call<T = unknown>(
    who: Role | { externalToken: string } | null,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    options: { data?: unknown; params?: Record<string, string>; expect?: number[]; raw?: boolean } = {},
  ): Promise<T> {
    const ctx = await this.context();
    const headers: Record<string, string> = {};
    if (typeof who === 'string') {
      headers['Authorization'] = `Bearer ${(await this.session(who)).token}`;
    } else if (who) {
      headers['Authorization'] = `Bearer ${who.externalToken}`;
    }
    const res = await ctx.fetch(url, { method, headers, data: options.data, params: options.params });
    const accepted = options.expect ?? [200, 201, 204];
    if (!accepted.includes(res.status())) {
      throw new ApiError(res.status(), method, url, await res.text());
    }
    if (options.raw) {
      return (await res.body()) as unknown as T;
    }
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  // ───────────────────────── Portail externe (exchange-service) ─────────────────────────

  registerExternal(body: { email: string; password: string; firstName: string; lastName: string; organization?: string; role: string }) {
    return this.call(null, 'POST', '/api/v1/exchange/auth/register', { data: body });
  }

  /** `GET /api/v1/exchange/auth/verify/{token}` (c'est ce que le lien du courriel doit appeler). */
  verifyExternal(token: string) {
    return this.call(null, 'GET', `/api/v1/exchange/auth/verify/${encodeURIComponent(token)}`);
  }

  loginExternal(email: string, password: string) {
    return this.call<ExternalLoginDto>(null, 'POST', '/api/v1/exchange/auth/login', { data: { email, password } });
  }

  externalRequests(externalToken: string) {
    return this.call<ExchangeRequestDto[]>({ externalToken }, 'GET', '/api/v1/exchange/requests');
  }

  externalRequest(externalToken: string, id: string) {
    return this.call<ExchangeRequestDto>({ externalToken }, 'GET', `/api/v1/exchange/requests/${id}`);
  }

  internalExchangeRequests(role: Role) {
    return this.call<ExchangeRequestDto[]>(role, 'GET', '/api/v1/exchange/internal/requests');
  }

  setExchangeStatus(role: Role, id: string, status: string) {
    return this.call<ExchangeRequestDto>(role, 'PATCH', `/api/v1/exchange/internal/requests/${id}/status`, { data: { status } });
  }

  /** Attribue la demande à un utilisateur interne (`PUT /requests/{id}/assignee`). */
  assignExchange(role: Role, id: string, userId: string) {
    return this.call<ExchangeRequestDto>(role, 'PUT', `/api/v1/exchange/requests/${id}/assignee`, { data: { userId } });
  }

  /** Demandes visibles de `role`, sans lever d'erreur : la demande `id` ou `undefined`. */
  async internalExchangeRequest(role: Role, id: string): Promise<ExchangeRequestDto | undefined> {
    return (await this.internalExchangeRequests(role)).find(r => r.id === id);
  }

  /** Destinations actives proposées par le portail (jeton externe + `X-Tenant-ID`). */
  exchangeDestinations(externalToken: string) {
    return this.call<DestinationPublicDto[]>({ externalToken }, 'GET', '/api/v1/exchange/destinations');
  }

  /** Toutes les destinations du tenant (ADMIN_TENANT). */
  adminDestinations(role: Role) {
    return this.call<DestinationAdminDto[]>(role, 'GET', '/api/v1/exchange/admin/destinations');
  }

  /** Modifie une destination (le code ne change pas). */
  updateDestination(role: Role, d: DestinationAdminDto, change: Partial<DestinationAdminDto>) {
    const body = { label: d.label, description: d.description ?? undefined, recipientRoles: d.recipientRoles, sortOrder: d.sortOrder, active: d.active, ...change };
    return this.call<DestinationAdminDto>(role, 'PUT', `/api/v1/exchange/admin/destinations/${d.id}`, { data: body });
  }

  opinions(role: Role, requestId: string) {
    return this.call<OpinionDto[]>(role, 'GET', `/api/v1/exchange/requests/${requestId}/opinions`);
  }

  linkExchangeStudy(role: Role, id: string, studyId: string) {
    return this.call<ExchangeRequestDto>(role, 'PATCH', `/api/v1/exchange/internal/requests/${id}/link-study`, { data: { studyId } });
  }

  // ───────────────────────── Études ─────────────────────────

  createStudy(role: Role, body: Record<string, unknown>) {
    return this.call<StudyDto>(role, 'POST', '/api/v1/studies', { data: body });
  }

  getStudy(role: Role, id: string) {
    return this.call<StudyDto>(role, 'GET', `/api/v1/studies/${id}`);
  }

  setStudyStatus(role: Role, id: string, status: string, comment?: string) {
    return this.call<StudyDto>(role, 'PATCH', `/api/v1/studies/${id}/status`, { data: { status, statusDate: isoDate(), comment } });
  }

  // ───────────────────────── Comité d'éthique ─────────────────────────

  reviewsByStudy(role: Role, studyId: string) {
    return this.call<ReviewDto[]>(role, 'GET', `/api/v1/ethics/reviews/by-study/${studyId}`);
  }

  // ───────────────────────── CTC ─────────────────────────

  contracts(role: Role) {
    return this.call<ContractDto[]>(role, 'GET', '/api/v1/ctc/financial-contracts');
  }

  createContract(role: Role, body: Record<string, unknown>) {
    return this.call<ContractDto>(role, 'POST', '/api/v1/ctc/financial-contracts', { data: body });
  }

  setBillingPlan(role: Role, id: string, body: Record<string, unknown>) {
    return this.call<ContractDto>(role, 'PUT', `/api/v1/ctc/financial-contracts/${id}/billing-plan`, { data: body });
  }

  setContractStatus(role: Role, id: string, status: string) {
    return this.call<ContractDto>(role, 'PATCH', `/api/v1/ctc/financial-contracts/${id}/status`, { data: { status } });
  }

  // ───────────────────────── Facturation / batch ─────────────────────────

  invoices(role: Role, params: Record<string, string> = {}) {
    return this.call<InvoicePage>(role, 'GET', '/api/v1/billing/invoices', { params: { size: '100', ...params } });
  }

  invoice(role: Role, id: string) {
    return this.call<InvoiceDto>(role, 'GET', `/api/v1/billing/invoices/${id}`);
  }

  invoicePdf(role: Role, id: string) {
    return this.call<Buffer>(role, 'GET', `/api/v1/billing/invoices/${id}/pdf`, { raw: true });
  }

  /** Paramètres de facturation du tenant (undefined si non renseignés : 204). */
  billingSettings(role: Role) {
    return this.call<Record<string, unknown> | undefined>(role, 'GET', '/api/v1/billing/settings');
  }

  saveBillingSettings(role: Role, body: Record<string, unknown>) {
    return this.call<Record<string, unknown>>(role, 'PUT', '/api/v1/billing/settings', { data: body });
  }

  /** Déclenche manuellement le job quotidien qui crée les brouillons d'échéances (ADMIN_TENANT ou SUPER_ADMIN). */
  triggerBatchJob(role: Role, jobName: 'billingDueJob' | 'nightlyReminderJob' | 'weeklyReportJob' | 'exportScheduleJob') {
    return this.call<{ jobName: string; status: string; message: string }>(role, 'POST', `/api/v1/batch/jobs/${jobName}/trigger`);
  }

  // ───────────────────────── Pharmacie ─────────────────────────

  drugs(role: Role) {
    return this.call<DrugDto[]>(role, 'GET', '/api/v1/pharmacy/drugs');
  }

  stocks(role: Role) {
    return this.call<StockDto[]>(role, 'GET', '/api/v1/pharmacy/stocks');
  }

  dispensationsByPatient(role: Role, patientCode: string) {
    return this.call<{ id: string; quantity: number; drugName: string }[]>(role, 'GET', `/api/v1/pharmacy/dispensations/patient/${encodeURIComponent(patientCode)}`);
  }

  // ───────────────────────── Champs configurables ─────────────────────────

  fieldDefinitions(role: Role, objectType: string) {
    return this.call<FieldDef[]>(role, 'GET', FIELD_PATHS[objectType].definitions, { params: { objectType } });
  }

  createField(role: Role, body: Record<string, unknown>) {
    return this.call<FieldDef>(role, 'POST', FIELD_PATHS[String(body['objectType'])].definitions, { data: body });
  }

  deactivateField(role: Role, objectType: string, id: string) {
    return this.call<void>(role, 'DELETE', `${FIELD_PATHS[objectType].definitions}/${id}`);
  }

  readCustomValues(role: Role, objectType: string, id: string) {
    return this.call<Record<string, unknown>>(role, 'GET', `${FIELD_PATHS[objectType].values}/${objectType}/${id}`);
  }

  writeCustomValues(role: Role, objectType: string, id: string, customFields: Record<string, unknown>) {
    return this.call<Record<string, unknown>>(role, 'PUT', `${FIELD_PATHS[objectType].values}/${objectType}/${id}`, { data: { customFields } });
  }
}

let shared: Api | undefined;

/** Instance partagée du client (une par processus de test). */
export function api(): Api {
  shared ??= new Api();
  return shared;
}
