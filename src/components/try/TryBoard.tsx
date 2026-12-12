"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/display";
import { Modal } from "@/components/ui/overlays";
import { Overlay } from "@/components/app/moodboard-dialogs";
import { Icon } from "@/components/icon/Icon";
import { SignInForm } from "@/app/(auth)/sign-in/SignInForm";
import { arrange, bentoHeight, setLocked, tileRect, type Tile } from "@/lib/bento/layout";
import { isImage, prepare } from "@/lib/upload/prepare";
import { cn } from "@/lib/cn";
import { clearBoard, loadBoard, saveBoard, type TryImage } from "@/lib/try/store";

/*
 * 31 empty, 32 filled, 33 Sign up to export. The demo board for people without an account:
 * images stay in this browser until they sign up, then /try/save moves them into a moodboard.
 */
const LIMIT = 50; // Free plan images per moodboard
const FIRST_FILL = 7; // new images go straight into the bento until it has this many
const GAP = 8;

type Shown = TryImage & { url: string };

export function TryBoard({ signedIn = false, className }: { signedIn?: boolean; className?: string }) {
  const router = useRouter();
  const [images, setImages] = useState<Shown[]>([]);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [seed, setSeed] = useState(1);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string>();
  const [signUp, setSignUp] = useState(false);
  const [bentoW, setBentoW] = useState(640);
  const file = useRef<HTMLInputElement>(null);
  const bentoRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // Pick up a board left in this browser.
  useEffect(() => {
    loadBoard().then((b) => {
      loaded.current = true;
      if (!b?.images.length) return;
      setImages(b.images.map((i) => ({ ...i, url: URL.createObjectURL(i.blob) })));
      setTiles(b.doc.tiles);
      setSeed(b.doc.seed);
    });
  }, []);

  // Keep it saved as it changes.
  useEffect(() => {
    if (!loaded.current) return;
    const strip = images.map(({ url: _url, ...rest }) => rest);
    if (strip.length) void saveBoard({ images: strip, doc: { v: 1, seed, tiles } });
    else void clearBoard();
  }, [images, tiles, seed]);

  useEffect(() => {
    const el = bentoRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBentoW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const byId = useMemo(() => new Map(images.map((i) => [i.id, i])), [images]);
  const inBento = useMemo(() => new Set(tiles.map((t) => t.imageId)), [tiles]);

  const relayout = useCallback(
    (ids: string[], nextSeed: number, previous: Tile[]) =>
      arrange(
        ids
          .map((id) => byId.get(id) ?? images.find((i) => i.id === id))
          .filter((i): i is Shown => !!i)
          .map((i) => ({ id: i.id, ratio: i.width / i.height })),
        { starter: "hero-left", cols: 4, seed: nextSeed, previous },
      ),
    [byId, images],
  );

  const add = async (files: File[]) => {
    const list = files.filter(isImage);
    if (!list.length) return setNote("Those files aren't images. Try JPG, PNG, WebP, GIF or HEIC.");
    const room = LIMIT - images.length;
    if (room <= 0) return setNote(`The demo holds ${LIMIT} images. Sign up to keep going.`);
    setBusy(true);
    setNote(undefined);
    const seen = new Set(images.map((i) => i.hash));
    const fresh: Shown[] = [];
    for (const f of list.slice(0, room)) {
      try {
        const p = await prepare(f);
        if (seen.has(p.hash)) continue;
        seen.add(p.hash);
        fresh.push({
          id: crypto.randomUUID(),
          blob: p.blob,
          width: p.width,
          height: p.height,
          hash: p.hash,
          name: p.name,
          type: p.type,
          url: URL.createObjectURL(p.blob),
        });
      } catch {
        setNote("Some images couldn't be read, so they were skipped.");
      }
    }
    if (list.length > room) setNote(`The demo holds ${LIMIT} images, so ${list.length - room} were left out.`);
    const all = [...images, ...fresh];
    setImages(all);
    const ids = [...inBento, ...fresh.map((i) => i.id).slice(0, Math.max(0, FIRST_FILL - inBento.size))];
    const map = new Map(all.map((i) => [i.id, i]));
    setTiles(
      arrange(
        ids.map((id) => map.get(id)!).map((i) => ({ id: i.id, ratio: i.width / i.height })),
        { starter: "hero-left", cols: 4, seed, previous: tiles },
      ),
    );
    setBusy(false);
  };

  const addAll = () =>
    setTiles(
      relayout(
        images.map((i) => i.id),
        seed,
        tiles,
      ),
    );
  const toggleRef = (id: string) => setTiles(relayout(inBento.has(id) ? [...inBento].filter((x) => x !== id) : [...inBento, id], seed, tiles));
  const shuffle = () => {
    const next = seed + 1;
    setSeed(next);
    setTiles(relayout([...inBento], next, tiles));
  };
  const exportIt = () => (signedIn ? router.push("/try/save") : setSignUp(true));

  // Paste anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) void add(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const rowH = Math.round((196 * bentoW) / 728);
  const height = bentoHeight(tiles, { gap: GAP, rowHeight: rowH });
  const empty = images.length === 0;

  return (
    <div className={cn("grid grid-cols-[minmax(0,560fr)_minmax(0,728fr)] gap-6 rounded-[28px] bg-bg-subtle p-6 max-md:grid-cols-1", className)}>
      {/* References */}
      <section
        aria-label="References"
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void add([...e.dataTransfer.files]);
        }}
        className={cn(
          "flex min-h-[600px] flex-col gap-4 rounded-3xl border-[1.5px] border-dashed p-5 transition-colors",
          over ? "border-border-focus bg-bg-surface" : "border-border-strong",
        )}
      >
        <header className="flex h-7 items-center justify-between">
          <span className="flex items-baseline gap-1.5">
            <span className="text-label-13 text-text-primary">References</span>
            {!empty && <span className="text-caption-12 text-text-tertiary">{images.length} images</span>}
          </span>
          {!empty && inBento.size < images.length && (
            <button type="button" onClick={addAll} className="flex items-center gap-1.5 text-label-13 text-text-primary hover:underline">
              <Icon name="plus" size={16} /> Add all to bento
            </button>
          )}
        </header>
        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <Icon name="upload" className="text-icon-primary" />
            <p className="text-title-17 text-text-primary">{busy ? "Adding your images…" : "Drop images here to try it"}</p>
            <p className="text-body-15 text-text-secondary">or paste, or browse your files</p>
            <Button variant="secondary" size="small" onClick={() => file.current?.click()} disabled={busy}>
              Browse files
            </Button>
          </div>
        ) : (
          <div className="columns-3 gap-2 overflow-y-auto">
            {images.map((i) => (
              <button
                key={i.id}
                type="button"
                onClick={() => toggleRef(i.id)}
                aria-pressed={inBento.has(i.id)}
                aria-label={`${inBento.has(i.id) ? "Remove" : "Add"} ${i.name} ${inBento.has(i.id) ? "from" : "to"} the bento`}
                className="group relative mb-2 block w-full overflow-hidden rounded-xl"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={i.url} alt="" className="block w-full" style={{ aspectRatio: `${i.width} / ${i.height}` }} />
                <span className="absolute right-1.5 top-1.5 hidden size-6 items-center justify-center rounded-full bg-bg-surface text-icon-primary shadow-float group-hover:flex">
                  <Icon name={inBento.has(i.id) ? "minus" : "plus"} size={16} />
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => file.current?.click()}
              className="mb-2 flex h-20 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border-strong text-label-13 text-text-secondary hover:text-text-primary"
            >
              <Icon name="plus" size={16} /> Add more
            </button>
          </div>
        )}
        {note && <p className="text-caption-12 text-text-secondary">{note}</p>}
        <input ref={file} type="file" accept="image/*,.heic,.heif" multiple hidden onChange={(e) => e.target.files && add([...e.target.files])} />
      </section>

      {/* Bento */}
      <section aria-label="Bento" className="flex min-w-0 flex-col gap-3">
        <header className="flex h-7 items-center justify-between gap-3">
          <span className="text-label-13 text-text-primary">Bento</span>
          {tiles.length > 0 && (
            <div className="flex items-center gap-2">
              {!signedIn && (
                <button type="button" onClick={() => setSignUp(true)} className="mr-2 text-caption-12 text-text-tertiary hover:text-text-secondary">
                  Sign up to save this board
                </button>
              )}
              <Button variant="ghost" size="small" leadingIcon="shuffle" onClick={shuffle}>
                Shuffle
              </Button>
              <Button size="small" leadingIcon="download" onClick={exportIt}>
                {signedIn ? "Save and export" : "Export"}
              </Button>
            </div>
          )}
        </header>
        <div className="flex-1 rounded-3xl bg-bg-surface p-2">
          <div ref={bentoRef} className="relative" style={{ height: tiles.length ? height : undefined }}>
            {tiles.length === 0 ? (
              <p className="flex min-h-[560px] items-center justify-center text-body-15 text-text-tertiary">Your bento appears here</p>
            ) : (
              tiles.map((t) => {
                const img = byId.get(t.imageId);
                const r = tileRect(t, { width: bentoW, gap: GAP, rowHeight: rowH });
                return (
                  <button
                    key={t.imageId}
                    type="button"
                    onClick={() => setTiles(setLocked(tiles, t.imageId, !t.locked))}
                    aria-label={t.locked ? "Unlock tile" : "Lock tile in place"}
                    className="group absolute overflow-hidden rounded-xl bg-bg-subtle transition-[left,top,width,height] duration-300"
                    style={{ ...r, backgroundImage: img ? `url("${img.url}")` : undefined, backgroundSize: "cover", backgroundPosition: "center" }}
                  >
                    <span className={cn("absolute left-2 top-2", t.locked ? "block" : "hidden group-hover:block")}>
                      <Badge type="inverse" icon={t.locked ? "lock" : "unlock"}>
                        {t.locked ? "Locked" : "Lock"}
                      </Badge>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      {signUp && (
        <Overlay onClose={() => setSignUp(false)}>
          <Modal
            title="Sign up to save and export"
            body="Your board is saved as Untitled moodboard in a new project, then the PNG downloads."
            onClose={() => setSignUp(false)}
          >
            <SignInForm next="/try/save" />
          </Modal>
        </Overlay>
      )}
    </div>
  );
}
