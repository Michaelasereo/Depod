"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/ui/overlays";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { clearBoard, loadBoard } from "@/lib/try/store";
import { createProject } from "@/app/projects/actions";
import { createMoodboard } from "@/app/home/actions";
import { recordImage, saveBento } from "@/app/m/[id]/actions";

export function SaveTryBoard({ workspaceId }: { workspaceId: string }) {
  const router = useRouter();
  const started = useRef(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<"limit" | "failed" | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const board = await loadBoard();
      if (!board?.images.length) return router.replace("/home");
      setTotal(board.images.length);
      const project = await createProject("Untitled project");
      if (!project.ok) return setError("failed");
      const mb = await createMoodboard("Untitled moodboard", project.id);
      if (!mb.ok) return setError(mb.error === "limit" ? "limit" : "failed");
      const supabase = supabaseBrowser();
      const ids = new Map<string, string>();
      for (const img of board.images) {
        const path = `${workspaceId}/${mb.id}/${crypto.randomUUID()}.${img.type === "image/gif" ? "gif" : "webp"}`;
        const { error: up } = await supabase.storage.from("images").upload(path, img.blob, { contentType: img.type });
        if (!up) {
          const r = await recordImage(mb.id, { path, width: img.width, height: img.height, hash: img.hash, name: img.name }).catch(() => null);
          if (r?.ok) ids.set(img.id, r.id);
        }
        setDone((d) => d + 1);
      }
      const tiles = board.doc.tiles.filter((t) => ids.has(t.imageId)).map((t) => ({ ...t, imageId: ids.get(t.imageId)! }));
      await saveBento(mb.id, { v: 1, seed: board.doc.seed, tiles });
      await clearBoard();
      router.replace(`/m/${mb.id}?export=1`);
    })().catch(() => setError("failed"));
  }, [router, workspaceId]);

  if (error)
    return (
      <EmptyState
        illustration="connection-lost"
        title={error === "limit" ? "This workspace is full" : "We couldn't save your board"}
        body={
          error === "limit"
            ? "Free allows 3 moodboards. Your demo board is still in this browser; choose a plan or delete a moodboard, then try again."
            : "Your demo board is still in this browser. Try again."
        }
        actionLabel="Try again"
        onAction={() => window.location.reload()}
      />
    );
  return (
    <div role="status" className="flex flex-col items-center gap-2 text-center">
      <p className="text-heading-20 text-text-primary">Saving your board</p>
      <p className="text-body-15 text-text-secondary">{total ? `${done} of ${total} images` : "Getting ready…"}</p>
    </div>
  );
}
