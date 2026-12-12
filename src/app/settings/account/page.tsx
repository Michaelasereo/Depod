import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { displayName, listWorkspaces } from "@/lib/data/workspace";
import { AccountForm } from "./AccountForm";

export const metadata: Metadata = { title: "Account · Depod" };

/* Figma 11 Account, 56 Delete account. */
export default function AccountPage() {
  return (
    <main className="flex max-w-[780px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-display-40 text-text-primary">Account</h1>
        <p className="text-body-15 text-text-secondary">Your name and photo show on comments, reactions and invites.</p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-bg-subtle" />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const [{ data: profile }, all] = await Promise.all([
    v.supabase.from("profiles").select("name, avatar").eq("user_id", v.user.id).maybeSingle(),
    listWorkspaces(v.supabase, v.user.id),
  ]);
  const personal = all.find((w) => w.kind === "personal");
  let photo: string | null = null;
  if (profile?.avatar?.startsWith("http")) photo = profile.avatar;
  else if (profile?.avatar) photo = (await v.supabase.storage.from("images").createSignedUrl(profile.avatar, 60 * 60 * 6)).data?.signedUrl ?? null;
  const soleOwner = [];
  for (const w of all.filter((x) => x.kind === "team" && x.role === "owner")) {
    const { data: members } = await v.supabase.from("members").select("user_id, role").eq("workspace_id", w.id);
    const others = (members ?? []).filter((m) => m.user_id !== v.user.id);
    if (others.length && !others.some((m) => m.role === "owner")) soleOwner.push(w.name);
  }
  return (
    <AccountForm
      name={profile?.name ?? ""}
      fallbackName={displayName(profile?.name, v.user.email)}
      email={v.user.email ?? ""}
      photo={photo}
      personalId={personal?.id ?? null}
      soleOwnerOf={soleOwner}
    />
  );
}
