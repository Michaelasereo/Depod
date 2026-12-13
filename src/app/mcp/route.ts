import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";
import { verifyKey } from "@/lib/mcp/keys";
import { rateLimited } from "@/lib/mcp/limit";
import { verifyAccessToken } from "@/lib/mcp/oauth";
import { listSources, readMoodboard, readProject, viewImages } from "@/lib/mcp/read";

/*
 * The Depod MCP server (64). Read-only: agents can look at the moodboards and projects a person made available to AI, never change them.
 * Agents sign in with Depod (OAuth, Bearer dpa_…) or with an access key (Bearer dpd_…).
 */

type Ctx = { http?: { authInfo?: { extra?: Record<string, unknown> } } };
const who = (ctx: Ctx) => ctx.http?.authInfo?.extra?.userId as string | undefined;

const json = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });
const notFound = { content: [{ type: "text" as const, text: "Not found, or not made available to AI. Use list_moodboards to see what you can read." }], isError: true };
const id = z.string().uuid().describe("The id from list_moodboards");
const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const handler = createMcpHandler(
  (server) => {
    server.registerTool(
      "list_moodboards",
      {
        title: "List moodboards",
        description:
          "List the Depod moodboards and projects this person made available to AI, each with its style brief and colour palette. Start here; use the ids with get_moodboard, get_project and view_images.",
        inputSchema: z.object({}),
        annotations: readOnly,
      },
      async (_args, ctx) => {
        const userId = who(ctx as Ctx);
        if (!userId) return notFound;
        return json(await listSources(userId));
      },
    );

    server.registerTool(
      "get_moodboard",
      {
        title: "Read a moodboard",
        description:
          "Read one moodboard: its style brief and palette, the bento (the person's own pick of images; bigger tiles matter more), reactions, and every image with a link. Use it to match the person's taste when making design decisions.",
        inputSchema: z.object({ id }),
        annotations: readOnly,
      },
      async ({ id }, ctx) => {
        const userId = who(ctx as Ctx);
        const data = userId ? await readMoodboard(userId, id) : null;
        return data ? json(data) : notFound;
      },
    );

    server.registerTool(
      "get_project",
      {
        title: "Read a project",
        description:
          "Read a project: its style brief and palette, its direction (the project bento; when locked, it's the team's chosen direction and outweighs the moodboards), and its moodboards with reactions.",
        inputSchema: z.object({ id }),
        annotations: readOnly,
      },
      async ({ id }, ctx) => {
        const userId = who(ctx as Ctx);
        const data = userId ? await readProject(userId, id) : null;
        return data ? json(data) : notFound;
      },
    );

    server.registerTool(
      "view_images",
      {
        title: "Look at the images",
        description:
          "Return the most important images of a moodboard (or of a project's direction) as images you can see, most important first.",
        inputSchema: z.object({ id, limit: z.number().int().min(1).max(8).default(6).describe("How many images, 1 to 8") }),
        annotations: readOnly,
      },
      async ({ id, limit }, ctx) => {
        const userId = who(ctx as Ctx);
        const data = userId ? await viewImages(userId, id, limit) : null;
        if (!data) return notFound;
        if (!data.images.length) return { content: [{ type: "text" as const, text: `${data.name} has no images to show yet.` }] };
        const content: Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }> = [
          { type: "text", text: `${data.name}: ${data.images.length} image${data.images.length === 1 ? "" : "s"}, most important first.` },
        ];
        for (const i of data.images) {
          if (i.data) content.push({ type: "image", data: i.data, mimeType: i.mimeType! });
          else content.push({ type: "text", text: `Image ${i.id}: ${i.skipped}` });
        }
        return { content };
      },
    );
  },
  {
    serverInfo: { name: "Depod", version: "1.0.0" },
    instructions:
      "Depod holds a person's moodboards: their visual taste. Read them before design decisions (colour, type, imagery, layout, mood) and follow them. Start with list_moodboards. You can only read; you can't change anything in Depod.",
  },
);

const authed = withMcpAuth(
  handler,
  async (_req, token) => {
    if (token?.startsWith("dpa_")) {
      const t = await verifyAccessToken(token);
      return t ? { token, clientId: t.clientId, scopes: ["read"], extra: { userId: t.userId } } : undefined;
    }
    const key = await verifyKey(token);
    return key ? { token: token!, clientId: `key:${key.keyId}`, scopes: ["read"], extra: { userId: key.userId } } : undefined;
  },
  { required: true },
);

const limited = async (req: Request) => (await rateLimited(req)) ?? authed(req);

export { limited as GET, limited as POST, limited as DELETE };
