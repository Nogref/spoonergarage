// Minimal OIDC Authorization-Code client for Pocket ID (no extra deps).
import crypto from 'crypto';

interface OidcConfig {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
  issuer: string;
}

let cached: { at: number; cfg: OidcConfig } | null = null;

export function oidcEnabled(): boolean {
  return (
    (process.env.AUTH_MODE || 'dev').toLowerCase() === 'oidc' &&
    !!process.env.OIDC_ISSUER &&
    !!process.env.OIDC_CLIENT_ID &&
    !!process.env.OIDC_CLIENT_SECRET
  );
}

export async function discover(): Promise<OidcConfig> {
  const now = Date.now();
  if (cached && now - cached.at < 10 * 60 * 1000) return cached.cfg;
  const issuer = (process.env.OIDC_ISSUER || '').replace(/\/$/, '');
  const res = await fetch(`${issuer}/.well-known/openid-configuration`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`OIDC discovery failed: ${res.status}`);
  const cfg = (await res.json()) as OidcConfig;
  cached = { at: now, cfg };
  return cfg;
}

export function redirectUri(): string {
  const base = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  return `${base}/api/auth/callback`;
}

export function randomToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export async function buildAuthUrl(state: string, nonce: string): Promise<string> {
  const cfg = await discover();
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.OIDC_CLIENT_ID!,
    redirect_uri: redirectUri(),
    scope: 'openid profile email',
    state,
    nonce,
  });
  return `${cfg.authorization_endpoint}?${params.toString()}`;
}

export interface OidcUser {
  sub: string;
  email: string;
  name: string;
}

export async function exchangeCode(code: string): Promise<OidcUser> {
  const cfg = await discover();
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    client_id: process.env.OIDC_CLIENT_ID!,
    client_secret: process.env.OIDC_CLIENT_SECRET!,
  });
  const res = await fetch(cfg.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) throw new Error(`Token exchange failed: ${res.status}`);
  const tokens = (await res.json()) as { id_token?: string; access_token?: string };

  // Prefer userinfo endpoint; fall back to decoding the id_token payload.
  if (cfg.userinfo_endpoint && tokens.access_token) {
    const ui = await fetch(cfg.userinfo_endpoint, {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      cache: 'no-store',
    });
    if (ui.ok) {
      const claims = (await ui.json()) as any;
      return normalize(claims);
    }
  }
  if (tokens.id_token) {
    const payload = decodeJwtPayload(tokens.id_token);
    return normalize(payload);
  }
  throw new Error('No id_token or userinfo available');
}

function decodeJwtPayload(jwt: string): any {
  const part = jwt.split('.')[1];
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
}

function normalize(claims: any): OidcUser {
  return {
    sub: String(claims.sub),
    email: String(claims.email || claims.preferred_username || `${claims.sub}@pocket-id`),
    name: String(claims.name || claims.given_name || claims.preferred_username || claims.email || 'Family Member'),
  };
}
