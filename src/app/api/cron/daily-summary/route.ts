import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { dailySummaryEmail, sendEmail } from "@/lib/email/send";

/*
 * 60c Daily summary. Vercel Cron calls this every morning (vercel.json) with CRON_SECRET.
 * One email per person per workspace with something new in the last 24 hours, unless they turned summaries off.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const admin = supabaseAdmin();
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: notes } = await admin.from("notifications").select("user_id, workspace_id, kind, text").gte("created_at", since).limit(5000);
  if (!notes?.length) return NextResponse.json({ sent: 0 });

  const users = [...new Set(notes.map((n) => n.user_id))];
  const { data: prefs } = await admin.from("profiles").select("user_id, daily_summary").in("user_id", users);
  const off = new Set((prefs ?? []).filter((p) => p.daily_summary === false).map((p) => p.user_id));
  const wsIds = [...new Set(notes.map((n) => n.workspace_id).filter(Boolean))] as string[];
  const { data: ws } = await admin.from("workspaces").select("id, name").in("id", wsIds);
  const wsName = new Map((ws ?? []).map((w) => [w.id, w.name]));

  const groups = new Map<string, { user: string; ws: string; items: { kind: string; text: string }[] }>();
  for (const n of notes) {
    if (off.has(n.user_id) || !n.workspace_id || n.kind === "join") continue;
    const key = `${n.user_id}:${n.workspace_id}`;
    const g = groups.get(key) ?? { user: n.user_id as string, ws: n.workspace_id as string, items: [] as { kind: string; text: string }[] };
    g.items.push({ kind: n.kind, text: n.text });
    groups.set(key, g);
  }

  let sent = 0;
  for (const g of groups.values()) {
    const { data } = await admin.auth.admin.getUserById(g.user);
    const email = data.user?.email;
    if (!email) continue;
    await sendEmail(dailySummaryEmail(email, { workspace: wsName.get(g.ws) ?? "your workspace", items: g.items, url: `${siteUrl()}/home` }));
    sent++;
  }
  return NextResponse.json({ sent });
}
