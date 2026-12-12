import Link from "next/link";
import { Wordmark } from "@/components/brand/Logo";

/* 59a, 59b: a plain page with the wordmark and one message in the middle. */
export function SystemPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-bg-canvas">
      <header className="px-10 py-8">
        <Link href="/" aria-label="Depod home">
          <Wordmark className="text-text-primary" />
        </Link>
      </header>
      <div className="flex flex-1 items-center justify-center p-6 pb-24">{children}</div>
    </main>
  );
}
