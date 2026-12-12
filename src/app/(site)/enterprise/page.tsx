import type { Metadata } from "next";
import { Icon } from "@/components/icon/Icon";
import { EnterpriseForm } from "./EnterpriseForm";

export const metadata: Metadata = { title: "Enterprise · Depod" };

const points = [
  "Several team workspaces under one organisation",
  "SAML SSO and SCIM (Okta, Google Workspace, Azure AD)",
  "Admin console and audit log",
  "Invoice or purchase-order billing, yearly",
  "Security questionnaire and DPA ready",
];

/* M4 Enterprise contact. */
export default function Enterprise() {
  return (
    <main className="mx-auto grid max-w-[1200px] gap-12 px-5 py-16 md:grid-cols-[1fr_560px] md:px-[120px] md:py-24">
      <div className="flex flex-col gap-6">
        <span className="text-caption-12 text-text-tertiary">Enterprise</span>
        <h1 className="text-display-48 text-text-primary max-md:text-display-40">Depod for the whole design team.</h1>
        <p className="text-body-15 text-text-secondary">One contract, one bill, and every designer in your company in the right workspace.</p>
        <ul className="flex flex-col gap-3">
          {points.map((p) => (
            <li key={p} className="flex items-center gap-3 text-body-15 text-text-primary">
              <Icon name="check" size={16} /> {p}
            </li>
          ))}
        </ul>
      </div>
      <EnterpriseForm />
    </main>
  );
}
