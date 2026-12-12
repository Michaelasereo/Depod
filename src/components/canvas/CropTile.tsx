"use client";

import { useEffect, useRef, useState } from "react";
import { Button, IconButton } from "../ui/Button";
import { cropBox, MAX_ZOOM, MIN_ZOOM, type Crop } from "@/lib/bento/layout";
import type { CanvasImage } from "./types";

type Rect = { left: number; top: number; width: number; height: number };

/** The image inside a tile, filling it and placed by the tile's crop. */
export function TileImage({ img, rect, crop, onError }: { img: CanvasImage; rect: { width: number; height: number }; crop?: Crop; onError?: () => void }) {
  const b = cropBox(rect, { width: img.width || rect.width, height: img.height || rect.height }, crop);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={img.url}
      alt={img.name}
      draggable={false}
      onError={onError}
      className="absolute max-w-none select-none"
      style={{ left: b.left, top: b.top, width: b.width, height: b.height }}
    />
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const ZOOM_STEP = 0.25;

/**
 * 20g Crop a tile. The rest of the bento dims and the whole image shows faintly around the tile.
 * Drag inside the tile to move the image; the slider, the − and + buttons, the scroll wheel or the
 * arrow keys zoom and nudge. Done (or Enter, or a click outside) keeps it; Esc puts it back.
 */
export function CropTile({
  img,
  rect,
  initial,
  scale,
  onDone,
  onCancel,
}: {
  img: CanvasImage;
  rect: Rect;
  initial?: Crop;
  /** Canvas zoom, so a drag moves the image exactly under the pointer. */
  scale: () => number;
  onDone: (crop: Crop | null) => void;
  onCancel: () => void;
}) {
  const [crop, setCrop] = useState<Crop>(initial ?? { x: 0.5, y: 0.5, zoom: 1 });
  const win = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number; left: number; top: number } | null>(null);
  const natural = { width: img.width || rect.width, height: img.height || rect.height };
  const box = cropBox(rect, natural, crop);

  const finish = () => onDone(crop.zoom === 1 && crop.x === 0.5 && crop.y === 0.5 ? null : crop);
  const doneRef = useRef(finish);
  useEffect(() => {
    doneRef.current = finish;
  });

  // Moves the image so its top-left corner is at (left, top), within the tile's edges.
  const placeAt = (left: number, top: number, zoom = crop.zoom) => {
    const b = cropBox(rect, natural, { x: 0.5, y: 0.5, zoom });
    const spanX = rect.width - b.width;
    const spanY = rect.height - b.height;
    setCrop({ zoom, x: spanX ? clamp(left / spanX, 0, 1) : 0.5, y: spanY ? clamp(top / spanY, 0, 1) : 0.5 });
  };

  // Zoom around the middle of the tile.
  const zoomTo = (z: number) => {
    const zoom = clamp(Math.round(z * 100) / 100, MIN_ZOOM, MAX_ZOOM);
    const cx = (rect.width / 2 - box.left) / box.width;
    const cy = (rect.height / 2 - box.top) / box.height;
    const b = cropBox(rect, natural, { x: 0.5, y: 0.5, zoom });
    placeAt(rect.width / 2 - cx * b.width, rect.height / 2 - cy * b.height, zoom);
  };
  const zoomRef = useRef(zoomTo);
  useEffect(() => {
    zoomRef.current = zoomTo;
  });

  const cropRef = useRef(crop);
  useEffect(() => {
    cropRef.current = crop;
  });

  // The wheel zooms; it has to be a non-passive listener to stop the canvas scrolling.
  useEffect(() => {
    const el = win.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      zoomRef.current((cropRef.current?.zoom ?? 1) * Math.exp(-e.deltaY * 0.002));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    win.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") (e.preventDefault(), onCancel());
      if (e.key === "Enter") (e.preventDefault(), doneRef.current());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <>
      {/* Clicking the dimmed bento keeps the crop, like Done. */}
      <div className="absolute -inset-3 z-20 rounded-3xl bg-bg-overlay" onPointerDown={(e) => (e.stopPropagation(), finish())} />
      {/* The whole image, faint beyond the tile's edges. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={img.url}
        alt=""
        aria-hidden
        draggable={false}
        className="pointer-events-none absolute z-20 max-w-none select-none opacity-45"
        style={{ left: rect.left + box.left, top: rect.top + box.top, width: box.width, height: box.height }}
      />
      <div
        ref={win}
        role="slider"
        tabIndex={0}
        aria-label={`Crop ${img.name}. Drag or use the arrow keys to move, + and − to zoom.`}
        aria-valuemin={MIN_ZOOM * 100}
        aria-valuemax={MAX_ZOOM * 100}
        aria-valuenow={Math.round(crop.zoom * 100)}
        aria-valuetext={`${Math.round(crop.zoom * 100)}%`}
        className="absolute z-30 cursor-grab touch-none overflow-hidden rounded-xl outline-2 outline-offset-2 outline-border-focus outline active:cursor-grabbing"
        style={rect}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { px: e.clientX, py: e.clientY, left: box.left, top: box.top };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const s = scale() || 1;
          placeAt(d.left + (e.clientX - d.px) / s, d.top + (e.clientY - d.py) / s);
        }}
        onPointerUp={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 40 : 10;
          const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
          if (moves[e.key]) {
            e.preventDefault();
            placeAt(box.left + moves[e.key][0], box.top + moves[e.key][1]);
          } else if (e.key === "+" || e.key === "=") zoomTo(crop.zoom + ZOOM_STEP);
          else if (e.key === "-") zoomTo(crop.zoom - ZOOM_STEP);
        }}
      >
        <TileImage img={img} rect={rect} crop={crop} />
      </div>
      <div
        className="absolute z-30 flex items-center gap-2 rounded-[14px] bg-bg-surface p-2 shadow-float"
        style={{ left: rect.left + rect.width / 2, top: rect.top + rect.height + 14, transform: "translateX(-50%)" }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <IconButton icon="minus" label="Zoom the image out" size="small" onClick={() => zoomTo(crop.zoom - ZOOM_STEP)} disabled={crop.zoom <= MIN_ZOOM} />
        <input
          type="range"
          aria-label="Image zoom"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          onChange={(e) => zoomTo(Number(e.target.value))}
          className="h-1 w-[120px] cursor-pointer accent-[var(--action-primary)]"
        />
        <IconButton icon="plus" label="Zoom the image in" size="small" onClick={() => zoomTo(crop.zoom + ZOOM_STEP)} disabled={crop.zoom >= MAX_ZOOM} />
        <span className="h-5 w-px bg-border-default" />
        <Button variant="ghost" size="small" onClick={() => setCrop({ x: 0.5, y: 0.5, zoom: 1 })}>
          Reset
        </Button>
        <Button size="small" onClick={finish}>
          Done
        </Button>
      </div>
    </>
  );
}
