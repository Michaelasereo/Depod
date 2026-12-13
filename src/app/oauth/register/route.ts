import { json, preflight } from "@/lib/mcp/http";
import { registerClient } from "@/lib/mcp/oauth";

/* RFC 7591 dynamic client registration, for apps that don't use a client metadata URL. Public clients only. */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    const text = await req.text();
    if (text.length > 16_000) return json({ error: "invalid_client_metadata", error_description: "Too large." }, 400);
    body = JSON.parse(text);
  } catch {
    return json({ error: "invalid_client_metadata", error_description: "Send JSON." }, 400);
  }
  const r = await registerClient(body);
  if ("error" in r) return json(r, r.error === "server_error" ? 500 : 400);
  return json(r.client, 201);
}
export const OPTIONS = preflight;
