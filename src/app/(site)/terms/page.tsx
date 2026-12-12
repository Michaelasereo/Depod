import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";
import { terms } from "@/content/site";

export const metadata: Metadata = { title: "Terms · Depod" };

export default function Terms() {
  return <LegalPage title="Terms of service" current="terms" sections={terms} />;
}
