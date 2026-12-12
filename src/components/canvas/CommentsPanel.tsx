"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { ago, initialsOf } from "@/lib/format";
import { Icon } from "../icon/Icon";
import { Button, IconButton } from "../ui/Button";
import { Avatar } from "../ui/display";
import { Illustration } from "../illustration/Illustration";
import type { Comment } from "./useComments";

/** Where a comment points: "tile 2", "a reference", or the whole bento. */
export type Target = { imageId: string | null };

/*
 * Figma 17 Comments panel, 17b none yet, 47 Comment thread.
 * Viewers can comment too; anyone in the workspace resolves.
 */
export function CommentsPanel({
  comments,
  names,
  placeOf,
  thread,
  composing,
  onOpenThread,
  onPost,
  onResolve,
  onClose,
}: {
  comments: Comment[];
  names: Map<string, string>;
  /** "On tile 2", "On a reference", "On the bento". */
  placeOf: (imageId: string | null) => string;
  thread: string | null;
  composing: Target | null;
  onOpenThread: (id: string | null) => void;
  onPost: (body: string, imageId: string | null, parentId: string | null) => Promise<void>;
  onResolve: (id: string, resolved: boolean) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"open" | "resolved">("open");
  const roots = comments.filter((c) => !c.parentId);
  const open = roots.filter((r) => !r.resolved).reverse();
  const resolved = roots.filter((r) => r.resolved).reverse();
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);
  const root = thread ? roots.find((r) => r.id === thread) : undefined;
  const nameOf = (id: string) => names.get(id) ?? "Someone";

  return (
    <aside
      aria-label="Comments"
      className="absolute bottom-4 right-4 top-[84px] z-30 flex w-[352px] flex-col overflow-hidden rounded-2xl border border-border-default bg-bg-surface shadow-float"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      {root ? (
        <>
          <header className="flex items-center justify-between gap-2 px-3 py-3">
            <Button variant="ghost" size="small" onClick={() => onOpenThread(null)}>
              All comments
            </Button>
            <Button variant="secondary" size="small" leadingIcon={root.resolved ? "retry" : "check"} onClick={() => onResolve(root.id, !root.resolved)}>
              {root.resolved ? "Reopen" : "Resolve"}
            </Button>
          </header>
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <p className="pb-3 text-caption-12 text-text-tertiary">{placeOf(root.imageId)}</p>
            <Message c={root} name={nameOf(root.authorId)} />
            <div className="flex flex-col gap-3 pl-6 pt-3">
              {repliesOf(root.id).map((r) => (
                <Message key={r.id} c={r} name={nameOf(r.authorId)} small />
              ))}
            </div>
          </div>
          <Composer key={root.id} placeholder="Reply…" label="Reply" onSubmit={(body) => onPost(body, root.imageId, root.id)} />
        </>
      ) : (
        <>
          <header className="flex items-center justify-between px-4 pb-2 pt-4">
            <h2 className="text-title-17 text-text-primary">Comments</h2>
            <IconButton icon="close" label="Close comments" size="small" onClick={onClose} />
          </header>
          {roots.length > 0 && (
            <div className="flex gap-1.5 px-4 pb-3" role="tablist">
              {(["open", "resolved"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={cn("h-8 rounded-full px-3 text-label-13", tab === t ? "bg-action-primary text-action-on-primary" : "bg-bg-subtle text-text-primary")}
                >
                  {t === "open" ? "Open" : "Resolved"} · {t === "open" ? open.length : resolved.length}
                </button>
              ))}
            </div>
          )}
          {composing && (
            <div className="border-b border-border-default">
              <p className="px-4 pt-1 text-caption-12 text-text-tertiary">New comment {placeOf(composing.imageId).toLowerCase()}</p>
              <Composer
                key={composing.imageId ?? "bento"}
                autoFocus
                placeholder="Add a comment…"
                label="Comment"
                onSubmit={async (body) => {
                  await onPost(body, composing.imageId, null);
                  setTab("open");
                }}
              />
            </div>
          )}
          <div className="flex-1 overflow-y-auto px-3 pb-3">
            {roots.length === 0 && !composing ? (
              <div className="flex flex-col items-center gap-2 px-6 pt-10 text-center">
                <Illustration name="comments-none" />
                <h3 className="text-title-17 text-text-primary">No comments yet</h3>
                <p className="text-body-15 text-text-secondary">Pick the Comment tool and click a tile or reference to start a thread.</p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {(tab === "open" ? open : resolved).map((r) => {
                  const n = repliesOf(r.id).length;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpenThread(r.id)}
                        className="flex w-full items-start gap-2.5 rounded-xl border border-border-default p-3 text-left hover:bg-bg-hover"
                      >
                        <Avatar initials={initialsOf(nameOf(r.authorId))} size={24} />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="text-label-13 text-text-primary">
                            {nameOf(r.authorId).split(" ")[0]} <span className="text-caption-12 text-text-tertiary">{ago(r.createdAt)}</span>
                          </span>
                          <span className="line-clamp-2 text-body-15 text-text-primary">{r.body}</span>
                          <span className="text-caption-12 text-text-tertiary">
                            {placeOf(r.imageId)}
                            {n > 0 && ` · ${n} repl${n === 1 ? "y" : "ies"}`}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function Message({ c, name, small }: { c: Comment; name: string; small?: boolean }) {
  return (
    <div className="flex items-start gap-2.5">
      <Avatar initials={initialsOf(name)} size={small ? 20 : 24} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-label-13 text-text-primary">
          {name.split(" ")[0]} <span className="text-caption-12 text-text-tertiary">{ago(c.createdAt)}</span>
        </span>
        <p className="whitespace-pre-wrap break-words text-body-15 text-text-primary">{c.body}</p>
      </div>
    </div>
  );
}

function Composer({ placeholder, label, autoFocus, onSubmit }: { placeholder: string; label: string; autoFocus?: boolean; onSubmit: (body: string) => Promise<void> }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const send = async () => {
    if (!body.trim() || busy) return;
    setBusy(true);
    setError(false);
    try {
      await onSubmit(body);
      setBody("");
    } catch {
      setError(true);
    }
    setBusy(false);
  };
  return (
    <form
      className="flex flex-col gap-2 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <textarea
        ref={ref}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) send();
          e.stopPropagation();
        }}
        rows={2}
        maxLength={4000}
        aria-label={placeholder}
        placeholder={placeholder}
        className="w-full resize-none rounded-[10px] border-[1.5px] border-border-strong bg-bg-surface px-3 py-2 text-body-15 text-text-primary outline-none placeholder:text-text-tertiary focus:border-border-focus focus-visible:outline-none"
      />
      {error && (
        <span className="flex items-center gap-1 text-caption-12 text-text-danger">
          <Icon name="alert" size={16} /> Didn&apos;t send. Try again.
        </span>
      )}
      <div className="flex justify-end">
        <Button htmlType="submit" size="small" disabled={!body.trim() || busy}>
          {busy ? "Sending…" : label}
        </Button>
      </div>
    </form>
  );
}
