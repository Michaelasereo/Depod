"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { initialsOf } from "@/lib/format";
import { Icon } from "@/components/icon/Icon";
import { Button, IconButton, LinkButton } from "@/components/ui/Button";
import { Avatar, Badge, Toast } from "@/components/ui/display";
import { EmptyState, Menu, MenuDivider, MenuItem, Modal } from "@/components/ui/overlays";
import { Overlay } from "@/components/app/moodboard-dialogs";
import { changeRole, inviteMembers, removeMember, revokeInvite } from "@/app/workspace/actions";
import { useConfirmGuard } from "@/components/security/ConfirmProvider";

export type MemberRow = { userId: string; role: "owner" | "editor" | "viewer"; email: string; name: string; you: boolean };
export type InviteRow = { id: string; email: string; role: "editor" | "viewer"; expires_at: string };

const ROLE = { owner: "Owner", editor: "Editor", viewer: "Viewer" } as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function MembersClient({
  workspaceId,
  workspaceName,
  personal,
  isOwner,
  members,
  invites,
  seatsUsed,
  seatLimit,
  skipped,
}: {
  workspaceId: string;
  workspaceName: string;
  personal: boolean;
  isOwner: boolean;
  members: MemberRow[];
  invites: InviteRow[];
  seatsUsed: number;
  seatLimit: number | null;
  skipped: string[];
}) {
  const router = useRouter();
  const [menu, setMenu] = useState<{ userId: string; x: number; y: number } | null>(null);
  const [dialog, setDialog] = useState<
    null | { kind: "invite"; role?: "editor" | "viewer"; emails?: string[] } | { kind: "seats"; emails: string[] } | { kind: "remove"; m: MemberRow }
  >(null);
  const [toast, setToast] = useState<string | null>(skipped.length ? `Couldn't invite ${skipped.join(", ")}. Check the addresses and try again.` : null);
  const [pending, start] = useTransition();
  const guard = useConfirmGuard();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => !(e.target as HTMLElement).closest?.("[data-menu]") && setMenu(null);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [menu]);

  const seatLine = personal
    ? "Your personal workspace is just for you."
    : members.length === 1 && invites.length === 0
      ? "Just you so far."
      : seatLimit != null
        ? `${seatsUsed} of ${seatLimit} paid seats used · viewers are free`
        : `${seatsUsed} paid seat${seatsUsed === 1 ? "" : "s"} · viewers are free`;

  const setRole = (m: MemberRow, role: MemberRow["role"]) => {
    setMenu(null);
    if (role === m.role) return;
    start(async () => {
      const r = await guard(() => changeRole(workspaceId, m.userId, role));
      if (!r.ok && r.error === "confirm") return;
      if (!r.ok)
        setToast(
          r.error === "last_owner"
            ? "Make someone else owner first."
            : r.error === "seat_limit"
              ? "No paid seats left. Add seats in Plans, or keep them a Viewer."
              : "Only owners can change roles.",
        );
      router.refresh();
    });
  };

  const target = menu ? members.find((m) => m.userId === menu.userId) : undefined;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-display-40 text-text-primary">Members</h1>
        <p className="text-body-15 text-text-secondary">{seatLine}</p>
      </div>

      {personal ? (
        <div className="flex items-center justify-between gap-6 rounded-2xl border border-border-default bg-bg-surface px-5 py-4">
          <span className="text-body-15 text-text-secondary">To work with others, create a team workspace and invite them there.</span>
          <LinkButton href="/new-team" leadingIcon="plus">
            Create team workspace
          </LinkButton>
        </div>
      ) : (
        isOwner && (
          <div className="flex justify-end">
            <Button leadingIcon="user-plus" onClick={() => setDialog({ kind: "invite" })}>
              Invite people
            </Button>
          </div>
        )
      )}

      <ul className="flex flex-col overflow-hidden rounded-2xl border border-border-default bg-bg-surface">
        {members.map((m) => (
          <li key={m.userId} className="flex items-center gap-3 border-b border-border-default px-4 py-3 last:border-b-0">
            <Avatar initials={initialsOf(m.name)} name={m.name} size={32} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-label-13 text-text-primary">
                {m.name}
                {m.you && <span className="text-text-tertiary"> (you)</span>}
              </span>
              <span className="truncate text-body-15 text-text-secondary">{m.email}</span>
            </div>
            {isOwner && !personal ? (
              <button
                type="button"
                data-menu
                aria-haspopup="menu"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setMenu({ userId: m.userId, x: r.right, y: r.bottom + window.scrollY + 4 });
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-label-13 text-text-primary hover:bg-bg-hover"
              >
                {ROLE[m.role]}
                <Icon name="chevron-down" />
              </button>
            ) : (
              <span className="px-2 text-label-13 text-text-primary">{ROLE[m.role]}</span>
            )}
            {isOwner && !personal && !m.you ? (
              <IconButton icon="more" size="small" label={`More for ${m.name}`} onClick={() => setDialog({ kind: "remove", m })} />
            ) : (
              <span className="size-8" />
            )}
          </li>
        ))}
        {invites.map((i) => (
          <li key={i.id} className="flex items-center gap-3 border-b border-border-default px-4 py-3 last:border-b-0">
            <Avatar initials={initialsOf(i.email)} name={i.email} size={32} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-label-13 text-text-primary">{i.email}</span>
              <span className="text-body-15 text-text-secondary">Invite sent · waiting to join</span>
            </div>
            <Badge>{ROLE[i.role]}</Badge>
            <Button
              variant="ghost"
              size="small"
              onClick={() =>
                start(async () => {
                  await revokeInvite(i.id);
                  router.refresh();
                })
              }
            >
              Cancel invite
            </Button>
          </li>
        ))}
      </ul>

      {!personal && members.length === 1 && invites.length === 0 && (
        <div className="flex justify-center pt-6">
          <EmptyState
            illustration="members-none"
            title="It's just you here"
            body="Invite your team to comment, vote and build moodboards with you."
            actionLabel={isOwner ? "Invite people" : undefined}
            onAction={() => setDialog({ kind: "invite" })}
          />
        </div>
      )}

      {menu && target && (
        <div data-menu className="absolute z-30" style={{ left: menu.x - 234, top: menu.y }}>
          <Menu>
            <MenuItem icon="shield" checked={target.role === "owner"} onSelect={() => setRole(target, "owner")}>
              Owner
            </MenuItem>
            <MenuItem icon="image" checked={target.role === "editor"} onSelect={() => setRole(target, "editor")}>
              Editor
            </MenuItem>
            <MenuItem icon="eye" checked={target.role === "viewer"} onSelect={() => setRole(target, "viewer")}>
              Viewer
            </MenuItem>
            {!target.you && (
              <>
                <MenuDivider />
                <MenuItem icon="logout" danger onSelect={() => (setMenu(null), setDialog({ kind: "remove", m: target }))}>
                  Remove from workspace
                </MenuItem>
              </>
            )}
          </Menu>
        </div>
      )}

      {dialog?.kind === "invite" && (
        <InviteDialog
          seatsLeft={seatLimit == null ? null : Math.max(0, seatLimit - seatsUsed)}
          defaultRole={dialog.role}
          defaultEmails={dialog.emails}
          onClose={() => setDialog(null)}
          onSend={async (emails, role) => {
            if (role === "editor" && seatLimit != null && emails.length > seatLimit - seatsUsed) return setDialog({ kind: "seats", emails });
            const r = await inviteMembers(emails, role, workspaceId);
            if (!r.ok) return r.error === "seat_limit" ? setDialog({ kind: "seats", emails }) : setToast("We couldn't send the invites. Try again.");
            setDialog(null);
            setToast(
              `${r.invited} invite${r.invited === 1 ? "" : "s"} sent.` +
                (r.skipped.length ? ` Skipped ${r.skipped.join(", ")}: already in the workspace or not an email.` : ""),
            );
            router.refresh();
          }}
        />
      )}

      {dialog?.kind === "seats" && (
        <Overlay onClose={() => setDialog(null)}>
          <Modal
            title={`You've used all ${seatLimit} seats`}
            body="Add seats to invite more editors. Viewers are free, so you can still invite people who only need to view and comment."
            secondaryLabel="Invite as viewers"
            onSecondary={() => setDialog({ kind: "invite", role: "viewer", emails: dialog.emails })}
            primaryLabel="Add seats"
            onPrimary={() => router.push("/settings/plans")}
            onClose={() => setDialog(null)}
          />
        </Overlay>
      )}

      {dialog?.kind === "remove" && (
        <Overlay onClose={() => setDialog(null)}>
          <Modal
            title={`Remove ${dialog.m.name}?`}
            body={`${dialog.m.name.split(" ")[0]} loses access to ${workspaceName}. Their images and comments stay, shown as Former member.${dialog.m.role === "viewer" ? "" : " Their seat is freed."}`}
            secondaryLabel="Cancel"
            onSecondary={() => setDialog(null)}
            primaryLabel={pending ? "Removing…" : "Remove"}
            primaryVariant="danger"
            onPrimary={() =>
              start(async () => {
                const r = await guard(() => removeMember(workspaceId, dialog.m.userId));
                setDialog(null);
                if (!r.ok && r.error === "confirm") return;
                if (!r.ok) setToast(r.error === "last_owner" ? "Make someone else owner first." : "Only owners can remove people.");
                router.refresh();
              })
            }
            onClose={() => setDialog(null)}
          />
        </Overlay>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2">
          <Toast message={toast} />
        </div>
      )}
    </>
  );
}

/* 48a Invite people: emails as chips, a role, and how many seats it uses. */
export function InviteDialog({
  seatsLeft,
  defaultRole = "editor",
  defaultEmails = [],
  onSend,
  onClose,
}: {
  seatsLeft: number | null;
  defaultRole?: "editor" | "viewer";
  defaultEmails?: string[];
  onSend: (emails: string[], role: "editor" | "viewer") => Promise<void>;
  onClose: () => void;
}) {
  const [emails, setEmails] = useState<string[]>(defaultEmails);
  const [draft, setDraft] = useState("");
  const [role, setRole] = useState(defaultRole);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const commit = (raw: string) => {
    const parts = raw
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (parts.length) setEmails((list) => [...new Set([...list, ...parts])]);
    setDraft("");
  };
  const all = draft.trim() ? [...new Set([...emails, draft.trim().toLowerCase()])] : emails;
  const bad = all.filter((e) => !EMAIL.test(e));
  const uses = role === "editor" ? all.length : 0;
  const seatNote =
    role === "viewer"
      ? "Viewers are free."
      : seatsLeft == null
        ? `Uses ${uses} seat${uses === 1 ? "" : "s"}.`
        : `Uses ${uses} seat${uses === 1 ? "" : "s"}. ${Math.max(0, seatsLeft - uses)} left after this.`;

  return (
    <Overlay onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!all.length || bad.length) return;
          start(() => onSend(all, role));
        }}
      >
        <Modal
          title="Invite people"
          body="Editors take a paid seat. Viewers are free and can view, comment and react."
          secondaryLabel="Cancel"
          onSecondary={onClose}
          primaryLabel={pending ? "Sending…" : "Send invites"}
          primaryType="submit"
          primaryDisabled={!all.length || bad.length > 0 || pending}
          onClose={onClose}
        >
          <div className="flex flex-col gap-2">
            <span className="text-label-13 text-text-primary">Emails</span>
            <div
              onClick={() => input.current?.focus()}
              className="flex min-h-12 flex-wrap items-center gap-1.5 rounded-[10px] border-2 border-border-focus bg-bg-surface px-2 py-1.5"
            >
              {emails.map((e) => (
                <span
                  key={e}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-label-13",
                    EMAIL.test(e) ? "bg-bg-subtle text-text-primary" : "bg-status-danger-bg text-text-danger",
                  )}
                >
                  {e}
                  <button
                    type="button"
                    aria-label={`Remove ${e}`}
                    onClick={() => setEmails((l) => l.filter((x) => x !== e))}
                    className="text-text-tertiary hover:text-text-primary"
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                ref={input}
                autoFocus
                value={draft}
                aria-label="Emails"
                placeholder={emails.length ? "" : "ada@studio.co, tunde@studio.co"}
                onChange={(e) => (/[\s,;]$/.test(e.target.value) ? commit(e.target.value) : setDraft(e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && draft.trim()) {
                    e.preventDefault();
                    commit(draft);
                  }
                  if (e.key === "Backspace" && !draft && emails.length) setEmails((l) => l.slice(0, -1));
                }}
                onPaste={(e) => {
                  e.preventDefault();
                  commit(e.clipboardData.getData("text"));
                }}
                className="min-w-[160px] flex-1 bg-transparent text-body-15 text-text-primary outline-none placeholder:text-text-tertiary focus-visible:outline-none"
              />
            </div>
            {bad.length > 0 && <span className="text-caption-12 text-text-danger">Check {bad.join(", ")}: that isn&apos;t an email.</span>}
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-label-13 text-text-primary">Role</span>
            <div className="flex items-center gap-3">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as "editor" | "viewer")}
                className="h-9 rounded-[10px] bg-bg-subtle px-3 text-label-13 text-text-primary outline-none"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <span className="text-caption-12 text-text-tertiary">{seatNote}</span>
            </div>
          </div>
        </Modal>
      </form>
    </Overlay>
  );
}
