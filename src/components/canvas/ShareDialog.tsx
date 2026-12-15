"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { initialsOf } from "@/lib/format";
import { Icon } from "../icon/Icon";
import { Button } from "../ui/Button";
import { Avatar } from "../ui/display";
import { Input, Toggle } from "../ui/controls";
import { Menu, MenuItem, Modal } from "../ui/overlays";
import { Scrim } from "./dialogs";
import type { ShareApi, ShareState } from "./types";
import { sharePeople } from "@/app/share/actions";
import { changeRole, inviteMembers } from "@/app/workspace/actions";
import { useConfirmGuard } from "@/components/security/ConfirmProvider";

type Person = { userId: string; role: "owner" | "editor" | "viewer"; email: string; name: string; you: boolean };
type People = { personal: boolean; isOwner: boolean; people: Person[] };
const ROLE = { owner: "Owner", editor: "Editor", viewer: "Viewer" } as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/*
 * Figma 16 Share. People: everyone in the workspace, with their role; owners invite and change roles here.
 * Link: turning it off revokes it; turning it on again makes a new one, so an old link never comes back.
 */
export function ShareDialog({
  name,
  state,
  api,
  canEdit,
  onChange,
  onClose,
}: {
  name: string;
  state: ShareState;
  api: ShareApi;
  canEdit: boolean;
  onChange: (s: ShareState) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const guard = useConfirmGuard();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [people, setPeople] = useState<People | null>(null);
  const [email, setEmail] = useState("");
  const [roleMenu, setRoleMenu] = useState<string | null>(null);

  const ws = api.workspaceId;
  useEffect(() => {
    if (!ws) return;
    let live = true;
    sharePeople(ws).then((p) => live && setPeople(p));
    return () => {
      live = false;
    };
  }, [ws]);

  const toggle = async (on: boolean) => {
    setBusy(true);
    setError(undefined);
    try {
      onChange(await api.setEnabled(on));
    } catch {
      setError(on ? "Couldn't turn the link on. Try again." : "Couldn't turn the link off. Try again.");
    }
    setBusy(false);
  };

  const copy = async () => {
    if (!state.url) return;
    try {
      await navigator.clipboard.writeText(state.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  const invite = async () => {
    if (!ws || !EMAIL.test(email.trim())) return setError("Enter an email address.");
    setBusy(true);
    setError(undefined);
    const r = await inviteMembers([email.trim()], "editor", ws);
    setBusy(false);
    if (!r.ok) return setError(r.error === "seat_limit" ? "No paid seats left. Add seats in Plans, or invite them as a Viewer in Members." : "We couldn't send the invite. Try again.");
    if (r.skipped.length) return setError(`${email.trim()} is already in the workspace.`);
    setNote(`Invite sent to ${email.trim()}. They'll join as an Editor.`);
    setEmail("");
  };

  const setRole = async (p: Person, role: Person["role"]) => {
    setRoleMenu(null);
    if (!ws || role === p.role) return;
    const r = await guard(() => changeRole(ws, p.userId, role));
    if (!r.ok && r.error === "confirm") return;
    if (!r.ok) return setError(r.error === "last_owner" ? "Make someone else owner first." : r.error === "seat_limit" ? "No paid seats left." : "Only owners can change roles.");
    setPeople((list) => list && { ...list, people: list.people.map((x) => (x.userId === p.userId ? { ...x, role } : x)) });
  };

  return (
    <Scrim onClose={onClose}>
      <Modal title={`Share ${name}`} primaryLabel="Done" onPrimary={onClose} onClose={onClose}>
        {people && !people.personal && people.isOwner && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              invite();
            }}
          >
            <Input leadingIcon="mail" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Add people by email" aria-label="Add people by email" type="email" />
            <Button htmlType="submit" disabled={busy || !email.trim()}>
              Invite
            </Button>
          </form>
        )}

        {people && (
          <ul className="flex flex-col gap-1">
            {people.people.map((p) => (
              <li key={p.userId} className="relative flex items-center gap-3 py-1">
                <Avatar initials={initialsOf(p.name)} name={p.name} size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-label-13 text-text-primary">
                    {p.name}
                    {p.you && " (you)"}
                  </span>
                  <span className="truncate text-caption-12 text-text-secondary">{p.email}</span>
                </span>
                {people.isOwner && !people.personal ? (
                  <button
                    type="button"
                    aria-haspopup="menu"
                    onClick={() => setRoleMenu((m) => (m === p.userId ? null : p.userId))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-label-13 text-text-primary hover:bg-bg-hover"
                  >
                    {ROLE[p.role]}
                    <Icon name="chevron-down" />
                  </button>
                ) : (
                  <span className="px-2 text-label-13 text-text-secondary">{ROLE[p.role]}</span>
                )}
                {roleMenu === p.userId && (
                  <div className="absolute right-0 top-10 z-10">
                    <Menu>
                      {(["owner", "editor", "viewer"] as const).map((r) => (
                        <MenuItem key={r} checked={p.role === r} onSelect={() => setRole(p, r)}>
                          {ROLE[r]}
                        </MenuItem>
                      ))}
                    </Menu>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {people?.personal && (
          <p className="text-caption-12 text-text-tertiary">
            This is in your personal workspace, which is just for you. To work with others,{" "}
            <Link href="/new-team" className="underline">
              create a team workspace
            </Link>
            .
          </p>
        )}

        <div className="flex items-center gap-3 border-t border-border-default pt-4">
          <Icon name="link" className="text-icon-secondary" />
          <span className="flex flex-1 flex-col">
            <span className="text-label-13 text-text-primary">Anyone with the link can view</span>
            <span className="text-caption-12 text-text-tertiary">Comments need sign-in.</span>
          </span>
          <Toggle checked={state.enabled} disabled={!canEdit || busy} onChange={toggle} label="Anyone with the link can view" />
        </div>
        {state.enabled && state.url && (
          <Button variant="secondary" leadingIcon={copied ? "check" : "copy"} fullWidth onClick={copy}>
            {copied ? "Link copied" : "Copy link"}
          </Button>
        )}
        {note && <p className="text-caption-12 text-text-secondary">{note}</p>}
        {error && <p className="text-caption-12 text-text-danger">{error}</p>}
      </Modal>
    </Scrim>
  );
}
