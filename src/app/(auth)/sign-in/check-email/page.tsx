import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthCard, AuthShell } from "@/components/auth/AuthShell";
import { SignInCodeForm } from "./CheckEmail";

export const metadata: Metadata = { title: "Check your email for a code · Depod" };

/* Figma 34b Enter code to sign in. */
export default function CheckEmailPage({ searchParams }: PageProps<"/sign-in/check-email">) {
  return (
    <AuthShell>
      <Suspense>
        <Content searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/sign-in/check-email">["searchParams"] }) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : "";
  if (!email) redirect("/sign-in");
  const next = typeof sp.next === "string" ? sp.next : undefined;
  return (
    <AuthCard title="Check your email for a code" body={`We sent a 6-digit code to ${email}. It expires in 10 minutes.`}>
      <SignInCodeForm email={email} next={next} />
    </AuthCard>
  );
}
