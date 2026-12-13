"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/controls";
import { Modal } from "@/components/ui/overlays";
import { Icon } from "@/components/icon/Icon";
import { rewriteBrief, saveBrief, setAvailable } from "./actions";

export type Brief = { status: "writing" | "ready" | "failed"; text: string; palette: string[]; edited: boolean; imageCount: number; writtenAt: string | null };
export type AiRow = { kind: "moodboard" | "project"; id: string; name: string; detail: string; on: boolean; brief: Brief | null };

const status = (r: AiRow) => {
  if (!r.on || !r.brief) return "";
  if (r.brief.status === "writing") return " · Writing style brief…";
  if (r.brief.status === "failed") return " · Couldn't write the style brief";
  return " · Style brief ready";
};

/* 64a Available to AI. */
export function AvailableList({ rows, canEdit }: { rows: AiRow[]; canEdit: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<AiRow | null>(null);
  const [error, setError] = useState<string>();
  const [, start] = useTransition();

  // While a brief is being written, check back every few seconds.
  const writing = rows.some((r) => r.on && r.brief?.status === "writing");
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
                  {checked === r.on ? status(r) : ""}
                </span>
              </div>
              {r.on && r.brief && r.brief.status !== "writing" && (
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
