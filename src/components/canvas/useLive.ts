"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { parseDoc, type BentoDoc } from "@/lib/bento/doc";
import type { CanvasImage } from "./types";

type Me = { id: string; name: string };
type Presence = { userId: string; name: string; tile: string | null; at: number };

const ACTIVE_MS = 10_000;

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
}: {
  enabled: boolean;
  bentoId?: string;
  moodboardId?: string;
  me?: Me;
  onDoc: (doc: BentoDoc) => void;
  onImage?: (img: CanvasImage) => void;
}) {
  const channel = useRef<RealtimeChannel | null>(null);
  const lastSaved = useRef<string>("");
  const [others, setOthers] = useState<Presence[]>([]);
  const [now, setNow] = useState(0);
  const onDocRef = useRef(onDoc);
  const onImageRef = useRef(onImage);
  useEffect(() => {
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
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") ch.track({ userId: me.id, name: me.name, tile: null, at: 0 });
    });
    channel.current = ch;
    const tick = setInterval(() => setNow(Date.now()), 4000);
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

  const active = others.filter((o) => o.at > 0 && now - o.at < ACTIVE_MS);
  const editing = new Map(active.filter((o) => o.tile).map((o) => [o.tile!, o.name.split(" ")[0]]));
  const label = active.length === 0 ? null : active.length === 1 ? `${active[0].name.split(" ")[0]} is editing` : `${active.length} people are editing`;
  return { saved, editing, label, here: others.length };
}
