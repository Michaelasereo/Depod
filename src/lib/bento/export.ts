"use client";

import { bentoHeight, colsOf, cropBox, gridWidth, tileRect, type Tile } from "./layout";

/*
 * PNG export of the bento (Figma 15, 41a, 41b).
 * Sizes follow the Figma dialog: "1x" is twice the on-screen bento (1456 px wide for 4 columns), "2x" is four times.
 * A wider bento (20i) exports wider: the PNG keeps the shape you see.
 * Images fill their tiles and follow each tile's crop, like the canvas. Free plans always get the "Made with Depod" mark.
 */
const PAD = 12;
const GAP = 8;
const ROW_H = 196;
const RADIUS = 12;
const MAX_SIDE = 16384; // stay well inside browser canvas limits
export const LARGE_TILE_COUNT = 100;

/** On-screen width of the bento, padding included (728 for 4 columns). */
const bentoW = (tiles: Tile[]) => gridWidth(colsOf(tiles)) + PAD * 2;

export function exportSize(tiles: Tile[], size: 1 | 2) {
  const k = size * 2;
  const BENTO_W = bentoW(tiles);
  const h = bentoHeight(tiles, { gap: GAP, rowHeight: ROW_H }) + PAD * 2;
  return { width: BENTO_W * k, height: Math.round(h * k) };
}

/** 41a: big bentos export at 1x only. */
export function forcedOneX(tiles: Tile[]) {
  const s = exportSize(tiles, 2);
  return tiles.length > LARGE_TILE_COUNT || s.height > MAX_SIDE || s.width > MAX_SIDE;
}

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

/** Loads every tile's image; returns the ones that failed (41b blocks the export until they're fixed). */
export async function checkImages(tiles: Tile[], urlOf: (id: string) => string | undefined) {
  const loaded = new Map<string, HTMLImageElement>();
  const missing: string[] = [];
  await Promise.all(
    tiles.map(async (t) => {
      const url = urlOf(t.imageId);
      if (!url) return void missing.push(t.imageId);
      try {
        loaded.set(t.imageId, await load(url));
      } catch {
        missing.push(t.imageId);
      }
    }),
  );
  return { loaded, missing };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function renderBento(tiles: Tile[], loaded: Map<string, HTMLImageElement>, opts: { size: 1 | 2; mark: boolean }): Promise<Blob> {
  const k = opts.size * 2;
  const BENTO_W = bentoW(tiles);
  const cols = colsOf(tiles);
  const { width, height } = exportSize(tiles, opts.size);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(k, k);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, BENTO_W, height / k);
  ctx.imageSmoothingQuality = "high";

  for (const t of tiles) {
    const r = tileRect(t, { width: BENTO_W - PAD * 2, cols, gap: GAP, rowHeight: ROW_H });
    const x = PAD + r.left;
    const y = PAD + r.top;
    const img = loaded.get(t.imageId);
    ctx.save();
    roundRect(ctx, x, y, r.width, r.height, RADIUS);
    ctx.clip();
    ctx.fillStyle = "#f2f2f2";
    ctx.fillRect(x, y, r.width, r.height);
    if (img) {
      // Fills the tile like on the canvas, with the tile's crop (20g).
      const b = cropBox(r, { width: img.naturalWidth, height: img.naturalHeight }, t.crop);
      ctx.drawImage(img, x + b.left, y + b.top, b.width, b.height);
    }
    ctx.restore();
  }

  if (opts.mark) {
    const label = "Made with Depod";
    ctx.font = "500 11px Inter, system-ui, sans-serif";
    const tw = ctx.measureText(label).width;
    const pw = tw + 20;
    const ph = 24;
    const px = BENTO_W - PAD - 10 - pw;
    const py = height / k - PAD - 10 - ph;
    ctx.fillStyle = "rgba(10,10,10,0.85)";
    roundRect(ctx, px, py, pw, ph, 12);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText(label, px + 10, py + ph / 2 + 0.5);
  }

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("export_failed"))), "image/png"));
}
