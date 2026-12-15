"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input, Toggle } from "@/components/ui/controls";
import { Tooltip } from "@/components/ui/display";
import { Modal } from "@/components/ui/overlays";
import { Icon } from "@/components/icon/Icon";
import { createAccessKey, disconnectAgent, revokeAccessKey, rewriteBrief, saveBrief, setAvailable } from "./actions";
import { useConfirmGuard } from "@/components/security/ConfirmProvider";

export type Brief = { status: "writing" | "ready" | "failed"; text: string; palette: string[]; edited: boolean; imageCount: number; writtenAt: string | null };
export type AiRow = { kind: "moodboard" | "project"; id: string; name: string; detail: string; on: boolean; brief: Brief | null };

const status = (r: AiRow, briefsOn: boolean) => {
  if (!briefsOn || !r.on || !r.brief) return "";
  if (r.brief.status === "writing") return " · Writing style brief…";
  if (r.brief.status === "failed") return " · Couldn't write the style brief";
  return " · Style brief ready";
};

/* 64a Available to AI. */
export function AvailableList({ rows, canEdit, briefsOn }: { rows: AiRow[]; canEdit: boolean; briefsOn: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<AiRow | null>(null);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();

  // While a brief is being written, check back every few seconds.
  const writing = briefsOn && rows.some((r) => r.on && r.brief?.status === "writing");
  useEffect(() => {
    if (!writing) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [writing, router]);

  if (!rows.length) {
    return <p className="text-body-15 text-text-secondary">Moodboards and projects you make will show up here.</p>;
  }

  return (
    <>
      <ul className="divide-y divide-border-default overflow-hidden rounded-2xl border border-border-default bg-bg-surface">
        {rows.map((r) => {
          const checked = on[r.id] ?? r.on;
          return (
            <li key={r.id} className="flex items-center gap-4 px-5 py-4">
              <Icon name={r.kind === "project" ? "folder" : "image"} className="text-icon-primary" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-label-13 text-text-primary">{r.name}</span>
                <span className="truncate text-body-15 text-text-secondary">
                  {r.detail}
                  {checked === r.on ? status(r, briefsOn) : ""}
                </span>
              </div>
              {!briefsOn && checked && <LockedBrief />}
              {briefsOn && r.on && r.brief && r.brief.status !== "writing" && (
                <Button variant="ghost" size="small" onClick={() => setOpen(r)}>
                  {r.brief.status === "failed" ? "Try again" : "View brief"}
                </Button>
              )}
              <Toggle
                label={`Available to AI: ${r.name}`}
                checked={checked}
                onChange={(next) => {
                  setOn((s) => ({ ...s, [r.id]: next }));
                  setError(undefined);
                  start(async () => {
                    const res = await setAvailable({ kind: r.kind, id: r.id }, next);
                    if (!res.ok) {
                      setOn((s) => ({ ...s, [r.id]: !next }));
                      setError("We couldn't change that. Try again.");
                    }
                    router.refresh();
                  });
                }}
              />
            </li>
          );
        })}
      </ul>
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}
      {open && open.brief && (
        <BriefDialog
          row={open}
          brief={open.brief}
          canEdit={canEdit}
          onClose={() => setOpen(null)}
          onDone={() => (setOpen(null), router.refresh())}
        />
      )}
    </>
  );
}

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");

/* 64d Style brief: palette, editable brief, Rewrite from images. Viewers can read it. */
function BriefDialog({ row, brief, canEdit, onClose, onDone }: { row: AiRow; brief: Brief; canEdit: boolean; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(brief.text);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const target = { kind: row.kind, id: row.id };
  const failed = brief.status === "failed";
  const what = row.kind === "project" ? "project" : "moodboard";

  const rewrite = () =>
    start(async () => {
      const r = await rewriteBrief(target);
      if (!r.ok) return setError("We couldn't start a new brief. Try again.");
      onDone();
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg-overlay p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <Modal
        title={`${row.name} · style brief`}
        body={
          failed
            ? `Depod couldn't write this brief from the images.${canEdit ? " Try writing it again." : ""}`
            : `What agents read about this ${what}. Depod wrote it from the images${canEdit ? "; you can change any of it." : "."}`
        }
        secondaryLabel={canEdit && !failed ? "Cancel" : "Close"}
        onSecondary={onClose}
        primaryLabel={canEdit && !failed ? (pending ? "Saving…" : "Save brief") : failed && canEdit ? (pending ? "Starting…" : "Write it again") : undefined}
        primaryDisabled={pending || (!failed && text.trim() === brief.text.trim())}
        onPrimary={
          failed
            ? rewrite
            : () =>
                start(async () => {
                  const r = await saveBrief(target, text);
                  if (!r.ok) return setError("We couldn't save the brief. Try again.");
                  onDone();
                })
        }
        onClose={onClose}
      >
        {!failed && (
          <>
            {brief.palette.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-label-13 text-text-primary">Palette</span>
                <div className="flex flex-wrap gap-3">
                  {brief.palette.map((h) => (
                    <div key={h} className="flex flex-col items-center gap-1.5">
                      {/* The swatch is the moodboard's own colour, not a design token. */}
                      <span className="h-10 w-14 rounded-lg border border-border-default" style={{ backgroundColor: h }} />
                      <span className="text-caption-12 text-text-secondary">{h}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <label className="flex flex-col gap-2">
              <span className="text-label-13 text-text-primary">Brief</span>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                readOnly={!canEdit}
                rows={5}
                maxLength={2000}
                className="w-full resize-none rounded-[10px] border border-border-strong bg-bg-surface px-3 py-3 text-body-15 text-text-primary outline-none focus:border-2 focus:border-border-focus focus:px-[11px] focus:py-[11px]"
              />
            </label>
            <p className="text-caption-12 text-text-secondary">
              {brief.edited
                ? "Edited, so Depod won't rewrite it when the images change."
                : `Written from ${brief.imageCount} image${brief.imageCount === 1 ? "" : "s"}${brief.writtenAt ? ` on ${day(brief.writtenAt)}` : ""}. Depod rewrites it when the images change, unless you've edited it.`}
            </p>
            {canEdit && (
              <div>
                <Button variant="ghost" size="small" disabled={pending} onClick={rewrite}>
                  Rewrite from images
                </Button>
              </div>
            )}
          </>
        )}
        {error && <p className="text-caption-12 text-text-danger">{error}</p>}
      </Modal>
    </div>
  );
}

export type KeyRow = { id: string; name: string; last4: string; createdAt: string; lastUsedAt: string | null };

const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const used = (iso: string | null) => {
  if (!iso) return "never used";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return days < 1 ? "last used today" : days === 1 ? "last used yesterday" : `last used ${days} days ago`;
};

function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-bg-overlay p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      {children}
    </div>
  );
}

/* 64a Access keys, with 64b Create an access key and 64c Copy your key now. */
export function AccessKeys({ keys }: { keys: KeyRow[] }) {
  const guard = useConfirmGuard();
  const router = useRouter();
  const [dialog, setDialog] = useState<"create" | { name: string; key: string } | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const close = () => (setDialog(null), setName(""), setError(undefined), setCopied(false), router.refresh());

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-heading-20 text-text-primary">Access keys</h2>
        <Button variant="secondary" leadingIcon="plus" onClick={() => setDialog("create")}>
          Create key
        </Button>
      </div>
      {keys.length > 0 ? (
        <ul className="divide-y divide-border-default overflow-hidden rounded-2xl border border-border-default bg-bg-surface">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center gap-4 px-5 py-4">
              <Icon name="lock" className="text-icon-primary" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-label-13 text-text-primary">{k.name}</span>
                <span className="truncate text-body-15 text-text-secondary">
                  dpd_••••{k.last4} · Created {date(k.createdAt)} · {used(k.lastUsedAt)}
                </span>
              </div>
              <Button
                variant="ghost"
                size="small"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    await revokeAccessKey(k.id);
                    router.refresh();
                  })
                }
              >
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-15 text-text-secondary">No keys yet.</p>
      )}

      {dialog === "create" && (
        <Overlay onClose={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await guard(() => createAccessKey(name));
                if (!r.ok) return r.error === "confirm" ? undefined : setError(r.error);
                setDialog({ name: name.trim(), key: r.key });
              });
            }}
          >
            <Modal
              title="Create an access key"
              body="For tools that can't sign in, like scripts and plugins. The key can read the moodboards you've made available to AI, and nothing else."
              secondaryLabel="Cancel"
              onSecondary={close}
              primaryLabel={pending ? "Creating…" : "Create key"}
              primaryType="submit"
              primaryDisabled={pending || !name.trim()}
              onClose={close}
            >
              <label className="flex flex-col gap-2">
                <span className="text-label-13 text-text-primary">Name</span>
                <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Figma plugin" maxLength={60} autoFocus />
              </label>
              {error && <p className="text-caption-12 text-text-danger">{error}</p>}
            </Modal>
          </form>
        </Overlay>
      )}

      {dialog && dialog !== "create" && (
        <Overlay onClose={close}>
          <Modal
            title="Copy your key now"
            body="This is the only time Depod shows it. Keep it somewhere safe, like a password manager. If you lose it, revoke it and make a new one."
            secondaryLabel="Done"
            onSecondary={close}
            onClose={close}
          >
            <div className="flex flex-col gap-2">
              <span className="text-label-13 text-text-primary">{dialog.name}</span>
              <div className="flex items-center gap-2">
                <Input value={dialog.key} readOnly onFocus={(e) => e.currentTarget.select()} className="font-mono" />
                <Button
                  variant="ghost"
                  size="small"
                  onClick={async () => {
                    await navigator.clipboard.writeText(dialog.key);
                    setCopied(true);
                  }}
                >
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>
          </Modal>
        </Overlay>
      )}
    </section>
  );
}

/* 64a Connect an agent. */
export function ConnectAgent({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-heading-20 text-text-primary">Connect an agent</h2>
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border-default bg-bg-surface px-5 py-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-label-13 text-text-primary">{link}</span>
          <span className="text-body-15 text-text-secondary">Paste this link into Claude, Cursor or any app that supports MCP, then sign in to Depod to approve it.</span>
        </div>
        <Button
          variant="ghost"
          size="small"
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy link"}
        </Button>
      </div>
    </section>
  );
}

export type AgentRow = { id: string; name: string; host: string; createdAt: string; lastUsedAt: string | null };

const read = (iso: string | null) => {
  if (!iso) return "not used yet";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 60) return mins <= 1 ? "last read just now" : `last read ${mins} minutes ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `last read ${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  const days = Math.round(hrs / 24);
  return days === 1 ? "last read yesterday" : `last read ${days} days ago`;
};

/* 64a Connected agents. */
export function ConnectedAgents({ agents }: { agents: AgentRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-heading-20 text-text-primary">Connected agents</h2>
      {agents.length ? (
        <ul className="divide-y divide-border-default overflow-hidden rounded-2xl border border-border-default bg-bg-surface">
          {agents.map((a) => (
            <li key={a.id} className="flex items-center gap-4 px-5 py-4">
              <Icon name="sparkle" className="text-icon-primary" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-label-13 text-text-primary">
                  {a.name} <span className="text-text-secondary">· {a.host}</span>
                </span>
                <span className="truncate text-body-15 text-text-secondary">
                  Connected {date(a.createdAt)} · {read(a.lastUsedAt)}
                </span>
              </div>
              <Button
                variant="ghost"
                size="small"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    await disconnectAgent(a.id);
                    router.refresh();
                  })
                }
              >
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body-15 text-text-secondary">No agents connected yet.</p>
      )}
    </section>
  );
}

/* 64a: style briefs are paused. A locked View brief; hover or focus shows "Coming soon". */
function LockedBrief() {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-disabled="true"
        aria-label="View brief, coming soon"
        onClick={(e) => e.preventDefault()}
        className="inline-flex h-7 cursor-not-allowed items-center gap-1.5 rounded-lg px-3 text-label-13 text-text-primary opacity-40"
      >
        <Icon name="lock" size={16} />
        View brief
      </button>
      <span className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <Tooltip>Coming soon</Tooltip>
      </span>
    </span>
  );
}
