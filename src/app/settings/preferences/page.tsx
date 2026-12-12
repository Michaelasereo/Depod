import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { PreferencesForm } from "./PreferencesForm";

export const metadata: Metadata = { title: "Preferences · Depod" };

/* Figma 55 Preferences. */
export default function PreferencesPage() {
  return (
    <main className="flex max-w-[780px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-display-40 text-text-primary">Preferences</h1>
        <p className="text-body-15 text-text-secondary">These apply to you only, on every device you sign in on.</p>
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
  const { data } = await v.supabase.from("profiles").select("theme, daily_summary").eq("user_id", v.user.id).maybeSingle();
  return <PreferencesForm theme={(data?.theme as "light" | "dark" | "system") ?? "light"} dailySummary={data?.daily_summary ?? true} />;
}
