"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { parseDoc, type BentoDoc } from "@/lib/bento/doc";
import type { CanvasImage } from "./types";

type Me = { id: string; name: string };
type Presence = { userId: string; name: string; tile: string | null; at: number };

const ACTIVE_MS = 10_000;
const CURSOR_MS = 8_000;
const SEND_MS = 50;

export type Cursor = { userId: string; name: string; x: number; y: number; at: number };

/**
 * 42 Someone else is editing, and live updates: other people's bento changes and new images arrive
 * through Supabase Realtime; presence says who is working and on which tile.
 */
export function useLive({
  enabled,
  bentoId,
  moodboardId,
  me,
  onDoc,
  onImage,
  onReaction,
}: {
  enabled: boolean;
  bentoId?: string;
  moodboardId?: string;
  me?: Me;
  onDoc: (doc: BentoDoc) => void;
  onImage?: (img: CanvasImage) => void;
  /** Someone else reacted or voted (or took it back) on a board. */
  onReaction?: (r: { on: boolean; boardId: string; emoji: string; userId: string }) => void;
}) {
  const channel = useRef<RealtimeChannel | null>(null);
  const lastSaved = useRef<string>("");
  const [others, setOthers] = useState<Presence[]>([]);
  const [now, setNow] = useState(0);
  const [cursorMap, setCursorMap] = useState<Record<string, Cursor>>({});
  const lastSent = useRef(0);
  const onDocRef = useRef(onDoc);
  const onImageRef = useRef(onImage);
  const onReactionRef = useRef(onReaction);
  useEffect(() => {
    onReactionRef.current = onReaction;
    onDocRef.current = onDoc;
    onImageRef.current = onImage;
  });

  useEffect(() => {
    if (!enabled || !bentoId || !me) return;
    const sb = supabaseBrowser();
    const ch = sb.channel(`live:${bentoId}`, { config: { presence: { key: me.id } } });
    ch.on("postgres_changes", { event: "UPDATE", schema: "public", table: "bentos", filter: `id=eq.${bentoId}` }, (p) => {
      const layout = (p.new as { layout: unknown }).layout;
      const json = JSON.stringify(layout);
      if (json === lastSaved.current) return;
      onDocRef.current(parseDoc(layout));
    });
    if (moodboardId)
      ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "images", filter: `moodboard_id=eq.${moodboardId}` }, async (p) => {
        const r = p.new as { id: string; file_path: string; width: number; height: number; name: string | null; added_by: string | null; created_at: string };
        if (r.added_by === me.id) return;
        const { data } = await sb.storage.from("images").createSignedUrl(r.file_path, 60 * 60 * 6);
        if (data?.signedUrl) onImageRef.current?.({ id: r.id, url: data.signedUrl, width: r.width, height: r.height, name: r.name ?? "Image", addedAt: r.created_at });
      });
    ch.on("postgres_changes", { event: "*", schema: "public", table: "reactions" }, (p) => {
      const row = (p.eventType === "DELETE" ? p.old : p.new) as { moodboard_id?: string; user_id?: string; emoji?: string };
      if (!row.moodboard_id || !row.user_id || !row.emoji || row.user_id === me.id) return;
      onReactionRef.current?.({ on: p.eventType !== "DELETE", boardId: row.moodboard_id, emoji: row.emoji, userId: row.user_id });
    });
    ch.on("presence", { event: "sync" }, () => {
      const state = ch.presenceState<Presence>();
      setNow(Date.now());
      setOthers(
        Object.entries(state)
          .filter(([key]) => key !== me.id)
          .map(([, list]) => list[list.length - 1])
          .filter(Boolean),
      );
    });
    ch.on("broadcast", { event: "cursor" }, ({ payload }) => {
      const c = payload as Omit<Cursor, "at">;
      if (!c || c.userId === me.id) return;
      setCursorMap((m) => ({ ...m, [c.userId]: { ...c, at: Date.now() } }));
    });
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") ch.track({ userId: me.id, name: me.name, tile: null, at: 0 });
    });
    channel.current = ch;
    const tick = setInterval(() => setNow(Date.now()), 2000);
    return () => {
      clearInterval(tick);
      channel.current = null;
      sb.removeChannel(ch);
    };
  }, [enabled, bentoId, moodboardId, me]);

  /** Call when this browser saves, so the echo isn't applied, and others see who is editing. */
  const saved = useCallback(
    (doc: BentoDoc, tile: string | null = null) => {
      lastSaved.current = JSON.stringify(doc);
      if (me) channel.current?.track({ userId: me.id, name: me.name, tile, at: Date.now() });
    },
    [me],
  );

  /** World coordinates of this person's pointer. Sent at most every 50 ms; null when it leaves the canvas. */
  const moveCursor = useCallback(
    (pos: { x: number; y: number } | null) => {
      if (!me || !channel.current) return;
      const t = Date.now();
      if (pos && t - lastSent.current < SEND_MS) return;
      lastSent.current = t;
      channel.current.send({ type: "broadcast", event: "cursor", payload: { userId: me.id, name: me.name, x: pos?.x ?? -1, y: pos?.y ?? -1 } });
    },
    [me],
  );

  const here = new Set(others.map((o) => o.userId));
  const cursors = Object.values(cursorMap).filter((c) => c.x >= 0 && here.has(c.userId) && now - c.at < CURSOR_MS);
  const active = others.filter((o) => o.at > 0 && now - o.at < ACTIVE_MS);
  const editing = new Map(active.filter((o) => o.tile).map((o) => [o.tile!, o.name.split(" ")[0]]));
  const label = active.length === 0 ? null : active.length === 1 ? `${active[0].name.split(" ")[0]} is editing` : `${active.length} people are editing`;
  return { saved, editing, label, here: others.length, people: others.map((o) => ({ id: o.userId, name: o.name })), cursors, moveCursor };
}
