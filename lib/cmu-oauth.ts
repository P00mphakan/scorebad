import crypto from "crypto";
import { getSessionSecret } from "./auth";

// CMU tenant on Microsoft Entra ID (the same one eMis signs in with)
const CMU_LOGIN_BASE =
  "https://login.microsoftonline.com/cf81f1df-de59-4c29-91da-a2dfd04aa751/oauth2/v2.0";

export const OAUTH_COOKIE_NAME = "btms_cmu_oauth";
export const OAUTH_COOKIE_PATH = "/api/auth/cmu";
export const OAUTH_TTL_SEC = 10 * 60;
const REQUEST_TIMEOUT_MS = 15_000;

export type CmuOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scope: string;
  authorizeUrl: string;
  tokenUrl: string;
  basicInfoUrl: string;
};

export type CmuProfile = {
  cmuAccount: string;
  displayName: string;
  organization?: string;
};

/** null until all four values issued for this app are set, so the button stays hidden. */
export function getCmuOAuthConfig(): CmuOAuthConfig | null {
  const clientId = process.env.CMU_CLIENT_ID;
  const clientSecret = process.env.CMU_CLIENT_SECRET;
  const redirectUri = process.env.CMU_REDIRECT_URI;
  const scope = process.env.CMU_SCOPE;
  if (!clientId || !clientSecret || !redirectUri || !scope) return null;
  return {
    clientId,
    clientSecret,
    redirectUri,
    scope,
    authorizeUrl: process.env.CMU_AUTHORIZE_URL || `${CMU_LOGIN_BASE}/authorize`,
    tokenUrl: process.env.CMU_TOKEN_URL || `${CMU_LOGIN_BASE}/token`,
    basicInfoUrl:
      process.env.CMU_BASICINFO_URL ||
      "https://api.cmu.ac.th/mis/cmuaccount/prod/v3/me/basicinfo",
  };
}

type PendingLogin = { state: string; verifier: string; exp: number; toCheckin: boolean };

function cookieKey(): Buffer {
  return crypto.createHash("sha256").update(`cmu-oauth:${getSessionSecret()}`).digest();
}

/**
 * The pending login lives in an encrypted cookie, not in memory: on Vercel the
 * callback may be served by a different instance from the one that started it.
 */
function sealPending(pending: PendingLogin): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", cookieKey(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(pending), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function openPending(sealed: string | undefined): PendingLogin | null {
  if (!sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", cookieKey(), raw.subarray(0, 12), {
      authTagLength: 16,
    });
    decipher.setAuthTag(raw.subarray(12, 28));
    const body = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    const pending = JSON.parse(body.toString("utf8")) as PendingLogin;
    return pending.exp > Date.now() ? pending : null;
  } catch {
    return null;
  }
}

export function beginCmuLogin(
  config: CmuOAuthConfig,
  toCheckin: boolean // return to the check-in page instead of the home page
): { url: string; cookie: string } {
  const state = crypto.randomBytes(16).toString("hex");
  const verifier = crypto.randomBytes(32).toString("base64url");
  const url = new URL(config.authorizeUrl);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    response_type: "code",
    response_mode: "query",
    redirect_uri: config.redirectUri,
    scope: config.scope,
    state,
    code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    // Referees share court devices: always ask which account to use
    prompt: "select_account",
  }).toString();
  return {
    url: url.toString(),
    cookie: sealPending({ state, verifier, toCheckin, exp: Date.now() + OAUTH_TTL_SEC * 1000 }),
  };
}

/** Returns the pending login only if this browser started the login with this state. */
export function matchPendingLogin(
  cookie: string | undefined,
  state: string | null
): PendingLogin | null {
  const pending = openPending(cookie);
  if (!pending || !state) return null;
  const a = Buffer.from(pending.state);
  const b = Buffer.from(state);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? pending : null;
}

export function normalizeCmuAccount(raw: string): string {
  const value = raw.trim().toLowerCase();
  const account = value.includes("@") ? value : `${value}@cmu.ac.th`;
  if (!/^[a-z0-9._-]+@cmu\.ac\.th$/.test(account)) {
    throw new Error("CMU Account ไม่ถูกต้อง (เช่น name@cmu.ac.th)");
  }
  return account;
}

// Errors carry only a status code: request bodies here hold the client secret and auth code.
export async function fetchCmuProfile(
  config: CmuOAuthConfig,
  code: string,
  verifier: string
): Promise<CmuProfile> {
  const tokenRes = await fetch(config.tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirectUri,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code_verifier: verifier,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!tokenRes.ok) throw new Error(`CMU token exchange failed: HTTP ${tokenRes.status}`);
  const { access_token } = (await tokenRes.json()) as { access_token?: string };
  if (!access_token) throw new Error("CMU token response has no access_token");

  const infoRes = await fetch(config.basicInfoUrl, {
    headers: { Authorization: `Bearer ${access_token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!infoRes.ok) throw new Error(`CMU basicinfo failed: HTTP ${infoRes.status}`);
  const info = (await infoRes.json()) as Record<string, unknown>;
  const text = (key: string) => (typeof info[key] === "string" ? (info[key] as string).trim() : "");

  const cmuAccount = normalizeCmuAccount(text("cmuitaccount"));
  const fullName = (lang: "TH" | "EN") =>
    [text(`firstname_${lang}`), text(`lastname_${lang}`)].filter(Boolean).join(" ");
  return {
    cmuAccount,
    displayName: fullName("TH") || fullName("EN") || cmuAccount.split("@")[0],
    organization: text("organization_name_TH") || text("organization_name_EN") || undefined,
  };
}
