import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { currentWorkspace, displayName } from "@/lib/data/workspace";
import { MembersClient, type MemberRow, type InviteRow } from "./MembersClient";

export const metadata: Metadata = { title: "Members · Depod" };

/* Figma 09 Members, 09b just you, 48a Invite, 48b Seat limit, 49a Change role, 49b Remove. */
export default function MembersPage({ searchParams }: PageProps<"/settings/members">) {
  return (
    <main className="flex max-w-[1100px] flex-col gap-6">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-bg-subtle" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/settings/members">["searchParams"] }) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const ws = await currentWorkspace(v.supabase, v.user.id);
  if (!ws) redirect("/home");
  const { skipped } = await searchParams;

  const [{ data: rows }, { data: invites }, { data: seats }] = await Promise.all([
    v.supabase.from("members").select("user_id, role, invited_at").eq("workspace_id", ws.id).order("invited_at"),
    ws.role === "owner"
      ? v.supabase
          .from("invites")
          .select("id, email, role, expires_at")
          .eq("workspace_id", ws.id)
          .is("accepted_at", null)
          .gt("expires_at", new Date().toISOString())
      : Promise.resolve({ data: [] }),
    v.supabase.rpc("seats_used", { ws: ws.id }),
  ]);
  // Emails live in auth; read them with the server key, for members of this workspace only.
  const admin = supabaseAdmin();
  const ids = (rows ?? []).map((r) => r.user_id);
  const { data: profiles } = ids.length ? await admin.from("profiles").select("user_id, name").in("user_id", ids) : { data: [] };
  const members: MemberRow[] = await Promise.all(
    (rows ?? []).map(async (r) => {
      const { data } = await admin.auth.admin.getUserById(r.user_id);
      const email = data.user?.email ?? "";
      return {
        userId: r.user_id,
        role: r.role,
        email,
        name: displayName(profiles?.find((p) => p.user_id === r.user_id)?.name, email),
        you: r.user_id === v.user.id,
      };
    }),
  );
  const order = { owner: 0, editor: 1, viewer: 2 } as const;
  members.sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name));

  return (
    <MembersClient
      workspaceId={ws.id}
      workspaceName={ws.name}
      personal={ws.kind === "personal"}
      isOwner={ws.role === "owner"}
      members={members}
      invites={(invites ?? []) as InviteRow[]}
      seatsUsed={typeof seats === "number" ? seats : members.filter((m) => m.role !== "viewer").length}
      seatLimit={ws.seat_limit}
      skipped={typeof skipped === "string" && skipped ? skipped.split(",") : []}
    />
  );
}
