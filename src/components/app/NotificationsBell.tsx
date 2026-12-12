"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { ago, initialsOf } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { IconButton } from "../ui/Button";
import { Avatar } from "../ui/display";
import { Illustration } from "../illustration/Illustration";
import { listNotifications, markRead, type Note } from "@/app/notifications/actions";

/* Figma 26 Notifications, 26b caught up. New ones arrive live. */
export function NotificationsBell({ userId, initialUnread }: { userId: string; initialUnread: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [unread, setUnread] = useState(initialUnread);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const r = await listNotifications();
    setNotes(r.notes);
    setNames(r.names);
    setUnread(r.notes.filter((n) => !n.read).length);
  }, []);

  useEffect(() => {
    const sb = supabaseBrowser();
    const ch = sb
      .channel(`notes:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, () => {
        setUnread((u) => u + 1);
        setNotes(null);
      })
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    if (!notes) queueMicrotask(load);
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open, notes, load]);

  const go = async (n: Note) => {
    setOpen(false);
    if (!n.read) {
      setUnread((u) => Math.max(0, u - 1));
      setNotes((list) => list && list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      markRead(n.id);
    }
    router.push(n.href);
  };

  return (
    <div ref={ref} className="relative">
      <span className="relative inline-flex">
        <IconButton icon="bell" label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-expanded={open} onClick={() => setOpen((o) => !o)} />
        {unread > 0 && (
          <span aria-hidden className="pointer-events-none absolute right-1.5 top-1.5 size-2 rounded-full bg-action-danger ring-2 ring-bg-surface" />
        )}
      </span>
      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-[44px] z-40 flex w-[380px] flex-col rounded-[14px] border border-border-default bg-bg-surface-raised p-1.5 shadow-float"
        >
          <header className="flex items-center justify-between px-2.5 py-2">
            <span className="text-label-13 text-text-primary">Notifications</span>
            {unread > 0 && (
              <button
                type="button"
                className="text-label-13 text-text-primary hover:underline"
                onClick={() => {
                  setUnread(0);
                  setNotes((list) => list && list.map((x) => ({ ...x, read: true })));
                  markRead();
                }}
              >
                Mark all read
              </button>
            )}
          </header>
          {notes === null ? (
            <div className="flex flex-col gap-1.5 p-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-bg-subtle" />
              ))}
            </div>
          ) : notes.length === 0 || notes.every((n) => n.read) ? (
            <div className="flex flex-col items-center gap-1.5 px-6 pb-6 pt-2 text-center">
              <Illustration name="notifications-none" />
              <span className="text-title-17 text-text-primary">You&apos;re all caught up</span>
              <span className="text-body-15 text-text-secondary">Comments, reactions and team news show up here.</span>
              {notes.length > 0 && <span className="text-caption-12 text-text-tertiary">Older ones are below.</span>}
            </div>
          ) : null}
          {notes && notes.length > 0 && (
            <ul className="flex max-h-[420px] flex-col gap-0.5 overflow-y-auto">
              {notes.map((n) => {
                const who = (n.actor && names[n.actor]) || "Depod";
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => go(n)}
                      className={cn("flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-bg-hover", !n.read && "bg-bg-subtle")}
                    >
                      <Avatar initials={initialsOf(who)} size={24} />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-body-15 text-text-primary">{n.text}</span>
                        <span className="text-caption-12 text-text-tertiary">{ago(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
