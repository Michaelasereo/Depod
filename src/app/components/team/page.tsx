import type { Metadata } from "next";
import { Suspense } from "react";
import { TopNav } from "@/components/app/app";
import { WorkspaceSwitcher } from "@/components/app/WorkspaceSwitcher";
import { SettingsNavItem } from "@/components/app/app";
import { MembersClient, type MemberRow } from "@/app/settings/members/MembersClient";
import { NewTeamForm } from "@/app/new-team/NewTeamForm";

export const metadata: Metadata = { title: "Team demo · Depod" };

/* /components/team?state=members|alone|personal|new — sample data for design QA; nothing is saved. */
const people: MemberRow[] = [
  { userId: "1", role: "owner", name: "Michael Asere", email: "michael@studio.co", you: true },
  { userId: "2", role: "editor", name: "Ada Obi", email: "ada@studio.co", you: false },
  { userId: "3", role: "editor", name: "Tunde Bello", email: "tunde@studio.co", you: false },
  { userId: "4", role: "editor", name: "Kemi Ade", email: "kemi@studio.co", you: false },
  { userId: "5", role: "viewer", name: "Sam Lee", email: "sam@client.com", you: false },
];
const items = [
  { id: "p", label: "Michael (personal)", plan: "Free", kind: "personal" as const, logo: null },
  { id: "t", label: "Studio Co.", plan: "Team", kind: "team" as const, logo: null },
];

export default function TeamDemo({ searchParams }: PageProps<"/components/team">) {
  return (
    <Suspense>
      <Demo searchParams={searchParams} />
    </Suspense>
  );
}

async function Demo({ searchParams }: { searchParams: PageProps<"/components/team">["searchParams"] }) {
  const s = (await searchParams).state ?? "members";
  if (s === "new")
    return (
      <div className="flex min-h-screen justify-center bg-bg-canvas px-4 pt-[14vh]">
        <NewTeamForm onboarding />
      </div>
    );
  return (
    <div className="min-h-screen bg-bg-canvas">
      <TopNav
        workspace="Studio Co."
        initials="MA"
        switcher={<WorkspaceSwitcher items={items} currentId={s === "personal" ? "p" : "t"} label={s === "personal" ? "Michael (personal)" : "Studio Co."} />}
      />
      <div className="mx-auto flex max-w-[1440px] gap-10 px-8 py-8">
        <aside className="flex w-[224px] shrink-0 flex-col gap-4 border-r border-border-default pr-6">
          <h2 className="text-heading-20 text-text-primary">Settings</h2>
          <nav className="flex flex-col gap-1">
            {["Account", "Preferences", "Security", "Workspace", "Members", "Plans", "Billing"].map((i) => (
              <SettingsNavItem key={i} href="#" selected={i === "Members"}>
                {i}
              </SettingsNavItem>
            ))}
          </nav>
        </aside>
        <main className="flex min-w-0 max-w-[1100px] flex-1 flex-col gap-6">
          <MembersClient
            workspaceId="t"
            workspaceName="Studio Co."
            personal={s === "personal"}
            isOwner
            members={s === "alone" || s === "personal" ? people.slice(0, 1) : people}
            invites={[]}
            seatsUsed={s === "alone" ? 1 : 4}
            seatLimit={5}
            skipped={[]}
          />
        </main>
      </div>
    </div>
  );
}
