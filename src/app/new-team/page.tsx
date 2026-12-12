import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Wordmark } from "@/components/brand/Logo";
import { NewTeamForm } from "./NewTeamForm";

export const metadata: Metadata = { title: "Set up your team · Depod" };

/* Figma 02b Set up your team. Reached from the workspace switcher; onboarding (02a) adds the step label. */
export default function NewTeamPage({ searchParams }: PageProps<"/new-team">) {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <header className="flex h-16 items-center px-10">
        <Link href="/home" aria-label="Depod home">
          <Wordmark className="text-text-primary" />
        </Link>
      </header>
      <main className="flex justify-center px-4 pt-[14vh]">
        <Suspense>
          <Form searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/new-team">["searchParams"] }) {
  const { step } = await searchParams;
  return <NewTeamForm onboarding={step === "2"} />;
}
