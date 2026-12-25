import { env } from './env';

/** Message MailHog simplifié. */
export interface MailMessage {
  id: string;
  to: string[];
  subject: string;
  body: string;
  created: string;
}

interface RawMessage {
  ID: string;
  Created: string;
  To?: { Mailbox: string; Domain: string }[];
  Content: { Headers: Record<string, string[]>; Body: string };
}

function decodeQuotedPrintable(text: string): string {
  return text
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-F]{2})/gi, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
}

function toMessage(raw: RawMessage): MailMessage {
  const headers = raw.Content.Headers ?? {};
  const encoding = (headers['Content-Transfer-Encoding'] ?? [''])[0].toLowerCase();
  const body = encoding.includes('quoted-printable') ? decodeQuotedPrintable(raw.Content.Body) : raw.Content.Body;
  return {
    id: raw.ID,
    to: (raw.To ?? []).map(t => `${t.Mailbox}@${t.Domain}`.toLowerCase()),
    subject: (headers['Subject'] ?? [''])[0],
    body,
    created: raw.Created,
  };
}

/** Contrôle que MailHog répond ; renvoie un message d'erreur sinon. */
export async function mailhogProblem(): Promise<string | null> {
  try {
    const res = await fetch(`${env.mailhogUrl}/api/v2/messages?limit=1`);
    return res.ok ? null : `MailHog répond ${res.status} sur ${env.mailhogUrl}`;
  } catch (e) {
    return `MailHog injoignable sur ${env.mailhogUrl} (${(e as Error).message})`;
  }
}

/** Messages récents (les plus récents d'abord). */
export async function listMessages(limit = 50): Promise<MailMessage[]> {
  const res = await fetch(`${env.mailhogUrl}/api/v2/messages?limit=${limit}`);
  if (!res.ok) {
    throw new Error(`MailHog : GET /api/v2/messages -> ${res.status}`);
  }
  const json = (await res.json()) as { items: RawMessage[] };
  return json.items.map(toMessage);
}

/**
 * Attend un message qui répond au filtre.
 *
 * @param filter destinataire (adresse exacte) et/ou texte du sujet
 * @param timeoutMs durée maximale d'attente
 * @returns le message, ou `null` s'il n'est pas arrivé
 */
export async function waitForMail(
  filter: { to?: string; subjectContains?: string },
  timeoutMs = 20_000,
): Promise<MailMessage | null> {
  const deadline = Date.now() + timeoutMs;
  do {
    const found = (await listMessages()).find(m =>
      (!filter.to || m.to.includes(filter.to.toLowerCase())) &&
      (!filter.subjectContains || m.subject.toLowerCase().includes(filter.subjectContains.toLowerCase())));
    if (found) {
      return found;
    }
    await new Promise(r => setTimeout(r, 1_000));
  } while (Date.now() < deadline);
  return null;
}

/**
 * Extrait le jeton de vérification d'un courriel d'inscription : le dernier UUID du lien contenant `verify`
 * (`/exchange/auth/verify/<jeton>` ou `?token=<jeton>`).
 */
export function verificationToken(message: MailMessage): string | null {
  const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
  const link = new RegExp(`verify[^\\s"'<>]*?(${uuid})`, 'i').exec(message.body)
    ?? new RegExp(`token=(${uuid})`, 'i').exec(message.body);
  return link ? link[1] : null;
}
