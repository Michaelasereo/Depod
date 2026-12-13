import { json, preflight } from "@/lib/mcp/http";
import { exchangeCode, refreshTokens } from "@/lib/mcp/oauth";

/* Token endpoint: authorization_code (with PKCE) and refresh_token. Public clients, form-encoded. */
export async function POST(req: Request) {
  let f: URLSearchParams;
  try {
    const type = req.headers.get("content-type") ?? "";
    const text = await req.text();
    f = type.includes("application/json") ? new URLSearchParams(JSON.parse(text)) : new URLSearchParams(text);
  } catch {
    return json({ error: "invalid_request" }, 400);
  }
  const clientId = f.get("client_id") ?? "";
  const grant = f.get("grant_type");
  const r =
    grant === "authorization_code"
      ? await exchangeCode(f.get("code") ?? "", clientId, f.get("redirect_uri") ?? "", f.get("code_verifier") ?? "")
      : grant === "refresh_token"
        ? await refreshTokens(f.get("refresh_token") ?? "", clientId)
        : ({ ok: false, error: "unsupported_grant_type", description: "Use authorization_code or refresh_token." } as const);
  if (!r.ok) return json({ error: r.error, error_description: r.description }, r.error === "server_error" ? 500 : 400);
  return json(r.body);
}
export const OPTIONS = preflight;
