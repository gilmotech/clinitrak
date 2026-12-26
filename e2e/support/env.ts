import * as fs from 'fs';
import * as path from 'path';
import { ALL_ROLES, Role } from './roles';

/**
 * Configuration de l'environnement testé.
 *
 * Ordre de priorité : variables d'environnement, puis `scripts/dev/.generated/dev-accounts.json`
 * (généré par `scripts/dev/seed.sh`), puis les valeurs par défaut du développement local.
 * Le fichier JSON est lu de façon tolérante (format de seed.sh : `urls.{baseUrl,apiUrl,mailhogUrl}`) : `baseUrl|appUrl|frontendUrl`, `apiUrl|gatewayUrl`, `mailhogUrl`,
 * `commonPassword|password`, `tenant.slug` (ou `tenant` texte) et `accounts` (objet rôle -> e-mail ou {email, password}, ou tableau
 * d'objets {role, email, password}).
 */
interface Account {
  email: string;
  password: string;
}

const GENERATED = path.resolve(__dirname, '..', '..', 'scripts', 'dev', '.generated', 'dev-accounts.json');

function readGenerated(): Record<string, unknown> {
  try {
    return JSON.parse(fs.readFileSync(GENERATED, 'utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function str(obj: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === 'string' && v.length > 0) {
      return v;
    }
  }
  return undefined;
}

function nested(obj: Record<string, unknown>, group: string): Record<string, unknown> {
  const v = obj[group];
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

const generated = readGenerated();
const urls = nested(generated, 'urls');
const flat = { ...urls, ...generated };

const password =
  process.env['DEV_PASSWORD'] ?? str(flat, 'commonPassword', 'password', 'devPassword', 'dev_password') ?? '';

function parseAccounts(): Partial<Record<Role, Account>> {
  const raw = generated['accounts'];
  const out: Partial<Record<Role, Account>> = {};
  const add = (role: string, value: unknown, fallbackPassword: string) => {
    const r = role.toUpperCase().replace(/^ROLE_/, '') as Role;
    if (!ALL_ROLES.includes(r)) {
      return;
    }
    if (typeof value === 'string') {
      out[r] = { email: value, password: fallbackPassword };
    } else if (value && typeof value === 'object') {
      const o = value as Record<string, unknown>;
      const email = str(o, 'email', 'username', 'login');
      if (email) {
        out[r] = { email, password: str(o, 'password') ?? fallbackPassword };
      }
    }
  };
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === 'object') {
        const o = item as Record<string, unknown>;
        const role = str(o, 'role', 'name');
        if (role) {
          add(role, o, password);
        }
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [role, value] of Object.entries(raw as Record<string, unknown>)) {
      add(role, value, password);
    }
  }
  return out;
}

const parsedAccounts = parseAccounts();

/** Configuration résolue (lue une seule fois au chargement). */
export const env = {
  baseUrl: (process.env['BASE_URL'] ?? str(flat, 'baseUrl', 'appUrl', 'frontendUrl') ?? 'http://localhost:4200').replace(/\/$/, ''),
  apiUrl: (process.env['API_URL'] ?? str(flat, 'apiUrl', 'gatewayUrl') ?? 'http://localhost:18080').replace(/\/$/, ''),
  mailhogUrl: (process.env['MAILHOG_URL'] ?? str(flat, 'mailhogUrl', 'mailUrl') ?? 'http://localhost:18025').replace(/\/$/, ''),
  tenant: process.env['TENANT'] ?? str(nested(generated, 'tenant'), 'slug') ?? str(flat, 'tenant', 'tenantSlug') ?? 'saintluc',
  password,
  generatedFile: GENERATED,
  generatedFound: Object.keys(generated).length > 0,
  /** Commande shell optionnelle qui force la vérification d'e-mail d'un compte externe (`{email}` est remplacé). */
  verifyCommand: process.env['E2E_VERIFY_COMMAND'] ?? '',
};

/** Compte de développement d'un rôle (e-mail `<rôle en minuscules>@saintluc.clinitrak.local` par défaut). */
export function account(role: Role): Account {
  const found = parsedAccounts[role];
  if (found) {
    return found;
  }
  return { email: process.env[`E2E_EMAIL_${role}`] ?? `${role.toLowerCase()}@saintluc.clinitrak.local`, password };
}

/**
 * Slug de tenant que le formulaire de connexion déduit de l'e-mail
 * (`x@saintluc.clinitrak.local` -> `dev`) et enregistre dans `ct_tenant_override`.
 */
export function slugDerivedFromEmail(email: string): string {
  return email.split('@')[1]?.split('.')[0]?.toLowerCase() ?? '';
}
