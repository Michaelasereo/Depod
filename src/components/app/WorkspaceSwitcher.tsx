"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { Button } from "../ui/Button";
import { Icon } from "../icon/Icon";
import { switchWorkspace } from "@/app/workspace/actions";

export type SwitcherItem = { id: string; label: string; plan: string; kind: "personal" | "team"; logo: string | null };

/* Figma 50 Workspace switcher. */
export function WorkspaceSwitcher({ items, currentId, label }: { items: SwitcherItem[]; currentId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const pick = (id: string) => {
    setOpen(false);
    if (id === currentId) return;
    start(async () => {
      await switchWorkspace(id);
      router.push("/home");
      router.refresh();
    });
  };

  return (
    <div ref={ref} className="relative">
      <Button variant="secondary" trailingIcon="chevron-down" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} disabled={pending}>
        {label}
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-[44px] z-40 flex w-[272px] flex-col gap-0.5 rounded-[14px] border border-border-default bg-bg-surface-raised p-1.5 shadow-float"
        >
          <p className="px-2.5 pb-1 pt-1.5 text-caption-12 text-text-tertiary">Workspaces</p>
          {items.map((w) => {
            const on = w.id === currentId;
            return (
              <button
                key={w.id}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => pick(w.id)}
                className={cn("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-bg-hover", on && "bg-bg-hover")}
              >
                <span
                  className={cn("size-8 shrink-0 rounded-lg bg-cover bg-center", w.kind === "personal" ? "bg-bg-subtle" : "bg-action-primary")}
                  style={w.logo ? { backgroundImage: `url("${w.logo}")` } : undefined}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-label-13 text-text-primary">{w.label}</span>
                  <span className="text-caption-12 text-text-tertiary">{w.plan}</span>
                </span>
                {on && <Icon name="check" />}
              </button>
            );
          })}
          <span className="my-1 h-px bg-border-default" />
          <button
            type="button"
            role="menuitem"
            onClick={() => router.push("/new-team")}
            className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-label-13 text-text-primary hover:bg-bg-hover"
          >
            <Icon name="plus" />
            Create team workspace
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => router.push("/settings/workspace")}
            className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-label-13 text-text-primary hover:bg-bg-hover"
          >
            <Icon name="sliders" />
            Workspace settings
          </button>
        </div>
      )}
    </div>
  );
}
