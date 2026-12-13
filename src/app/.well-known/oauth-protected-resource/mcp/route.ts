import { protectedResourceHandler } from "mcp-handler";
import { origin, preflight } from "@/lib/mcp/http";

/* RFC 9728: tells agents that /mcp signs in with Depod. */
export function GET(req: Request) {
  const o = origin(req);
  return protectedResourceHandler({ authServerUrls: [o], resourceUrl: `${o}/mcp` })(req);
}
export const OPTIONS = preflight;
