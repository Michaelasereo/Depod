"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "../icon/Icon";
import type { ReactionRow } from "./types";

/* Figma 43b Reaction picker and who reacted. Reactions are the icon set's own glyphs, so they match the UI. */
export const REACTIONS: Array<{ key: string; icon: IconName; label: string }> = [
  { key: "smile", icon: "smile", label: "Love it" },
  { key: "sparkle", icon: "sparkle", label: "Inspiring" },
  { key: "check", icon: "check", label: "Agree" },
  { key: "eye", icon: "eye", label: "Looking" },
  { key: "alert", icon: "alert", label: "Concern" },
];
const iconOf = (k: string) => REACTIONS.find((r) => r.key === k)?.icon ?? "smile";

const whoReacted = (names: string[]) =>
  names.length <= 2 ? names.join(" and ") : `${names.slice(0, 2).join(", ")} and ${names.length - 2} other${names.length === 3 ? "" : "s"}`;

export function ReactionBar({
  rows,
  me,
  nameOf,
  canReact,
  onToggle,
}: {
  rows: ReactionRow[];
  me: string;
  nameOf: (id: string) => string;
  canReact: boolean;
  onToggle: (emoji: string, on: boolean) => void;
}) {
  const [picker, setPicker] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picker) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setPicker(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [picker]);

  const voters = rows.filter((x) => x.emoji === "vote").map((x) => x.userId);
  const voted = voters.includes(me);
  const groups = REACTIONS.map((r) => ({ ...r, users: rows.filter((x) => x.emoji === r.key).map((x) => x.userId) })).filter((g) => g.users.length);

  return (
    <div ref={ref} className="relative flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      {(voters.length > 0 || canReact) && (
        <span className="group/v relative">
          <button
            type="button"
            aria-pressed={voted}
            aria-label={voted ? "Remove your vote" : "Vote for this board"}
            disabled={!canReact}
            onClick={() => onToggle("vote", !voted)}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-label-13",
              voted ? "border-action-primary bg-action-primary text-action-on-primary" : "border-border-default bg-bg-surface text-text-primary hover:bg-bg-hover",
            )}
          >
            {voters.length === 0 ? "Vote" : `${voters.length} ${voters.length === 1 ? "vote" : "votes"}`}
          </button>
          {voters.length > 0 && (
            <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-bg-inverse px-2.5 py-1.5 text-caption-12 text-text-inverse group-hover/v:block">
              {whoReacted(voters.map((u) => (u === me ? "You" : nameOf(u).split(" ")[0])))}
            </span>
          )}
        </span>
      )}
      {groups.map((g) => {
        const mine = g.users.includes(me);
        return (
          <span key={g.key} className="group/r relative">
            <button
              type="button"
              aria-pressed={mine}
              aria-label={`${g.label}: ${g.users.length}`}
              disabled={!canReact}
              onClick={() => onToggle(g.key, !mine)}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full border px-2 text-label-13 text-text-primary",
                mine ? "border-border-focus bg-bg-subtle" : "border-border-default bg-bg-surface hover:bg-bg-hover",
              )}
            >
              <Icon name={g.icon} size={16} />
              {g.users.length}
            </button>
            <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-bg-inverse px-2.5 py-1.5 text-caption-12 text-text-inverse group-hover/r:block">
              {whoReacted(g.users.map((u) => (u === me ? "You" : nameOf(u).split(" ")[0])))}
            </span>
          </span>
        );
      })}
      {canReact && (
        <button
          type="button"
          aria-label="Add a reaction"
          aria-expanded={picker}
          onClick={() => setPicker((p) => !p)}
          className="inline-flex size-7 items-center justify-center rounded-full border border-border-default bg-bg-surface text-icon-secondary hover:bg-bg-hover"
        >
          <Icon name="smile" size={16} />
        </button>
      )}
      {picker && (
        <div role="menu" className="absolute right-0 top-9 z-20 flex items-center gap-0.5 rounded-xl border border-border-default bg-bg-surface-raised p-1 shadow-float">
          {REACTIONS.map((r) => {
            const mine = rows.some((x) => x.emoji === r.key && x.userId === me);
            return (
              <button
                key={r.key}
                type="button"
                role="menuitemcheckbox"
                aria-checked={mine}
                aria-label={r.label}
                title={r.label}
                onClick={() => (onToggle(r.key, !mine), setPicker(false))}
                className={cn("inline-flex size-8 items-center justify-center rounded-lg hover:bg-bg-hover", mine && "bg-bg-subtle")}
              >
                <Icon name={r.icon} size={16} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export { iconOf };
