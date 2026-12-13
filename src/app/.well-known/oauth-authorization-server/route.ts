import { authServerMetadata, json, origin, preflight } from "@/lib/mcp/http";

/* RFC 8414: where to sign in, register and get tokens. */
export function GET(req: Request) {
  return json(authServerMetadata(origin(req)), 200, { "cache-control": "public, max-age=3600" });
}
export const OPTIONS = preflight;
