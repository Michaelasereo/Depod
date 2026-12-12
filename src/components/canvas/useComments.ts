"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";

export type Comment = {
  id: string;
  imageId: string | null;
  body: string;
  parentId: string | null;
  authorId: string;
  resolved: boolean;
  createdAt: string;
};

type Row = { id: string; image_id: string | null; body: string; parent_id: string | null; author_id: string; resolved: boolean; created_at: string };
const fromRow = (r: Row): Comment => ({ id: r.id, imageId: r.image_id, body: r.body, parentId: r.parent_id, authorId: r.author_id, resolved: r.resolved, createdAt: r.created_at });

/**
 * 17 / 47: a bento's comments, kept live. Row-level security decides who reads and writes;
 * new comments from others arrive through Realtime (within a second or two).
 */
export function useComments(bentoId: string | undefined, enabled: boolean) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());

  const loadNames = useCallback(async (ids: string[]) => {
    const missing = ids.filter(Boolean);
    if (!missing.length) return;
    const { data } = await supabaseBrowser().rpc("people_names", { ids: [...new Set(missing)] });
    if (data) setNames((m) => new Map([...m, ...(data as { user_id: string; name: string }[]).map((r) => [r.user_id, r.name] as const)]));
  }, []);

  useEffect(() => {
    if (!bentoId || !enabled) return;
    const sb = supabaseBrowser();
    let live = true;
    sb.from("comments")
      .select("id, image_id, body, parent_id, author_id, resolved, created_at")
      .eq("bento_id", bentoId)
      .order("created_at")
      .then(({ data }) => {
        if (!live || !data) return;
        setComments((data as Row[]).map(fromRow));
        loadNames((data as Row[]).map((r) => r.author_id));
      });
    const channel = sb
      .channel(`comments:${bentoId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "comments", filter: `bento_id=eq.${bentoId}` }, (payload) => {
        if (payload.eventType === "DELETE") return setComments((list) => list.filter((c) => c.id !== (payload.old as Row).id));
        const c = fromRow(payload.new as Row);
        setComments((list) => (list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [...list, c]));
        loadNames([c.authorId]);
      })
      .subscribe();
    return () => {
      live = false;
      sb.removeChannel(channel);
    };
  }, [bentoId, enabled, loadNames]);

  const post = useCallback(
    async (body: string, imageId: string | null, parentId: string | null, me: string) => {
      if (!bentoId) return;
      const { data, error } = await supabaseBrowser()
        .from("comments")
        .insert({ bento_id: bentoId, image_id: imageId, parent_id: parentId, body: body.trim().slice(0, 4000), author_id: me })
        .select("id, image_id, body, parent_id, author_id, resolved, created_at")
        .single();
      if (error || !data) throw new Error("comment_failed");
      const c = fromRow(data as Row);
      setComments((list) => (list.some((x) => x.id === c.id) ? list : [...list, c]));
      return c;
    },
    [bentoId],
  );

  const resolve = useCallback(async (id: string, resolved: boolean) => {
    setComments((list) => list.map((c) => (c.id === id ? { ...c, resolved } : c)));
    const { error } = await supabaseBrowser().from("comments").update({ resolved }).eq("id", id);
    if (error) setComments((list) => list.map((c) => (c.id === id ? { ...c, resolved: !resolved } : c)));
  }, []);

  // Open threads per tile or reference, for the pins.
  const pins = new Map<string, number>();
  for (const c of comments) if (!c.parentId && !c.resolved && c.imageId) pins.set(c.imageId, (pins.get(c.imageId) ?? 0) + 1);

  return { comments, names, pins, post, resolve };
}
