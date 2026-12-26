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
  const joined = text.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i++) {
    if (joined[i] === '=' && /^[0-9A-F]{2}$/i.test(joined.slice(i + 1, i + 3))) {
      bytes.push(parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(...Buffer.from(joined[i], 'utf8'));
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

/** Décode un en-tête RFC 2047 (`=?UTF-8?Q?...?=` ou `=?UTF-8?B?...?=`), ex. un sujet accentué. */
function decodeHeader(value: string): string {
  return value.replace(/=\?([^?]+)\?([QqBb])\?([^?]*)\?=/g, (_m, _charset: string, kind: string, data: string) =>
    kind.toUpperCase() === 'B'
      ? Buffer.from(data, 'base64').toString('utf8')
      : decodeQuotedPrintable(data.replace(/_/g, ' ')));
}

function toMessage(raw: RawMessage): MailMessage {
  const headers = raw.Content.Headers ?? {};
  const encoding = (headers['Content-Transfer-Encoding'] ?? [''])[0].toLowerCase();
  const body = encoding.includes('quoted-printable') ? decodeQuotedPrintable(raw.Content.Body) : raw.Content.Body;
  return {
    id: raw.ID,
    to: (raw.To ?? []).map(t => `${t.Mailbox}@${t.Domain}`.toLowerCase()),
    subject: decodeHeader((headers['Subject'] ?? [''])[0]),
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
 * @param filter destinataire (adresse exacte), texte du sujet et/ou instant minimal de réception (ms epoch)
 * @param timeoutMs durée maximale d'attente
 * @returns le message, ou `null` s'il n'est pas arrivé
 */
export async function waitForMail(
  filter: { to?: string; subjectContains?: string; after?: number },
  timeoutMs = 20_000,
): Promise<MailMessage | null> {
  const deadline = Date.now() + timeoutMs;
  do {
    const found = (await listMessages()).find(m =>
      (!filter.to || m.to.includes(filter.to.toLowerCase())) &&
      (!filter.after || Date.parse(m.created) >= filter.after) &&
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
