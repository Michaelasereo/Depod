"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { bentoHeight, tileRect, colsOf, gridWidth, type Crop, type StarterLayout, type Tile } from "@/lib/bento/layout";
import { STARTERS } from "@/lib/bento/doc";
import { Icon } from "../icon/Icon";
import { Button, IconButton } from "../ui/Button";
import { Badge, CommentPin } from "../ui/display";
import { Menu, MenuDivider, MenuItem } from "../ui/overlays";
import { CropTile, TileImage } from "./CropTile";
import { Illustration } from "../illustration/Illustration";
import type { CanvasImage } from "./types";

/* Figma 4 · Bento: header (Auto-arranged, Shuffle, Settings), the bento frame, tiles (20a, 22, 39a, 39b). */
export const BENTO_WIDTH = 728;
const PAD = 12;
export const GAP = 8;
export const ROW_H = 196;

function useClickAway(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("pointerdown", h);
    window.addEventListener("keydown", k);
    return () => {
      window.removeEventListener("pointerdown", h);
      window.removeEventListener("keydown", k);
    };
  }, [open, close]);
  return ref;
}

/* 22: the four starter layouts as small diagrams. Picked cards turn white with grey tiles (22a). */
function StarterDiagram({ id, on }: { id: StarterLayout; on: boolean }) {
  const box = cn("rounded-md", on ? "bg-bg-subtle" : "bg-bg-surface");
  const cls: Record<StarterLayout, React.ReactNode> = {
    "hero-left": (
      <div className="grid h-full grid-cols-[1.9fr_1fr] gap-1.5">
        <div className={box} />
        <div className="grid gap-1.5">
          <div className={box} />
          <div className={box} />
        </div>
      </div>
    ),
    "hero-top": (
      <div className="grid h-full grid-rows-[1fr_1fr] gap-1.5">
        <div className={box} />
        <div className="grid grid-cols-3 gap-1.5">
          <div className={box} />
          <div className={box} />
          <div className={box} />
        </div>
      </div>
    ),
    "even-grid": (
      <div className="grid h-full grid-cols-3 grid-rows-2 gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={box} />
        ))}
      </div>
    ),
    mosaic: (
      <div className="grid h-full grid-cols-[0.6fr_1fr_1fr] grid-rows-2 gap-1.5">
        <div className={cn(box, "row-span-2")} />
        <div className={cn(box, "col-span-2")} />
        <div className={box} />
        <div className={box} />
      </div>
    ),
  };
  return (
    <div className={cn("h-[200px] w-full rounded-2xl border-2 p-2.5", on ? "border-border-focus bg-bg-surface" : "border-transparent bg-bg-subtle")}>
      {cls[id]}
    </div>
  );
}

/*
 * 22 / 22a: pick with the radios, then Continue. 22b: the same picker reopened from Settings,
 * with the current layout picked and Cancel.
 */
export function StarterPicker({
  value,
  onContinue,
  onCancel,
}: {
  /** null the first time: nothing is picked and Continue waits. */
  value: StarterLayout | null;
  onContinue: (s: StarterLayout) => void;
  onCancel?: () => void;
}) {
  const [choice, setChoice] = useState<StarterLayout | null>(value);
  const changing = !!onCancel;
  return (
    <div className="flex flex-col gap-6 p-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-heading-20 text-text-primary">{changing ? "Change starter layout" : "Pick a starter layout"}</h2>
        <p className="text-body-15 text-text-secondary">
          {changing
            ? "Your images re-arrange into the new layout. Locked tiles stay where they are."
            : "It re-arranges itself as you add images. You can change it later in Settings."}
        </p>
      </div>
      <div role="radiogroup" aria-label="Starter layout" className="grid grid-cols-2 gap-x-4 gap-y-5">
        {STARTERS.map((s) => {
          const on = choice === s.id;
          return (
            <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => setChoice(s.id)} className="flex flex-col gap-2 text-left">
              <StarterDiagram id={s.id} on={on} />
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={cn(
                    "inline-block size-[18px] shrink-0 rounded-full bg-bg-surface",
                    on ? "border-[5px] border-border-focus" : "border-[1.5px] border-border-strong",
                  )}
                />
                <span className="text-label-13 text-text-primary">{s.label}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button disabled={!choice} onClick={() => choice && onContinue(choice)}>
          Continue
        </Button>
      </div>
    </div>
  );
}

function TileView({
  tile,
  img,
  rect,
  canEdit,
  onLock,
  onMenu,
  onOpen,
  onCrop,
  pin,
  commentMode,
  onComment,
  editingBy,
}: {
  /** 20g: double-click starts cropping when the tile can be edited. */
  onCrop?: () => void;
  tile: Tile;
  img?: CanvasImage;
  rect: { left: number; top: number; width: number; height: number };
  canEdit: boolean;
  onLock: () => void;
  onMenu: (rect: DOMRect) => void;
  onOpen: () => void;
  /** Open comments on this tile (17). */
  pin?: number;
  commentMode?: boolean;
  onComment?: () => void;
  /** 42: someone else is on this tile. */
  editingBy?: string;
}) {
  // 41b: no image, or its file didn't load.
  const [broken, setBroken] = useState<string | null>(null);
  const missing = !img || broken === img.url;
  return (
    <div
      className={cn(
        "group absolute rounded-xl",
        missing ? "bg-status-danger-bg" : "bg-bg-subtle",
        commentMode && "cursor-copy",
        editingBy && "outline-2 outline-offset-0 outline-border-focus",
      )}
      style={rect}
      onDoubleClick={canEdit && onCrop && !missing ? onCrop : onOpen}
      onClick={commentMode ? onComment : undefined}
    >
      <div className="absolute inset-0 overflow-hidden rounded-xl">
        {img && !missing && <TileImage img={img} rect={rect} crop={tile.crop} onError={() => setBroken(img.url)} />}
      </div>
      {editingBy && (
        <span className="absolute -top-2.5 left-2 z-10">
          <Badge type="inverse">{editingBy}</Badge>
        </span>
      )}
      {!!pin && (
        <button
          type="button"
          aria-label={`${pin} comment${pin === 1 ? "" : "s"}`}
          onClick={(e) => (e.stopPropagation(), onComment?.())}
          className="absolute bottom-2 left-2 z-10"
        >
          <CommentPin count={pin} />
        </button>
      )}
      {missing && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-caption-12 text-text-danger">
          <Icon name="alert" />
          Image missing
        </span>
      )}
      {tile.locked && (
        <span className="absolute left-2 top-2">
          <Badge type="inverse" icon="lock">
            Locked
          </Badge>
        </span>
      )}
      {canEdit && (
        <div className="absolute right-2 top-2 hidden rounded-[10px] border border-border-default bg-bg-surface-raised p-0.5 shadow-float group-hover:flex has-[[aria-expanded=true]]:flex">
          <IconButton icon={tile.locked ? "unlock" : "lock"} label={tile.locked ? "Unlock tile" : "Lock tile"} size="small" onClick={onLock} />
          <IconButton icon="comment" label="Comment" size="small" onClick={(e) => (e.stopPropagation(), onComment?.())} />
          <IconButton icon="more" label="More" size="small" onClick={(e) => onMenu((e.currentTarget as HTMLElement).getBoundingClientRect())} />
        </div>
      )}
    </div>
  );
}

export function BentoPanel({
  tiles,
  images,
  starter,
  showPicker,
  canEdit,
  onShuffle,
  onStarter,
  onLock,
  onRemove,
  onReplace,
  onOpen,
  onCrop,
  onDropImages,
  onAddAll,
  hasReferences,
  toast,
  width = BENTO_WIDTH,
  title = "Bento",
  badge = "Auto-arranged",
  allowStarter = true,
  emptyTitle = "Your bento is empty",
  emptyBody = "Select references and press Add to bento, or add them all.",
  footer,
  headerExtra,
  actionsExtra,
  frameClassName,
  pins,
  commentMode,
  onComment,
  editing,
}: {
  /** Badges after the title: "Ada is editing" (42), "Direction" (44b). */
  headerExtra?: React.ReactNode;
  /** Shown instead of Shuffle/Settings when the bento can't be edited. */
  actionsExtra?: React.ReactNode;
  frameClassName?: string;
  /** 17: open comment counts per tile, the comment tool, and where a comment goes (null = the whole bento). */
  pins?: Map<string, number>;
  commentMode?: boolean;
  onComment?: (imageId: string | null) => void;
  /** 42: tile → name of the person on it. */
  editing?: Map<string, string>;
  tiles: Tile[];
  images: Map<string, CanvasImage>;
  starter: StarterLayout;
  showPicker: boolean;
  canEdit: boolean;
  onShuffle: () => void;
  onStarter: (s: StarterLayout) => void;
  onLock: (imageId: string, locked: boolean) => void;
  onRemove: (imageId: string) => void;
  onReplace: (imageId: string) => void;
  onOpen: (imageId: string) => void;
  /** 20g: save a tile's crop (null = back to centred). Without it tiles can't be cropped. */
  onCrop?: (imageId: string, crop: Crop | null) => void;
  onDropImages: (ids: string[]) => void;
  onAddAll: () => void;
  hasReferences: boolean;
  toast: (msg: string) => void;
  /** The project bento (05) is narrower and has no starter layout. */
  width?: number;
  title?: string;
  badge?: string;
  allowStarter?: boolean;
  emptyTitle?: string;
  emptyBody?: string;
  footer?: React.ReactNode;
}) {
  const [settings, setSettings] = useState(false);
  const [changing, setChanging] = useState(false);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [over, setOver] = useState(false);
  const [cropping, setCropping] = useState<string | null>(null);
  const settingsRef = useClickAway(settings, () => setSettings(false));
  const menuRef = useClickAway(!!menu, () => setMenu(null));
  const frameRef = useRef<HTMLDivElement>(null);

  // `width` is the size of a 4-column bento; a wider bento (20i) adds columns at the same cell size.
  const k = width / BENTO_WIDTH;
  const cols = colsOf(tiles);
  const panelWidth = Math.round((gridWidth(cols) + PAD * 2) * k);
  const inner = panelWidth - PAD * 2;
  const rowH = Math.round(ROW_H * k);
  const height = Math.max(bentoHeight(tiles, { gap: GAP, rowHeight: rowH }), 0);
  const allLocked = tiles.length > 0 && tiles.every((t) => t.locked);
  const menuTile = menu ? tiles.find((t) => t.imageId === menu.id) : undefined;

  return (
    <section aria-label="Bento" className="flex flex-col gap-3" style={{ width: panelWidth }}>
      <header className="flex h-7 items-center justify-between">
        <span className="flex items-center gap-2.5">
          <span className="text-label-13 text-text-primary">{title}</span>
          {tiles.length > 0 && badge && <Badge>{badge}</Badge>}
          {headerExtra}
        </span>
        {!canEdit && actionsExtra}
        {canEdit && tiles.length > 0 && (
          <span className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="small"
              leadingIcon="shuffle"
              className={cn(allLocked && "opacity-40")}
              aria-disabled={allLocked}
              onClick={() => (allLocked ? toast("All tiles are locked. Unlock one to shuffle.") : onShuffle())}
            >
              Shuffle
            </Button>
            {allowStarter && (
              <div ref={settingsRef} className="relative">
                <Button variant="ghost" size="small" leadingIcon="sliders" aria-expanded={settings} onClick={() => setSettings(!settings)}>
                  Settings
                </Button>
                {settings && (
                  <div className="absolute right-0 top-9 z-20">
                    <Menu>
                      <MenuItem
                        icon="grid"
                        onSelect={() => {
                          setSettings(false);
                          setChanging(true);
                        }}
                      >
                        Change starter layout
                      </MenuItem>
                    </Menu>
                  </div>
                )}
              </div>
            )}
          </span>
        )}
      </header>

      <div
        ref={frameRef}
        className={cn(
          "relative rounded-3xl border bg-bg-surface",
          over ? "border-border-focus" : "border-border-default",
          commentMode && "cursor-copy",
          frameClassName,
        )}
        onClick={(e) => commentMode && e.target === e.currentTarget && onComment?.(null)}
        style={{
          padding: PAD,
          minHeight: showPicker || changing || tiles.length === 0 ? 400 : undefined,
        }}
        onDragOver={(e) => {
          if (!canEdit || !e.dataTransfer.types.includes("application/x-depod-images")) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          setOver(false);
          const raw = e.dataTransfer.getData("application/x-depod-images");
          if (!raw) return;
          e.preventDefault();
          e.stopPropagation();
          onDropImages(JSON.parse(raw));
        }}
      >
        {showPicker ? (
          <StarterPicker value={null} onContinue={onStarter} />
        ) : changing ? (
          <StarterPicker
            value={starter}
            onCancel={() => setChanging(false)}
            onContinue={(s) => {
              setChanging(false);
              if (s !== starter) onStarter(s);
            }}
          />
        ) : tiles.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-10 py-16 text-center">
            <Illustration name="moodboard-bento" />
            <div className="h-2" />
            <h2 className="text-heading-20 text-text-primary">{emptyTitle}</h2>
            <p className="max-w-[300px] text-body-15 text-text-secondary">{emptyBody}</p>
            {canEdit && hasReferences && (
              <>
                <div className="h-2" />
                <Button onClick={onAddAll}>Add all to bento</Button>
              </>
            )}
          </div>
        ) : (
          <div className="relative" style={{ height }}>
            {tiles.map((t) => (
              <TileView
                key={t.imageId}
                tile={t}
                img={images.get(t.imageId)}
                rect={tileRect(t, { width: inner, cols, gap: GAP, rowHeight: rowH })}
                canEdit={canEdit && !commentMode}
                pin={pins?.get(t.imageId)}
                commentMode={commentMode}
                onComment={onComment ? () => onComment(t.imageId) : undefined}
                editingBy={editing?.get(t.imageId)}
                onLock={() => onLock(t.imageId, !t.locked)}
                onOpen={() => onOpen(t.imageId)}
                onCrop={onCrop ? () => setCropping(t.imageId) : undefined}
                onMenu={(r) => {
                  const f = frameRef.current!.getBoundingClientRect();
                  const scale = f.width / panelWidth;
                  setMenu({
                    id: t.imageId,
                    x: (r.right - f.left) / scale,
                    y: (r.bottom - f.top) / scale + 4,
                  });
                }}
              />
            ))}
            {cropping && onCrop && canEdit && images.get(cropping) && tiles.some((t) => t.imageId === cropping) && (
              <CropTile
                key={cropping}
                img={images.get(cropping)!}
                rect={tileRect(
                  tiles.find((t) => t.imageId === cropping)!,
                  { width: inner, cols, gap: GAP, rowHeight: rowH },
                )}
                initial={tiles.find((t) => t.imageId === cropping)!.crop}
                scale={() => (frameRef.current ? frameRef.current.getBoundingClientRect().width / panelWidth : 1)}
                onCancel={() => setCropping(null)}
                onDone={(c) => {
                  onCrop(cropping, c);
                  setCropping(null);
                }}
              />
            )}
          </div>
        )}

        {menu && menuTile && (
          <div ref={menuRef} className="absolute z-20" style={{ left: Math.min(menu.x - 234, width - 246), top: menu.y }}>
            <Menu>
              {onComment && (
                <MenuItem icon="comment" onSelect={() => (setMenu(null), onComment(menu.id))}>
                  Comment
                </MenuItem>
              )}
              {onCrop && (
                <MenuItem icon="crop" onSelect={() => (setMenu(null), setCropping(menu.id))}>
                  Crop
                </MenuItem>
              )}
              <MenuItem icon="image" onSelect={() => (setMenu(null), onReplace(menu.id))}>
                Replace image
              </MenuItem>
              <MenuItem icon={menuTile.locked ? "unlock" : "lock"} onSelect={() => (setMenu(null), onLock(menu.id, !menuTile.locked))}>
                {menuTile.locked ? "Unlock" : "Lock"}
              </MenuItem>
              <MenuDivider />
              <MenuItem icon="trash" danger onSelect={() => (setMenu(null), onRemove(menu.id))}>
                Remove from bento
              </MenuItem>
            </Menu>
          </div>
        )}
      </div>
      {footer}
    </section>
  );
}
