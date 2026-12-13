"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { Icon } from "../icon/Icon";
import { Input } from "../ui/controls";
import { Modal } from "../ui/overlays";

/* Moodboard dialogs shared by Home and the canvas: 18 New moodboard, 38 Move, 30 Delete, 19 Plan limit. */

export function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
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

type Project = { id: string; name: string };

/* 18 New moodboard: Name and Project. */
export function NewMoodboardDialog({
  projects,
  defaultProjectId,
  onCreate,
  onClose,
}: {
  projects: Project[];
  defaultProjectId?: string;
  onCreate: (name: string, projectId: string | null) => Promise<string | void>;
  onClose: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <Overlay onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          start(async () => {
            const err = await onCreate(String(f.get("name") ?? ""), String(f.get("project") ?? "") || null);
            if (err) setError(err);
          });
        }}
      >
        <Modal
          title="New moodboard"
          secondaryLabel="Cancel"
          onSecondary={onClose}
          primaryLabel={pending ? "Creating…" : "Create moodboard"}
          primaryType="submit"
          onClose={onClose}
        >
          <label className="flex flex-col gap-2">
            <span className="text-label-13 text-text-primary">Name</span>
            <Input name="name" placeholder="Spring campaign" autoFocus maxLength={120} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-label-13 text-text-primary">Project</span>
            <span className="flex h-10 items-center gap-2 rounded-[10px] border border-border-strong bg-bg-surface px-3 text-body-15">
              <Icon name="folder" className="text-icon-secondary" />
              <select
                name="project"
                defaultValue={defaultProjectId ?? ""}
                className="min-w-0 flex-1 appearance-none bg-transparent text-text-primary outline-none"
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <Icon name="chevron-down" size={16} className="text-icon-secondary" />
            </span>
          </label>
          {error && <p className="text-caption-12 text-text-danger">{error}</p>}
        </Modal>
      </form>
    </Overlay>
  );
}

/* 38 Move moodboard to a project. */
export function MoveDialog({
  name,
  currentProjectId,
  projects,
  onMove,
  onClose,
}: {
  name: string;
  currentProjectId: string | null;
  projects: Project[];
  onMove: (projectId: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const options: Array<{ id: string | null; name: string }> = [...projects, { id: null, name: "No project" }];
  return (
    <Overlay onClose={onClose}>
      <Modal
        title={`Move ${name} to…`}
        secondaryLabel="Cancel"
        onSecondary={onClose}
        primaryLabel="Move"
        onPrimary={() => choice !== null && choice !== currentProjectId && start(() => onMove(choice === "" ? null : choice))}
        onClose={onClose}
      >
        <div role="radiogroup" className="flex flex-col gap-1">
          {options.map((p) => {
            const value = p.id ?? "";
            const current = (p.id ?? null) === currentProjectId;
            const on = choice === value;
            return (
              <button
                key={value || "none"}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={current || pending}
                onClick={() => setChoice(value)}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-[10px] px-3 text-left text-body-15",
                  on && "bg-bg-subtle",
                  current ? "text-text-tertiary" : "text-text-primary hover:bg-bg-hover",
                )}
              >
                <span
                  className={cn(
                    "size-[18px] shrink-0 rounded-full bg-bg-surface",
                    on ? "border-[5px] border-border-focus" : "border-[1.5px] border-border-strong",
                  )}
                />
                {p.name}
                {current && " (current)"}
              </button>
            );
          })}
        </div>
      </Modal>
    </Overlay>
  );
}

/* 30 Delete moodboard: type the name to confirm. */
export function DeleteMoodboardDialog({
  name,
  imageCount,
  onDelete,
  onClose,
}: {
  name: string;
  imageCount: number;
  onDelete: (typed: string) => Promise<string | void>;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const ok = typed.trim() === name.trim();
  return (
    <Overlay onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          start(async () => {
            const err = await onDelete(typed);
            if (err) setError(err);
          });
        }}
      >
        <Modal
          title={`Delete ${name}?`}
          body={`This deletes its ${imageCount} image${imageCount === 1 ? "" : "s"}, the bento and all comments. This can't be undone.`}
          secondaryLabel="Cancel"
          onSecondary={onClose}
          primaryLabel={pending ? "Deleting…" : "Delete moodboard"}
          primaryVariant="danger"
          primaryType="submit"
          onClose={onClose}
        >
          <label className="flex flex-col gap-2">
            <span className="text-label-13 text-text-primary">Type the moodboard name to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={name} autoFocus autoComplete="off" />
          </label>
          {error && <p className="text-caption-12 text-text-danger">{error}</p>}
        </Modal>
      </form>
    </Overlay>
  );
}

/* 19 Plan limit reached (images), and the same shape for moodboards. */
export function PlanLimitDialog({ kind, plan, onClose }: { kind: "images" | "moodboards"; plan: string; onClose: () => void }) {
  const router = useRouter();
  const copy =
    kind === "images"
      ? {
          title: "You've reached 50 images",
          body: "Free moodboards hold 50 images each. Upgrade to Pro for 500 per moodboard, or remove a few to keep adding.",
        }
      : {
          title: "You've reached 3 moodboards",
          body: "The Free plan holds 3 moodboards. Upgrade to Pro for unlimited moodboards, or delete one to start another.",
        };
  return (
    <Overlay onClose={onClose}>
      <Modal
        title={copy.title}
        body={plan === "free" ? copy.body : "You've reached this plan's limit. Remove a few to keep adding."}
        secondaryLabel="Not now"
        onSecondary={onClose}
        primaryLabel="See plans"
        onPrimary={() => router.push("/pricing")}
        onClose={onClose}
      />
    </Overlay>
  );
}

/* 47a Add existing moodboards to a project, 47b nothing to add. */
export type AddCandidate = { id: string; name: string; imageCount: number; fromProject: string | null; thumbs: string[] };

export function AddExistingDialog({
  projectName,
  load,
  onAdd,
  onClose,
}: {
  projectName: string;
  load: () => Promise<AddCandidate[]>;
  onAdd: (ids: string[]) => Promise<string | void>;
  onClose: () => void;
}) {
  const [items, setItems] = useState<AddCandidate[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    load()
      .then((c) => live && setItems(c))
      .catch(() => live && (setItems([]), setError("We couldn't load your moodboards. Close this and try again.")));
    return () => {
      live = false;
    };
  }, [load]);

  if (items && items.length === 0 && !error) {
    return (
      <Overlay onClose={onClose}>
        <Modal
          title="Nothing to add yet"
          body={`Every moodboard in this workspace is already in ${projectName}. Moodboards you make later will show up here.`}
          secondaryLabel="Close"
          onSecondary={onClose}
          onClose={onClose}
        />
      </Overlay>
    );
  }

  const n = picked.size;
  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Overlay onClose={onClose}>
      <Modal
        title={`Add moodboards to ${projectName}`}
        body="Pick the moodboards to bring into this project. One that is in another project moves here."
        secondaryLabel="Cancel"
        onSecondary={onClose}
        primaryLabel={pending ? "Adding…" : n > 0 ? `Add ${n} moodboard${n === 1 ? "" : "s"}` : "Add moodboards"}
        primaryDisabled={n === 0 || pending}
        onPrimary={() =>
          start(async () => {
            const err = await onAdd([...picked]);
            if (err) setError(err);
          })
        }
        onClose={onClose}
      >
        <div className="-mx-1 flex max-h-[360px] flex-col gap-1 overflow-y-auto px-1">
          {items === null
            ? [0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-[10px] bg-bg-subtle" />)
            : items.map((b) => {
                const on = picked.has(b.id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    disabled={pending}
                    onClick={() => toggle(b.id)}
                    className={cn(
                      "flex items-center gap-3 rounded-[10px] px-3 py-2 text-left",
                      on ? "bg-bg-subtle" : "hover:bg-bg-hover",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px]",
                        on ? "bg-action-primary text-action-on-primary" : "border-[1.5px] border-border-strong bg-bg-surface",
                      )}
                    >
                      {on && <Icon name="check" size={16} />}
                    </span>
                    <Thumb urls={b.thumbs} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-body-15 text-text-primary">{b.name}</span>
                      <span className="truncate text-caption-12 text-text-secondary">
                        {b.imageCount} image{b.imageCount === 1 ? "" : "s"} · {b.fromProject ? `Moves from ${b.fromProject}` : "Not in a project"}
                      </span>
                    </span>
                  </button>
                );
              })}
        </div>
        {error && <p className="text-caption-12 text-text-danger">{error}</p>}
      </Modal>
    </Overlay>
  );
}

/* 56×40: one image on the left, two stacked on the right. Empty slots stay neutral. */
function Thumb({ urls }: { urls: string[] }) {
  const cell = (i: number, cls: string) =>
    urls[i] ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={urls[i]} alt="" className={cn("object-cover", cls)} />
    ) : (
      <span className={cn("bg-bg-subtle", cls)} />
    );
  return (
    <span className="grid h-10 w-14 shrink-0 grid-cols-[34px_20px] grid-rows-2 gap-0.5 overflow-hidden rounded-md">
      {cell(0, "row-span-2 size-full")}
      {cell(1, "size-full")}
      {cell(2, "size-full")}
    </span>
  );
}
