import type { Metadata } from "next";
import { Illustration } from "@/components/illustration/Illustration";
import { LinkButton } from "@/components/ui/Button";
import { SystemPage } from "@/components/app/SystemPage";

export const metadata: Metadata = { title: "Page not found · Depod" };

/* 59b Page not found. */
export default function NotFound() {
  return (
    <SystemPage>
      <div className="flex w-[360px] max-w-full flex-col items-center gap-2 text-center">
        <Illustration name="not-found" />
        <div className="h-2" />
        <h1 className="text-heading-20 text-text-primary">We can&apos;t find this page</h1>
        <p className="text-body-15 text-text-secondary">It may have been deleted or moved.</p>
        <div className="h-2" />
        <LinkButton href="/home">Go home</LinkButton>
      </div>
    </SystemPage>
  );
}
