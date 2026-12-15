"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { TileImage } from "./CropTile";
import { arrange, bentoHeight, setLocked, tileRect, type Tile, setCrop, type Crop, colsOf, gridWidth } from "@/lib/bento/layout";
import type { BentoDoc } from "@/lib/bento/doc";
import { Badge, Toast } from "../ui/display";
import { Button } from "../ui/Button";
import { EmptyState, Menu, MenuItem } from "../ui/overlays";
import { AddExistingDialog, NewMoodboardDialog } from "../app/moodboard-dialogs";
import { CanvasNavLeft, CanvasNavRight, SharedNavRight, Toolbar, Zoom, type CanvasTool } from "./chrome";
import type { SharedMode } from "./MoodboardCanvas";
import { BentoPanel } from "./BentoPanel";
import { ReplaceImage } from "./dialogs";
import { ShareDialog } from "./ShareDialog";
import { useViewport } from "./useViewport";
import type { CanvasImage, DirectionVersion, ProjectApi, ProjectBoard, ProjectData, ReactionRow, ShareState } from "./types";
import { ReactionBar } from "./Reactions";
import { CommentsPanel, type Target } from "./CommentsPanel";
import { useComments } from "./useComments";
import { initialsOf } from "@/lib/format";
import { useLive } from "./useLive";
import { LiveCursors } from "./LiveCursors";
import { Modal } from "../ui/overlays";
import { Scrim } from "./dialogs";
import { Icon } from "../icon/Icon";

/*
 * The project canvas (Figma 05, 23 empty).
 * Moodboard cards on the left; click images to select them (or drag them) into the project bento on the right.
 */
const WORLD_W = 1440;
const LEFT = 48;
const TOP = 96;
const CARD_W = 372;
const CARD_GAP = 20;
const BENTO_X = 872;
const BENTO_W = 520;

/** One moodboard as a card: its bento, small. Images are selectable and draggable. */
function BoardCard({
  board,
  selected,
  canEdit,
  onToggle,
  selectedIds,
  linked = true,
  reactions,
}: {
  reactions?: React.ReactNode;
  linked?: boolean;
  board: ProjectBoard;
  selected: Set<string>;
  canEdit: boolean;
  onToggle: (id: string) => void;
  selectedIds: () => string[];
}) {
  const inner = CARD_W - 24;
  // A wide moodboard (20i) shows whole in the card, at smaller cells.
  const cols = colsOf(board.tiles);
  const rowH = Math.round((196 * inner) / gridWidth(cols));
  const h = bentoHeight(board.tiles, { gap: 6, rowHeight: rowH });
  const byId = new Map(board.images.map((i) => [i.id, i]));
  return (
    <article className="flex flex-col gap-3 rounded-[20px] border border-border-default bg-bg-surface p-3" style={{ width: CARD_W }}>
      <header className="flex h-7 items-center justify-between px-0.5">
        {linked ? (
          <Link href={`/m/${board.id}`} className="truncate text-label-13 text-text-primary hover:underline">
            {board.name}
          </Link>
        ) : (
          <span className="truncate text-label-13 text-text-primary">{board.name}</span>
        )}
        {reactions}
      </header>
      {board.tiles.length === 0 ? (
        <div className="flex h-[160px] flex-col items-center justify-center gap-1 rounded-xl bg-bg-subtle text-center">
          <span className="text-label-13 text-text-primary">No bento yet</span>
          {linked && (
            <Link href={`/m/${board.id}`} className="text-caption-12 text-text-secondary underline">
              Open the moodboard to build one
            </Link>
          )}
        </div>
      ) : (
        <div className="relative" style={{ height: h }}>
          {board.tiles.map((t) => {
            const img = byId.get(t.imageId);
            const r = tileRect(t, { width: inner, cols, gap: 6, rowHeight: rowH });
            const on = selected.has(t.imageId);
            return (
              <button
                key={t.imageId}
                type="button"
                aria-pressed={on}
                aria-label={img?.name ?? "Image"}
                disabled={!canEdit || !img}
                draggable={canEdit && !!img}
                onDragStart={(e) => {
                  const ids = on ? selectedIds() : [t.imageId];
                  e.dataTransfer.setData("application/x-depod-images", JSON.stringify(ids));
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => onToggle(t.imageId)}
                className={cn(
                  "absolute overflow-hidden rounded-lg bg-bg-subtle bg-cover bg-center",
                  canEdit && "cursor-pointer",
                  on && "outline-2 outline-offset-0 outline-border-focus",
                )}
                style={r}
              >
                {img && <TileImage img={img} rect={r} crop={t.crop} />}
              </button>
            );
          })}
        </div>
      )}
    </article>
  );
}

export function ProjectCanvas({ data, api, shared }: { data: ProjectData; api: ProjectApi; shared?: SharedMode }) {
  const router = useRouter();
  const [doc, setDoc] = useState<BentoDoc>(data.doc);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tool, setTool] = useState<CanvasTool>(shared ? "hand" : "select");
  const [replacing, setReplacing] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"share" | "new" | "existing" | null>(null);
  const [share, setShare] = useState<ShareState>(data.share);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; action?: { label: string; run: () => void } } | null>(null);
  const [reactions, setReactions] = useState<ReactionRow[]>(data.reactions ?? []);
  const [locked, setLockedState] = useState(!!data.locked);
  const [versions, setVersions] = useState<DirectionVersion[]>(data.versions ?? []);
  const [viewing, setViewing] = useState<DirectionVersion | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [confirm, setConfirm] = useState<"lock" | "unlock" | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [thread, setThread] = useState<string | null>(null);
  const [composing, setComposing] = useState<Target | null>(null);
  const collab = !!data.collab && !!data.me && !shared;
  const comments = useComments(data.bentoId, collab);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showToast = useCallback((msg: string, action?: { label: string; run: () => void }) => {
    setToast({ msg, action });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), action ? 5000 : 3200);
  }, []);

  const images = useMemo(() => new Map<string, CanvasImage>(data.boards.flatMap((b) => b.images.map((i) => [i.id, i] as const))), [data.boards]);
  const boardOf = useMemo(() => new Map(data.boards.flatMap((b) => b.images.map((i) => [i.id, b.name] as const))), [data.boards]);
  const inBento = useMemo(() => new Set(doc.tiles.map((t) => t.imageId)), [doc.tiles]);

  const live = useLive({
    enabled: collab,
    bentoId: data.bentoId,
    me: data.me,
    onDoc: setDoc,
    onReaction: (r) => {
      if (!data.boards.some((b) => b.id === r.boardId)) return;
      setReactions((list) => {
        const rest = list.filter((x) => !(x.boardId === r.boardId && x.emoji === r.emoji && x.userId === r.userId));
        return r.on ? [...rest, { boardId: r.boardId, emoji: r.emoji, userId: r.userId }] : rest;
      });
    },
  });
  const liveSaved = live.saved;
  useEffect(() => {
    if (!collab) return;
    const c = new URLSearchParams(window.location.search).get("c");
    if (c) queueMicrotask(() => (setCommentsOpen(true), setThread(c)));
  }, [collab]);

  // ── Saving ────────────────────────────────────────────────────────────────
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useCallback(
    (next: BentoDoc) => {
      liveSaved(next);
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => api.saveBento(next).catch(() => showToast("Couldn't save. Check your connection.")), 400);
    },
    [api, showToast, liveSaved],
  );

  const relayout = useCallback(
    (ids: string[], opts: { seed?: number; previous?: Tile[] } = {}) => {
      setDoc((d) => {
        const list = ids.map((id) => images.get(id)).filter((i): i is CanvasImage => !!i);
        const seed = opts.seed ?? d.seed;
        const tiles = arrange(
          list.map((i) => ({ id: i.id, ratio: i.width / i.height })),
          { starter: "hero-left", seed, previous: opts.previous ?? d.tiles },
        );
        const next: BentoDoc = { v: 1, seed, tiles };
        save(next);
        return next;
      });
    },
    [images, save],
  );

  const bentoIds = () => doc.tiles.map((t) => t.imageId);
  // 46: a locked direction can't change; owners get a way to unlock.
  const blocked = () => {
    if (!locked) return false;
    showToast("The direction is locked. Only an owner can unlock it.", data.isOwner ? { label: "Unlock", run: () => setConfirm("unlock") } : undefined);
    return true;
  };
  const addToBento = (ids: string[]) => {
    if (blocked()) return setSelected(new Set());
    const fresh = ids.filter((id) => !inBento.has(id) && images.has(id));
    setSelected(new Set());
    if (!fresh.length) {
      if (ids.length) showToast("Those images are already in the project bento.");
      return;
    }
    relayout([...bentoIds(), ...fresh]);
  };
  const remove = (id: string) =>
    relayout(
      bentoIds().filter((x) => x !== id),
      { previous: doc.tiles.filter((t) => t.imageId !== id) },
    );
  const lock = (id: string, locked: boolean) =>
    setDoc((d) => {
      const next = { ...d, tiles: setLocked(d.tiles, id, locked) };
      save(next);
      return next;
    });
  // 20g: a tile's crop.
  const cropTile = (id: string, crop: Crop | null) =>
    setDoc((d) => {
      const next = { ...d, tiles: setCrop(d.tiles, id, crop) };
      save(next);
      return next;
    });
  const replaceTile = (oldId: string, newId: string) => {
    setDoc((d) => {
      const tiles = d.tiles.some((t) => t.imageId === newId)
        ? d.tiles.map((t) =>
            t.imageId === oldId ? { ...t, imageId: newId, crop: undefined } : t.imageId === newId ? { ...t, imageId: oldId, crop: undefined } : t,
          )
        : d.tiles.map((t) => (t.imageId === oldId ? { ...t, imageId: newId, crop: undefined } : t));
      const next = { ...d, tiles };
      save(next);
      return next;
    });
    setReplacing(null);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest?.("[data-menu]") && setMenuOpen(false);
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menuOpen]);

  // ── Viewport ──────────────────────────────────────────────────────────────
  const cols: ProjectBoard[][] = [[], []];
  const colH = [0, 0];
  for (const b of data.boards) {
    const c = colH[0] <= colH[1] ? 0 : 1;
    cols[c].push(b);
    const inner = CARD_W - 24;
    colH[c] +=
      64 +
      (b.tiles.length
        ? bentoHeight(b.tiles, {
            gap: 6,
            rowHeight: Math.round((196 * inner) / 704),
          })
        : 160) +
      CARD_GAP;
  }
  const rowH = Math.round((196 * BENTO_W) / 728);
  const bentoH = 40 + (doc.tiles.length ? bentoHeight(doc.tiles, { gap: 8, rowHeight: rowH }) + 24 : 400) + 40;
  const worldH = TOP + Math.max(...colH, bentoH) + 140;
  // 20i: a wider project bento widens the world, and the canvas zooms out to fit it.
  const worldW = Math.max(WORLD_W, BENTO_X + Math.round(((gridWidth(colsOf(viewing ? viewing.tiles : doc.tiles)) + 24) * BENTO_W) / 728) + 48);
  const { ref: viewportRef, view, panning, grab, zoomIn, zoomOut, handlers } = useViewport({ width: worldW, height: Math.min(worldH, 900) }, tool === "hand");

  const toggleReaction = (boardId: string, emoji: string, on: boolean) => {
    if (!data.me || !api.react) return;
    const me = data.me.id;
    setReactions((list) =>
      on ? [...list, { boardId, emoji, userId: me }] : list.filter((r) => !(r.boardId === boardId && r.emoji === emoji && r.userId === me)),
    );
    api.react(boardId, emoji, on).catch(() => {
      setReactions((list) =>
        on ? list.filter((r) => !(r.boardId === boardId && r.emoji === emoji && r.userId === me)) : [...list, { boardId, emoji, userId: me }],
      );
      showToast("Couldn't save your reaction. Try again.");
    });
  };
  const nameOf = (id: string) => comments.names.get(id) ?? data.names?.[id] ?? "Someone";
  const shownTiles = viewing ? viewing.tiles : doc.tiles;
  const tileOrder = [...shownTiles].sort((a, b) => a.y - b.y || a.x - b.x).map((t) => t.imageId);
  const placeOf = (imageId: string | null) => {
    if (!imageId) return "On the project bento";
    const n = tileOrder.indexOf(imageId);
    return n >= 0 ? `On tile ${n + 1}` : "On an image";
  };
  const lockedAt = versions[0]?.lockedAt;
  const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  const sources = [...new Set(doc.tiles.map((t) => boardOf.get(t.imageId)).filter(Boolean))] as string[];
  const empty = data.boards.length === 0;

  return (
    <div className="fixed inset-0 overflow-hidden bg-bg-canvas">
      {empty ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <EmptyState
            illustration="project-canvas"
            title="This project is empty"
            body="Add moodboards to compare them side by side, then build the project bento from the best images."
            actionLabel={data.canEdit && api.createMoodboard ? "New moodboard" : undefined}
            onAction={() => setDialog("new")}
            secondaryLabel={data.canEdit && api.addExisting ? "Add existing" : undefined}
            onSecondary={() => setDialog("existing")}
          />
        </div>
      ) : (
        <div
          ref={viewportRef}
          className={cn("absolute inset-0", grab && "cursor-grab", panning && "cursor-grabbing")}
          {...handlers}
          onPointerMove={(e) => {
            handlers.onPointerMove(e);
            if (!collab) return;
            const r = e.currentTarget.getBoundingClientRect();
            live.moveCursor({ x: (e.clientX - r.left - view.x) / view.zoom, y: (e.clientY - r.top - view.y) / view.zoom });
          }}
          onPointerLeave={() => collab && live.moveCursor(null)}
        >
          <div
            className="absolute left-0 top-0 origin-top-left"
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
              width: worldW,
              height: worldH,
              pointerEvents: grab ? "none" : undefined,
            }}
          >
            {collab && <LiveCursors cursors={live.cursors} zoom={view.zoom} />}
            <div className="absolute flex gap-5" style={{ left: LEFT, top: TOP }}>
              {cols.map((list, i) => (
                <div key={i} className="flex flex-col gap-5">
                  {list.map((b) => (
                    <BoardCard
                      key={b.id}
                      board={b}
                      selected={selected}
                      canEdit={data.canEdit}
                      linked={!shared}
                      reactions={
                        collab ? (
                          <ReactionBar
                            rows={reactions.filter((r) => r.boardId === b.id)}
                            me={data.me!.id}
                            nameOf={nameOf}
                            canReact={!!api.react}
                            onToggle={(emoji, on) => toggleReaction(b.id, emoji, on)}
                          />
                        ) : null
                      }
                      selectedIds={() => [...selected]}
                      onToggle={(id) =>
                        setSelected((s) => {
                          const n = new Set(s);
                          if (n.has(id)) n.delete(id);
                          else n.add(id);
                          return n;
                        })
                      }
                    />
                  ))}
                </div>
              ))}
            </div>
            <div className="absolute" style={{ left: BENTO_X, top: TOP - 4 }}>
              {viewing && (
                <div
                  className="absolute inset-x-3 z-10 flex items-center justify-between gap-3 rounded-xl bg-bg-inverse px-4 py-2.5 text-label-13 text-text-inverse shadow-float"
                  style={{ bottom: sources.length ? 52 : 12 }}
                >
                  <span>Viewing the {fmtDay(viewing.lockedAt)} version · read-only</span>
                  <button type="button" className="underline underline-offset-4" onClick={() => setViewing(null)}>
                    Back to current
                  </button>
                </div>
              )}
              <BentoPanel
                width={BENTO_W}
                title="Project bento"
                badge={sources.length ? `From ${sources.length} moodboard${sources.length === 1 ? "" : "s"}` : ""}
                allowStarter={false}
                emptyTitle="Build the project bento"
                emptyBody="Click images in the moodboards to select them, then add them here. You can drag them across too."
                tiles={shownTiles}
                images={images}
                starter="hero-left"
                showPicker={false}
                canEdit={data.canEdit && !locked && !viewing}
                headerExtra={
                  <>
                    {(locked || viewing) && <Badge type="inverse">Direction</Badge>}
                    {locked && lockedAt && !viewing && <Badge icon="lock">Locked · {fmtDay(lockedAt)}</Badge>}
                    {live.label && <Badge type="inverse">{live.label}</Badge>}
                  </>
                }
                frameClassName={locked && !viewing ? "border-2 border-border-focus" : undefined}
                pins={collab && !viewing ? comments.pins : undefined}
                commentMode={tool === "comment"}
                onComment={collab ? (id) => (setTool("comment"), setCommentsOpen(true), setThread(null), setComposing({ imageId: id })) : undefined}
                editing={live.editing}
                hasReferences={false}
                onShuffle={() =>
                  relayout(bentoIds(), {
                    seed: Math.floor(Math.random() * 1e9),
                  })
                }
                onStarter={() => {}}
                onLock={lock}
                onCrop={cropTile}
                onRemove={remove}
                onReplace={setReplacing}
                onOpen={() => {}}
                onDropImages={(ids) => (viewing ? showToast("You're viewing an old version. Go back to current to edit.") : addToBento(ids))}
                onAddAll={() => {}}
                toast={showToast}
                footer={
                  sources.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {sources.map((s) => (
                        <Badge key={s}>{s}</Badge>
                      ))}
                    </div>
                  )
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating chrome */}
      <div className="absolute left-4 top-4" data-menu>
        <CanvasNavLeft parent={shared ? `Shared by ${shared.by}` : undefined} current={data.name} onMenu={() => setMenuOpen((o) => !o)} />
        {menuOpen && (
          <div className="absolute left-0 top-[60px] z-30">
            <Menu>
              <MenuItem icon="grid" onSelect={() => router.push(shared && !shared.signedIn ? "/" : "/home")}>
                {shared && !shared.signedIn ? "Depod home" : "Home"}
              </MenuItem>
              {!shared && (
                <MenuItem icon="folder" onSelect={() => router.push("/projects")}>
                  Projects
                </MenuItem>
              )}
              {data.canEdit && api.createMoodboard && (
                <MenuItem icon="plus" onSelect={() => (setMenuOpen(false), setDialog("new"))}>
                  New moodboard
                </MenuItem>
              )}
            </Menu>
          </div>
        )}
      </div>
      <div className="absolute right-4 top-4">
        {shared ? (
          <SharedNavRight signedIn={shared.signedIn} initials={shared.initials} signInHref={shared.signInHref} />
        ) : (
          <CanvasNavRight
            people={
              collab && live.people.length
                ? [{ initials: initialsOf(data.me!.name), name: data.me!.name }, ...live.people.map((p) => ({ initials: initialsOf(p.name), name: p.name }))]
                : data.people
            }
            secondaryLabel="Share"
            onSecondary={() => setDialog("share")}
            leading={
              data.canEdit && api.addExisting ? (
                <Button variant="secondary" onClick={() => setDialog("existing")}>
                  Add existing
                </Button>
              ) : null
            }
            extra={
              collab && (versions.length > 0 || locked) ? (
                <Button variant="secondary" leadingIcon="history" aria-expanded={historyOpen} onClick={() => setHistoryOpen((o) => !o)}>
                  History
                </Button>
              ) : null
            }
            primaryLabel={collab && data.isOwner && !data.boards.length ? null : collab && data.isOwner ? (locked ? "Unlock" : "Lock as direction") : null}
            primaryIcon={locked ? "unlock" : "lock"}
            onPrimary={() => setConfirm(locked ? "unlock" : "lock")}
          />
        )}
      </div>
      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-3">
        {selected.size > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-border-default bg-bg-surface-raised py-1.5 pl-4 pr-1.5 shadow-float">
            <span className="whitespace-nowrap text-label-13 text-text-primary">{selected.size} selected</span>
            <Button variant="ghost" size="small" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <Button size="small" leadingIcon="plus" onClick={() => addToBento([...selected])}>
              Add to project bento
            </Button>
          </div>
        )}
        {toast && <Toast message={toast.msg} actionLabel={toast.action?.label} onAction={() => (toast.action?.run(), setToast(null))} />}
        <Toolbar
          active={tool}
          only={shared ? ["hand"] : ["select", "hand", "comment"]}
          onChange={(t) => {
            if (t === "comment") {
              if (!collab) return showToast("Comments come with teams.");
              setCommentsOpen(true);
            } else setComposing(null);
            setTool(t);
          }}
        />
      </div>
      {!empty && (
        <div className="absolute bottom-6 right-4">
          <Zoom percent={Math.round(view.zoom * 100)} onIn={zoomIn} onOut={zoomOut} />
        </div>
      )}

      {commentsOpen && collab && (
        <CommentsPanel
          comments={comments.comments}
          names={comments.names}
          thread={thread}
          composing={composing}
          placeOf={placeOf}
          onOpenThread={(id) => (setThread(id), setComposing(null))}
          onPost={async (body, imageId, parentId) => {
            const c = await comments.post(body, imageId, parentId, data.me!.id);
            setComposing(null);
            if (c && !parentId) setThread(c.id);
          }}
          onResolve={comments.resolve}
          onClose={() => (setCommentsOpen(false), setComposing(null), setThread(null), setTool("select"))}
        />
      )}

      {historyOpen && collab && (
        <aside
          aria-label="History"
          className="absolute right-4 top-[84px] z-30 flex w-[352px] flex-col gap-2 rounded-2xl border border-border-default bg-bg-surface p-4 shadow-float"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <header className="flex items-center justify-between">
            <h2 className="text-title-17 text-text-primary">History</h2>
            <button
              type="button"
              aria-label="Close history"
              onClick={() => (setHistoryOpen(false), setViewing(null))}
              className="text-icon-secondary hover:text-icon-primary"
            >
              <Icon name="close" />
            </button>
          </header>
          {[{ id: "current", lockedAt: "", by: "", tiles: doc.tiles } as DirectionVersion, ...versions].map((v) => {
            const isCurrent = v.id === "current";
            const on = isCurrent ? !viewing : viewing?.id === v.id;
            const first = [...v.tiles].sort((a, b) => a.y - b.y || a.x - b.x)[0];
            const thumb = first ? images.get(first.imageId)?.url : undefined;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                onClick={() => setViewing(isCurrent ? null : v)}
                className={cn(
                  "flex items-center gap-3 rounded-xl border p-2.5 text-left",
                  on ? "border-2 border-border-focus bg-bg-subtle" : "border-border-default hover:bg-bg-hover",
                )}
              >
                <span
                  className="h-10 w-14 shrink-0 rounded-lg bg-bg-subtle bg-cover bg-center"
                  style={thumb ? { backgroundImage: `url("${thumb}")` } : undefined}
                />
                <span className="flex flex-col">
                  <span className="text-label-13 text-text-primary">
                    {isCurrent ? "Current" : new Date(v.lockedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                  <span className="text-caption-12 text-text-tertiary">
                    {isCurrent ? (locked ? "Locked · the direction" : "Unlocked · editing") : `Locked by ${v.by.split(" ")[0]}`}
                  </span>
                </span>
              </button>
            );
          })}
        </aside>
      )}

      {confirm && (
        <Scrim onClose={() => setConfirm(null)}>
          <Modal
            title={confirm === "lock" ? "Lock as the chosen direction?" : "Unlock the direction?"}
            body={
              confirm === "lock"
                ? "Everyone in the project sees this bento first. It's saved as a version dated today, and nobody can edit it until an owner unlocks it."
                : `The ${lockedAt ? fmtDay(lockedAt) : "locked"} version stays in History. The team can edit the project bento again until you lock it.`
            }
            secondaryLabel="Cancel"
            onSecondary={() => setConfirm(null)}
            primaryLabel={confirm === "lock" ? "Lock direction" : "Unlock"}
            primaryIcon={confirm === "lock" ? "lock" : "unlock"}
            onPrimary={async () => {
              const which = confirm;
              setConfirm(null);
              try {
                if (which === "lock") {
                  if (!doc.tiles.length) return showToast("Add images to the project bento first.");
                  clearTimeout(saveTimer.current);
                  await api.saveBento(doc);
                  const v = await api.lock?.();
                  if (v) setVersions((list) => [v, ...list]);
                  setLockedState(true);
                  setViewing(null);
                } else {
                  await api.unlock?.();
                  setLockedState(false);
                }
              } catch {
                showToast(which === "lock" ? "Couldn't lock the direction. Only owners can." : "Couldn't unlock. Only owners can.");
              }
            }}
            onClose={() => setConfirm(null)}
          />
        </Scrim>
      )}

      {replacing && (
        <ReplaceImage
          candidates={[...images.values()].filter((i) => i.id !== replacing)}
          onClose={() => setReplacing(null)}
          onPick={(id) => replaceTile(replacing, id)}
        />
      )}
      {dialog === "share" && (
        <ShareDialog name={data.name} state={share} api={api.share} canEdit={data.canEdit} onChange={setShare} onClose={() => setDialog(null)} />
      )}
      {dialog === "new" && api.createMoodboard && (
        <NewMoodboardDialog
          projects={[{ id: data.id, name: data.name }]}
          defaultProjectId={data.id}
          onClose={() => setDialog(null)}
          onCreate={(name) => api.createMoodboard!(name)}
        />
      )}
      {dialog === "existing" && api.listAddCandidates && api.addExisting && (
        <AddExistingDialog
          projectName={data.name}
          load={api.listAddCandidates}
          onClose={() => setDialog(null)}
          onAdd={async (ids) => {
            const err = await api.addExisting!(ids);
            if (err) return err;
            setDialog(null);
            showToast(`Added ${ids.length} moodboard${ids.length === 1 ? "" : "s"}`);
          }}
        />
      )}
    </div>
  );
}
