import type { Metadata } from "next";
import { TryBoard } from "@/components/try/TryBoard";

export const metadata: Metadata = { title: "Try Depod · No account needed" };

/* 31 / 32 / 33: the demo board on its own page (Get started). */
export default function Try() {
  return (
    <main className="mx-auto flex max-w-[1440px] flex-col gap-8 px-5 py-10 md:px-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-display-40 text-text-primary">Turn your references into a bento.</h1>
        <p className="text-body-15 text-text-tertiary">Drop images below. No account needed.</p>
      </div>
      <TryBoard />
    </main>
  );
}
