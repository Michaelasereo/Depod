import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { supabaseAdmin } from "@/lib/supabase/admin";

/*
 * Sign in with Depod (64e): Depod is the OAuth 2.1 authorization server for its own MCP server.
 * Public clients only (no client secrets), PKCE S256 required, single-use codes, rotating refresh tokens.
 * Apps identify themselves by dynamic registration or by a client metadata URL (CIMD).
 * Codes and tokens are random; only their SHA-256 hashes are stored.
 */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export function random(prefix: string, length = 40) {
  let out = "";
  while (out.length < length) for (const b of randomBytes(64)) if (b < 248 && out.length < length) out += ALPHABET[b % 62];
  return prefix + out;
}
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const ACCESS_TTL = 60 * 60; // one hour
const REFRESH_TTL = 30 * 24 * 60 * 60; // 30 days
const CODE_TTL = 10 * 60; // ten minutes

export type Client = { client_id: string; name: string; redirect_uris: string[] };

// ───────────────────────── Redirect URIs ─────────────────────────
const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "blob:", "about:", "ftp:", "ws:", "wss:"]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** https anywhere; http only on this computer (desktop apps); app schemes like cursor:// allowed. No fragments. */
export function validRedirect(uri: unknown): uri is string {
  if (typeof uri !== "string" || uri.length > 500) return false;
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return false;
  }
  if (u.hash || BLOCKED_SCHEMES.has(u.protocol)) return false;
  if (u.protocol === "https:") return true;
  if (u.protocol === "http:") return LOOPBACK.has(u.hostname);
  return /^[a-z][a-z0-9+.-]*:$/.test(u.protocol);
}

/** Loopback redirects may use any port (RFC 8252); everything else must match exactly. */
export function redirectAllowed(client: Client, uri: string) {
  if (client.redirect_uris.includes(uri)) return true;
  try {
    const u = new URL(uri);
    if (u.protocol !== "http:" || !LOOPBACK.has(u.hostname)) return false;
    return client.redirect_uris.some((r) => {
      const x = new URL(r);
      return x.protocol === "http:" && x.hostname === u.hostname && x.pathname === u.pathname;
    });
  } catch {
    return false;
  }
}

/** The host people see on the approval screen: where the app sends you back to, or its metadata URL. */
export function hostOf(client: Client, redirectUri: string) {
  try {
    const id = new URL(client.client_id);
    if (id.protocol === "https:") return id.hostname;
  } catch {}
  try {
    const u = new URL(redirectUri);
    return u.protocol === "http:" || u.protocol === "https:" ? u.hostname : u.protocol.replace(/:$/, "");
  } catch {
    return "unknown";
  }
}

// ───────────────────────── Clients ─────────────────────────
const cleanName = (n: unknown) => (typeof n === "string" ? n.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60) : "") || "An app";

/** Dynamic client registration (RFC 7591), public clients only. */
export async function registerClient(body: Record<string, unknown>) {
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(validRedirect)) {
    return { error: "invalid_redirect_uri", error_description: "redirect_uris must be 1 to 10 https, loopback http or app URLs, without fragments." } as const;
  }
  const method = body.token_endpoint_auth_method ?? "none";
  if (method !== "none") return { error: "invalid_client_metadata", error_description: "Depod supports public clients only (token_endpoint_auth_method: none)." } as const;
  const client = { client_id: random("dpc_", 24), kind: "registered", name: cleanName(body.client_name), redirect_uris: uris as string[] };
  const { error } = await supabaseAdmin().from("oauth_clients").insert(client);
  if (error) return { error: "server_error" } as const;
  return {
    client: {
      client_id: client.client_id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: client.name,
      redirect_uris: client.redirect_uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
  } as const;
}

/** A client metadata document URL must be https on a public host name. */
function metadataUrlOk(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password || u.hash || u.port) return false;
    if (isIP(u.hostname.replace(/^\[|\]$/g, "")) || LOOPBACK.has(u.hostname) || !u.hostname.includes(".")) return false;
    return !/\.(local|internal|localhost)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

async function fetchMetadata(url: string): Promise<Client | null> {
  if (!metadataUrlOk(url)) return null;
  try {
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(5000), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    const text = await res.text();
    if (text.length > 64_000) return null;
    const doc = JSON.parse(text) as Record<string, unknown>;
    const uris = doc.redirect_uris;
    if (doc.client_id !== url || !Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(validRedirect)) return null;
    if (doc.token_endpoint_auth_method && doc.token_endpoint_auth_method !== "none") return null;
    return { client_id: url, name: cleanName(doc.client_name), redirect_uris: uris as string[] };
  } catch {
    return null;
  }
}

/** Finds a client: a registered one, or a metadata URL (fetched and kept for a day). */
export async function getClient(clientId: string | null): Promise<Client | null> {
  if (!clientId || clientId.length > 500) return null;
  const db = supabaseAdmin();
  const { data } = await db.from("oauth_clients").select("client_id, kind, name, redirect_uris, fetched_at").eq("client_id", clientId).maybeSingle();
  if (data && (data.kind === "registered" || (data.fetched_at && Date.now() - new Date(data.fetched_at).getTime() < 86_400_000))) {
    return { client_id: data.client_id, name: data.name, redirect_uris: data.redirect_uris };
  }
  if (!clientId.startsWith("https://")) return null;
  const fresh = await fetchMetadata(clientId);
  if (!fresh) return null;
  await db.from("oauth_clients").upsert({ ...fresh, kind: "metadata_url", fetched_at: new Date().toISOString() });
  return fresh;
}

// ───────────────────────── Codes and tokens ─────────────────────────
/** On "Allow access": one live connection per person per app (re-approving reuses it), then a single-use code. */
export async function approve(userId: string, client: Client, redirectUri: string, codeChallenge: string) {
  const db = supabaseAdmin();
  const host = hostOf(client, redirectUri);
  const { data: existing } = await db.from("agent_connections").select("id").eq("user_id", userId).eq("client_id", client.client_id).is("revoked_at", null).maybeSingle();
  let connectionId = existing?.id as string | undefined;
  if (connectionId) await db.from("agent_connections").update({ name: client.name, host }).eq("id", connectionId);
  else {
    const { data, error } = await db.from("agent_connections").insert({ user_id: userId, client_id: client.client_id, name: client.name, host }).select("id").single();
    if (error || !data) return null;
    connectionId = data.id;
  }
  const code = random("dpo_", 40);
  const { error } = await db.from("oauth_codes").insert({
    code_hash: sha256(code),
    connection_id: connectionId,
    client_id: client.client_id,
    redirect_uri: redirectUri,
    code_challenge: codeChallenge,
    expires_at: new Date(Date.now() + CODE_TTL * 1000).toISOString(),
  });
  return error ? null : code;
}

const pkceOk = (verifier: string, challenge: string) => {
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;
  const a = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
};

async function issue(connectionId: string) {
  const db = supabaseAdmin();
  const access = random("dpa_", 40);
  const refresh = random("dpr_", 40);
  const now = Date.now();
  const { error } = await db.from("agent_tokens").insert([
    { token_hash: sha256(access), connection_id: connectionId, kind: "access", expires_at: new Date(now + ACCESS_TTL * 1000).toISOString() },
    { token_hash: sha256(refresh), connection_id: connectionId, kind: "refresh", expires_at: new Date(now + REFRESH_TTL * 1000).toISOString() },
  ]);
  if (error) return null;
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL, refresh_token: refresh, scope: "read" };
}

type TokenResult = { ok: true; body: Record<string, unknown> } | { ok: false; error: string; description: string };
const fail = (error: string, description: string): TokenResult => ({ ok: false, error, description });

async function liveConnection(id: string) {
  const { data } = await supabaseAdmin().from("agent_connections").select("id, client_id, user_id, revoked_at").eq("id", id).maybeSingle();
  return data && !data.revoked_at ? data : null;
}

export async function exchangeCode(code: string, clientId: string, redirectUri: string, verifier: string): Promise<TokenResult> {
  const db = supabaseAdmin();
  // Single use: whoever marks it used first gets it.
  const { data } = await db
    .from("oauth_codes")
    .update({ used_at: new Date().toISOString() })
    .eq("code_hash", sha256(code))
    .is("used_at", null)
    .select("connection_id, client_id, redirect_uri, code_challenge, expires_at")
    .maybeSingle();
  if (!data) return fail("invalid_grant", "The code is unknown or was already used.");
  if (new Date(data.expires_at).getTime() < Date.now()) return fail("invalid_grant", "The code expired.");
  if (data.client_id !== clientId || data.redirect_uri !== redirectUri) return fail("invalid_grant", "The code was issued to a different client or redirect_uri.");
  if (!pkceOk(verifier, data.code_challenge)) return fail("invalid_grant", "code_verifier doesn't match the code_challenge.");
  if (!(await liveConnection(data.connection_id))) return fail("invalid_grant", "This connection was disconnected.");
  const body = await issue(data.connection_id);
  return body ? { ok: true, body } : fail("server_error", "Try again.");
}

export async function refreshTokens(refresh: string, clientId: string): Promise<TokenResult> {
  const db = supabaseAdmin();
  const hash = sha256(refresh);
  const { data: row } = await db.from("agent_tokens").select("connection_id, kind, expires_at, used_at").eq("token_hash", hash).maybeSingle();
  if (!row || row.kind !== "refresh") return fail("invalid_grant", "Unknown refresh token.");
  const conn = await liveConnection(row.connection_id);
  if (!conn || conn.client_id !== clientId) return fail("invalid_grant", "This connection was disconnected.");
  if (row.used_at) {
    // A refresh token used twice may have been stolen: end the connection.
    await db.from("agent_connections").update({ revoked_at: new Date().toISOString() }).eq("id", conn.id);
    return fail("invalid_grant", "Refresh token reused; the connection was ended. Connect again.");
  }
  if (new Date(row.expires_at).getTime() < Date.now()) return fail("invalid_grant", "The refresh token expired. Connect again.");
  const { data: claimed } = await db.from("agent_tokens").update({ used_at: new Date().toISOString() }).eq("token_hash", hash).is("used_at", null).select("token_hash");
  if (!claimed?.length) return fail("invalid_grant", "Refresh token already used.");
  const body = await issue(conn.id);
  return body ? { ok: true, body } : fail("server_error", "Try again.");
}

/** The MCP gate: an access token from Sign in with Depod. */
export async function verifyAccessToken(token: string | undefined): Promise<{ userId: string; connectionId: string; clientId: string } | null> {
  if (!token || !token.startsWith("dpa_") || token.length !== 44) return null;
  const db = supabaseAdmin();
  const { data } = await db.from("agent_tokens").select("connection_id, kind, expires_at").eq("token_hash", sha256(token)).maybeSingle();
  if (!data || data.kind !== "access" || new Date(data.expires_at).getTime() < Date.now()) return null;
  const { data: conn } = await db.from("agent_connections").select("id, user_id, client_id, revoked_at, last_used_at").eq("id", data.connection_id).maybeSingle();
  if (!conn || conn.revoked_at) return null;
  if (!conn.last_used_at || Date.now() - new Date(conn.last_used_at).getTime() > 5 * 60_000) {
    await db.from("agent_connections").update({ last_used_at: new Date().toISOString() }).eq("id", conn.id);
  }
  return { userId: conn.user_id, connectionId: conn.id, clientId: conn.client_id };
}

// ───────────────────────── Authorization requests ─────────────────────────
export type AuthorizeRequest = { client: Client; redirectUri: string; challenge: string; state: string | null };
export type AuthorizeCheck =
  | { kind: "ok"; req: AuthorizeRequest }
  /** Never redirect: the app or its redirect_uri can't be trusted. */
  | { kind: "fatal"; message: string }
  /** Safe to send back to the app with an OAuth error. */
  | { kind: "error"; url: string };

export function errorRedirect(redirectUri: string, error: string, state: string | null, description?: string) {
  const u = new URL(redirectUri);
  u.searchParams.set("error", error);
  if (description) u.searchParams.set("error_description", description);
  if (state) u.searchParams.set("state", state);
  return u.toString();
}

/** Checks an /oauth/authorize request. The page and the Allow action both run it; neither trusts the form. */
export async function checkAuthorize(p: Record<string, string | undefined>, origin: string): Promise<AuthorizeCheck> {
  const client = await getClient(p.client_id ?? null);
  if (!client) return { kind: "fatal", message: "This app isn't registered with Depod, or its details couldn't be checked." };
  const redirectUri = p.redirect_uri ?? (client.redirect_uris.length === 1 ? client.redirect_uris[0] : "");
  if (!redirectUri || !redirectAllowed(client, redirectUri)) return { kind: "fatal", message: "This app asked to send you back to an address it didn't register." };
  const state = p.state ?? null;
  const back = (error: string, d: string) => ({ kind: "error" as const, url: errorRedirect(redirectUri, error, state, d) });
  if (p.response_type !== "code") return back("unsupported_response_type", "Use response_type=code.");
  if (p.code_challenge_method !== "S256" || !p.code_challenge || !/^[A-Za-z0-9_-]{43}$/.test(p.code_challenge)) return back("invalid_request", "PKCE with S256 is required.");
  if (p.resource && p.resource.replace(/\/$/, "") !== `${origin}/mcp` && p.resource.replace(/\/$/, "") !== origin) return back("invalid_target", "Unknown resource.");
  if (p.scope && !p.scope.split(" ").every((s) => s === "read" || s === "")) return back("invalid_scope", "Depod agents can only read.");
  return { kind: "ok", req: { client, redirectUri, challenge: p.code_challenge, state } };
}
