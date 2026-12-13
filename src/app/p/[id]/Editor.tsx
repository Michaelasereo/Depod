"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ProjectCanvas } from "@/components/canvas/ProjectCanvas";
import type { ProjectApi, ProjectData } from "@/components/canvas/types";
import { createMoodboard } from "@/app/home/actions";
import { setShareLink } from "@/app/share/actions";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { addMoodboardsToProject, listAddCandidates, lockDirection, saveProjectBento, unlockDirection } from "./actions";

export function ProjectEditor({ data }: { data: ProjectData }) {
  const router = useRouter();
  const api = useMemo<ProjectApi>(
    () => ({
      saveBento: (doc) => saveProjectBento(data.id, doc),
      lock: data.isOwner ? () => lockDirection(data.id) : undefined,
      unlock: data.isOwner ? () => unlockDirection(data.id) : undefined,
      react: data.me
        ? async (boardId, emoji, on) => {
            const sb = supabaseBrowser();
            const { error } = on
              ? await sb.from("reactions").insert({ moodboard_id: boardId, user_id: data.me!.id, emoji })
              : await sb.from("reactions").delete().eq("moodboard_id", boardId).eq("user_id", data.me!.id).eq("emoji", emoji);
            if (error) throw error;
          }
        : undefined,
      share: { setEnabled: (on) => setShareLink("project", data.id, on), workspaceId: data.workspaceId },
      createMoodboard: async (name) => {
        const r = await createMoodboard(name, data.id);
        if (!r.ok) return r.error === "limit" ? "The Free plan holds 3 moodboards. Delete one or upgrade to add another." : "We couldn't create the moodboard. Try again.";
        router.push(`/m/${r.id}`);
      },
      listAddCandidates: () => listAddCandidates(data.id),
      addExisting: async (ids) => {
        const r = await addMoodboardsToProject(data.id, ids);
        if (!r.ok) return "We couldn't add the moodboards. Try again.";
        router.refresh();
      },
    }),
    [data.id, data.workspaceId, data.isOwner, data.me, router],
  );
  return <ProjectCanvas data={data} api={api} />;
}
