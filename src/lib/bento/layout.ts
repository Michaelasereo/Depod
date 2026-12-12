/*
 * Bento layout engine (PRD → Scope: starter layouts, auto-arrange, shuffle, locked tiles).
 *
 * The bento is a grid of `cols` columns and as many rows as it needs. Each image gets one tile
 * of 1×1 (small), 2×1 (wide), 1×2 (tall) or 2×2 (big) cells. Rules:
 * - Locked tiles keep their exact cells through shuffles and new images.
 * - Every image gets a tile; tiles never overlap; the grid has no holes.
 * - The starter layout picks the first shape; after that it re-arranges as images are added.
 * - Each tile's shape follows its image: tall screenshots get tall tiles, wide images wide ones (20h),
 *   so little is cut before anyone crops. Tiles can also carry a crop (20g).
 * - Same input and seed → same layout, so a saved bento reloads exactly.
 * Pure TypeScript with no browser APIs, so it runs in tests, on the server and in the canvas.
 */

export type StarterLayout = "hero-left" | "hero-top" | "even-grid" | "mosaic";

export type BentoImage = {
  id: string;
  /** width / height */
  ratio: number;
};

export type Tile = {
  imageId: string;
  /** Column and row of the top-left cell, from 0. */
  x: number;
  y: number;
  /** Size in cells. */
  w: number;
  h: number;
  locked: boolean;
  /** 20g: which part of the image shows. Without it the image fills the tile, centred. */
  crop?: Crop;
};

/**
 * x and y place the image inside the tile, from 0 (left/top edge showing) to 1 (right/bottom edge showing),
 * like CSS object-position. zoom is 1 (just fills the tile) to 3.
 */
export type Crop = { x: number; y: number; zoom: number };
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;

export type LayoutOptions = {
  starter: StarterLayout;
  /** Columns in the grid. Leave it out to let the bento grow wider as it fills (20i). */
  cols?: number;
  /** Shuffle seed. Same seed, same layout. */
  seed?: number;
  /** Tiles from the saved layout; locked ones stay where they are. */
  previous?: Tile[];
};

export const DEFAULT_COLS = 4;
/** 20i: the bento grows sideways up to this many columns. */
export const MAX_COLS = 12;
/** Tiles are at most this many rows tall, so a wide bento can stay 3 rows high. */
const MAX_TILE_ROWS = 3;

/* Pixel geometry of the bento at 100%: 170 × 196 cells, 8 px gaps, 12 px padding (Figma). */
export const CELL_W = 170;
export const CELL_H = 196;
export const CELL_GAP = 8;
export const BENTO_PAD = 12;
/** Width of the bento's tile area for this many columns (704 for 4). */
export const gridWidth = (cols: number) => cols * CELL_W + (cols - 1) * CELL_GAP;
/** The columns a layout uses: its widest tile edge, never fewer than 4. */
export const colsOf = (tiles: Tile[]) => tiles.reduce((m, t) => Math.max(m, t.x + t.w), DEFAULT_COLS);

/** Small, fast, seeded random numbers (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Size = { w: number; h: number };
const SMALL: Size = { w: 1, h: 1 };
const WIDE: Size = { w: 2, h: 1 };
const TALL: Size = { w: 1, h: 2 };
const BIG: Size = { w: 2, h: 2 };

/* Cell proportions from the Figma bento: 170 × 196 cells with 8 px gaps. */
const CELL = 170 / 196;
const GAP = 8 / 196;
/** Width / height of a tile of this many cells. */
export const shapeRatio = (s: Size) => (s.w * CELL + (s.w - 1) * GAP) / (s.h + (s.h - 1) * GAP);
/** How far an image is from a tile shape (0 = same proportions). */
const misfit = (ratio: number, s: Size) => Math.abs(Math.log(ratio / shapeRatio(s)));
const closest = (ratio: number, shapes: Size[]) => shapes.reduce((best, s) => (misfit(ratio, s) < misfit(ratio, best) ? s : best));

class Grid {
  private cells: Array<Array<string | null>> = [];
  /** With a row cap, the grid fills column by column (a strip that grows sideways, 20i). */
  constructor(
    readonly cols: number,
    readonly rowCap?: number,
  ) {}

  private row(y: number) {
    while (this.cells.length <= y) this.cells.push(Array(this.cols).fill(null));
    return this.cells[y];
  }
  get rows() {
    // Rows that hold at least one tile.
    let last = -1;
    this.cells.forEach((r, y) => r.some(Boolean) && (last = y));
    return last + 1;
  }
  at(x: number, y: number) {
    return y < this.cells.length ? this.cells[y][x] : null;
  }
  fits(x: number, y: number, s: Size) {
    if (x < 0 || y < 0 || x + s.w > this.cols || (this.rowCap && y + s.h > this.rowCap)) return false;
    for (let dy = 0; dy < s.h; dy++) for (let dx = 0; dx < s.w; dx++) if (this.row(y + dy)[x + dx]) return false;
    return true;
  }
  put(id: string, x: number, y: number, s: Size) {
    for (let dy = 0; dy < s.h; dy++) for (let dx = 0; dx < s.w; dx++) this.row(y + dy)[x + dx] = id;
  }
  /** First free spot for a size, scanning row by row from the top. */
  firstFit(s: Size): { x: number; y: number } | null {
    if (this.rowCap) {
      for (let x = 0; x + s.w <= this.cols; x++) for (let y = 0; y + s.h <= this.rowCap; y++) if (this.fits(x, y, s)) return { x, y };
      return null;
    }
    for (let y = 0; y < this.cells.length + s.h + 1; y++) for (let x = 0; x + s.w <= this.cols; x++) if (this.fits(x, y, s)) return { x, y };
    return null;
  }
}

/**
 * The tile shape for an image: the one closest to its proportions, so tall screenshots get
 * tall tiles and wide images wide ones. Square-ish images sometimes get a big tile for variety.
 */
function fitSize(img: BentoImage, r: () => number, bigLeft: number, cols: number): Size {
  const shapes = [{ w: 1, h: 3 }, TALL, SMALL, WIDE, ...(cols >= 3 ? [{ w: 3, h: 1 }] : [])];
  const s = closest(img.ratio, shapes);
  if (s === SMALL && bigLeft > 0 && r() < 0.25) return BIG;
  return s;
}

/** The hero's shape: at least 2 × 2, as close to the image as that allows. */
function heroSize(img: BentoImage, cols: number): Size {
  return closest(
    img.ratio,
    [{ w: 2, h: 3 }, BIG, { w: 3, h: 2 }, { w: 4, h: 2 }].filter((s) => s.w <= cols && s.h <= MAX_TILE_ROWS),
  );
}

/** Shuffles a copy of the list with the seeded random numbers. */
function shuffled<T>(list: T[], r: () => number) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * 20i: the bento starts 4 columns wide and adds columns instead of rows as it fills. It stays up to
 * 3 rows tall, or taller only once it's at least 16:9, up to MAX_COLS columns.
 */
export function arrange(images: BentoImage[], opts: LayoutOptions): Tile[] {
  if (opts.cols) return arrangeAt(images, opts, opts.cols)!;
  const locked = (opts.previous ?? []).filter((t) => t.locked);
  const lockedRight = locked.reduce((m, t) => Math.max(m, t.x + t.w), DEFAULT_COLS);
  const lockedRows = locked.reduce((m, t) => Math.max(m, t.y + t.h), 0);
  // Today's 4-column bento while it's up to 3 rows tall.
  const four = lockedRight <= DEFAULT_COLS ? arrangeAt(images, opts, DEFAULT_COLS) : null;
  if (four && rowsOf(four) <= 3) return four;
  // Then a strip that grows sideways: 3 rows, or more rows once the bento is at least 16:9.
  const area = (four ?? arrangeAt(images, opts, MAX_COLS)!).reduce((n, t) => n + t.w * t.h, 0);
  // A strip taller than this can't be 16:9 even at full width, so past it the bento just gets taller.
  const tallest = Math.max(3, Math.floor((gridWidth(MAX_COLS) * 9) / 16 / (CELL_H + CELL_GAP)));
  for (let rows = Math.max(3, lockedRows, Math.ceil(area / MAX_COLS)); rows <= Math.max(tallest, lockedRows); rows++) {
    const strip = arrangeAt(images, opts, MAX_COLS, rows);
    if (!strip) continue;
    const cols = colsOf(strip);
    if (cols < lockedRight) continue;
    if (rows === 3 || gridWidth(cols) / (rows * CELL_H + (rows - 1) * CELL_GAP) >= 16 / 9) return strip;
  }
  return arrangeAt(images, opts, MAX_COLS)!;
}

const rowsOf = (tiles: Tile[]) => tiles.reduce((m, t) => Math.max(m, t.y + t.h), 0);

function arrangeAt(images: BentoImage[], opts: LayoutOptions, colCount: number, rowCap?: number): Tile[] | null {
  const cols = Math.max(2, colCount);
  const r = rng(opts.seed ?? 1);
  const grid = new Grid(cols, rowCap);
  const byId = new Map(images.map((i) => [i.id, i]));
  const tiles: Tile[] = [];

  // 1. Locked tiles keep their cells (if the image is still here and the cells are free).
  for (const t of opts.previous ?? []) {
    if (!t.locked || !byId.has(t.imageId)) continue;
    const s = { w: Math.min(t.w, cols), h: Math.min(t.h, MAX_TILE_ROWS) };
    if (!grid.fits(t.x, t.y, s)) continue;
    grid.put(t.imageId, t.x, t.y, s);
    tiles.push({ ...t, ...s, locked: true });
  }
  const placed = new Set(tiles.map((t) => t.imageId));

  // 2. Everyone else, in a seeded order. Images already in the bento keep their relative order
  //    for the even grid, so adding an image doesn't scramble it.
  let free = images.filter((i) => !placed.has(i.id));
  if (opts.starter !== "even-grid") free = shuffled(free, r);

  // 3. Sizes from the starter layout.
  const sizes = new Map<string, Size>();
  const total = images.length;
  let bigLeft = Math.max(1, Math.round(total / 6)) - tiles.filter((t) => t.w === 2 && t.h === 2).length;

  free.forEach((img, i) => {
    let s: Size = SMALL;
    if (opts.starter === "even-grid") s = SMALL;
    else if (i === 0 && total > 1 && !tiles.some((t) => t.w * t.h >= 4)) {
      // The hero: the first free image, as large as the starter asks. A full-width hero only suits wide images.
      // In a sideways-growing strip there's no fixed width to span, so hero-top behaves like hero-left.
      if (opts.starter === "hero-top" && img.ratio >= 1.2 && !rowCap) s = { w: cols, h: total > cols && img.ratio < 2.2 ? 2 : 1 };
      else s = heroSize(img, cols);
      bigLeft--;
    } else {
      s = fitSize(img, r, bigLeft, cols);
      if (s === BIG) bigLeft--;
    }
    sizes.set(img.id, { w: Math.min(s.w, cols), h: s.h });
  });

  // Hero placement: hero-left and hero-top start at the top-left corner when it's free.
  const hero = free[0];
  if (hero && opts.starter !== "even-grid" && opts.starter !== "mosaic") {
    const s = sizes.get(hero.id)!;
    if (s.w * s.h > 1 && grid.fits(0, 0, s)) {
      grid.put(hero.id, 0, 0, s);
      tiles.push({ imageId: hero.id, x: 0, y: 0, ...s, locked: false });
      free = free.slice(1);
    }
  }

  // 4. Pack from the top. Each image tries its own shape and the next-closest ones, and takes whichever
  //    sits highest (then fits best), so the bento stays dense without forcing a bad shape.
  const all = [{ w: 1, h: 3 }, TALL, SMALL, WIDE, BIG, ...(cols >= 3 ? [{ w: 3, h: 1 }] : [])].filter((s) => s.w <= cols);
  for (const img of free) {
    const want = sizes.get(img.id)!;
    const tries = [
      want,
      ...all
        .filter((s) => s.w !== want.w || s.h !== want.h)
        .filter((s) => misfit(img.ratio, s) <= misfit(img.ratio, want) + 0.45 && s.w * s.h <= Math.max(2, want.w * want.h)),
    ];
    let best: { s: Size; at: { x: number; y: number }; fit: number } | null = null;
    for (const s of tries) {
      const at = grid.firstFit(s);
      if (!at) continue;
      const fit = misfit(img.ratio, s) + (s === want ? 0 : 0.05);
      const [a, b] = rowCap ? [at.x, best?.at.x ?? 0] : [at.y, best?.at.y ?? 0];
      if (!best || a < b || (a === b && fit < best.fit)) best = { s, at, fit };
    }
    if (!best) {
      const at = grid.firstFit(SMALL);
      if (!at) return null; // doesn't fit within the row cap
      best = { s: SMALL, at, fit: 0 };
    }
    const { s, at } = best;
    grid.put(img.id, at.x, at.y, s);
    tiles.push({ imageId: img.id, x: at.x, y: at.y, ...s, locked: false });
  }

  fillHoles(grid, tiles, byId, rowCap ? colsOf(tiles) : cols);

  // A tile keeps its crop while its shape stays the same; a new shape starts centred again.
  const before = new Map((opts.previous ?? []).map((t) => [t.imageId, t]));
  for (const t of tiles) {
    const p = before.get(t.imageId);
    if (p?.crop && p.w === t.w && p.h === t.h) t.crop = p.crop;
    else delete t.crop;
  }
  return tiles.sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Grows unlocked tiles into empty cells so the bento has no holes:
 * widen the tile to the left of a hole, or lengthen the tile above it, when its whole edge is free.
 * The last row can end short only when nothing can grow into it.
 */
function fillHoles(grid: Grid, tiles: Tile[], images: Map<string, BentoImage>, width: number) {
  const byId = new Map(tiles.map((t) => [t.imageId, t]));
  const ratioOf = (t: Tile) => images.get(t.imageId)?.ratio ?? 1;
  let changed = true;
  while (changed) {
    changed = false;
    const rows = grid.rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        if (grid.at(x, y)) continue;
        // Each neighbour that could grow into the hole, and how well its image would fit the new shape.
        const options: Array<{ t: Tile; apply: () => void; fit: number }> = [];
        const left = x > 0 ? byId.get(grid.at(x - 1, y) ?? "") : undefined;
        if (left && !left.locked && left.x + left.w === x && left.y === y && grid.fits(x, left.y, { w: 1, h: left.h }))
          options.push({
            t: left,
            fit: misfit(ratioOf(left), { w: left.w + 1, h: left.h }),
            apply: () => (grid.put(left.imageId, x, left.y, { w: 1, h: left.h }), (left.w += 1)),
          });
        const up = y > 0 ? byId.get(grid.at(x, y - 1) ?? "") : undefined;
        if (up && !up.locked && up.h < MAX_TILE_ROWS && up.y + up.h === y && up.x === x && grid.fits(up.x, y, { w: up.w, h: 1 }))
          options.push({
            t: up,
            fit: misfit(ratioOf(up), { w: up.w, h: up.h + 1 }),
            apply: () => (grid.put(up.imageId, up.x, y, { w: up.w, h: 1 }), (up.h += 1)),
          });
        const right = byId.get(grid.at(x + 1, y) ?? "");
        if (right && !right.locked && right.x === x + 1 && right.y === y && grid.fits(x, y, { w: 1, h: right.h }))
          options.push({
            t: right,
            fit: misfit(ratioOf(right), { w: right.w + 1, h: right.h }),
            apply: () => (grid.put(right.imageId, x, y, { w: 1, h: right.h }), (right.x -= 1), (right.w += 1)),
          });
        if (!options.length) continue;
        options.sort((a, b) => a.fit - b.fit)[0].apply();
        changed = true;
      }
    }
  }
}

/** Pixel rectangle for a tile inside a bento of the given width. */
export function tileRect(t: Tile, opts: { width: number; cols?: number; gap: number; rowHeight: number }) {
  const cols = opts.cols ?? DEFAULT_COLS;
  const cell = (opts.width - opts.gap * (cols - 1)) / cols;
  return {
    left: t.x * (cell + opts.gap),
    top: t.y * (opts.rowHeight + opts.gap),
    width: t.w * cell + (t.w - 1) * opts.gap,
    height: t.h * opts.rowHeight + (t.h - 1) * opts.gap,
  };
}

/** Height of the whole bento in pixels. */
export function bentoHeight(tiles: Tile[], opts: { gap: number; rowHeight: number }) {
  const rows = tiles.reduce((m, t) => Math.max(m, t.y + t.h), 0);
  return rows ? rows * opts.rowHeight + (rows - 1) * opts.gap : 0;
}

/** Locks or unlocks one tile in place. */
export function setLocked(tiles: Tile[], imageId: string, locked: boolean): Tile[] {
  return tiles.map((t) => (t.imageId === imageId ? { ...t, locked } : t));
}

/** 20g: sets or clears (null) one tile's crop. */
export function setCrop(tiles: Tile[], imageId: string, crop: Crop | null): Tile[] {
  return tiles.map((t) => {
    if (t.imageId !== imageId) return t;
    const { crop: _old, ...rest } = t;
    return crop ? { ...rest, crop } : rest;
  });
}

/**
 * Where to draw an image of naturalWidth × naturalHeight in a tile of width × height for a crop:
 * the image covers the tile at zoom 1 and is placed by x and y (0–1).
 */
export function cropBox(tile: { width: number; height: number }, image: { width: number; height: number }, crop?: Crop) {
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, crop?.zoom ?? 1));
  const scale = Math.max(tile.width / image.width, tile.height / image.height) * zoom;
  const width = image.width * scale;
  const height = image.height * scale;
  const x = Math.min(1, Math.max(0, crop?.x ?? 0.5));
  const y = Math.min(1, Math.max(0, crop?.y ?? 0.5));
  return { left: (tile.width - width) * x + 0, top: (tile.height - height) * y + 0, width, height };
}

/** Keeps a stored crop within range, or drops it (server-side check before saving). */
export function cleanCrop(c: unknown): Crop | undefined {
  if (!c || typeof c !== "object") return undefined;
  const { x, y, zoom } = c as Record<string, unknown>;
  const n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const crop = { x: n(x, 0, 1, 0.5), y: n(y, 0, 1, 0.5), zoom: n(zoom, MIN_ZOOM, MAX_ZOOM, 1) };
  return crop.x === 0.5 && crop.y === 0.5 && crop.zoom === 1 ? undefined : crop;
}
