import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";
import { privacy } from "@/content/site";

export const metadata: Metadata = { title: "Privacy policy · Depod" };

export default function Privacy() {
  return <LegalPage title="Privacy policy" current="privacy" sections={privacy} />;
}
