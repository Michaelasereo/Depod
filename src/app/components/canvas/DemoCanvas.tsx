"use client";

import { MoodboardCanvas } from "@/components/canvas/MoodboardCanvas";
import { ProjectCanvas } from "@/components/canvas/ProjectCanvas";
import type { CanvasImage, MoodboardApi, ProjectApi } from "@/components/canvas/types";
import { arrange } from "@/lib/bento/layout";

/* A moodboard with sample images and no saving, to check the canvas against Figma without signing in. */
const PAL = ["#C9A27E", "#2F4A3A", "#E8D5C4", "#8C3B2E", "#D8B44A", "#3E5C76", "#B8C4A8", "#E07A5F", "#6E5A7E", "#B5677A", "#F2EAD3", "#344966"];
const sizes: Array<[number, number]> = [
  [1600, 1200],
  [1080, 1350],
  [1200, 900],
  [900, 1200],
  [1500, 1000],
  [1000, 1000],
  [1200, 1500],
  [1600, 1000],
  [1000, 1400],
  [1400, 1000],
  [1200, 1200],
  [1000, 1300],
];

const sample = (n: number): CanvasImage[] =>
  Array.from({ length: n }, (_, i) => {
    const [w, h] = sizes[i % sizes.length];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${PAL[i % PAL.length]}"/></svg>`;
    return {
      id: `sample-${i}`,
      url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
      width: w,
      height: h,
      name: `IMG_20${41 + i}.jpg`,
      addedBy: "Ada Obi",
      addedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      hash: `h${i}`,
    };
  });

const api: MoodboardApi = {
  saveBento: async () => {},
  setStarter: async () => {},
  upload: async (f) => ({
    id: crypto.randomUUID(),
    url: URL.createObjectURL(f.blob),
    width: f.width,
    height: f.height,
    name: f.name,
    hash: f.hash,
    addedBy: "You",
    addedAt: new Date().toISOString(),
  }),
  deleteImage: async () => {},
};

const projectApi: ProjectApi = {
  saveBento: async () => {},
  share: { setEnabled: async (on) => ({ enabled: on, url: on ? "https://depod.app/s/demo" : null }) },
  createMoodboard: async () => {},
  lock: async () => ({ id: `v${Date.now()}`, lockedAt: new Date().toISOString(), by: "Michael", tiles: [] }),
  unlock: async () => {},
  react: async () => {},
};

/* Project canvas (05): four moodboards with their bentos, and a project bento built from three of them. */
function DemoProject({ empty, shared, locked }: { empty: boolean; shared: boolean; locked?: boolean }) {
  const names = ["Warm and editorial", "Bold and graphic", "Quiet minimal", "Photography"];
  const boards = empty
    ? []
    : names.map((name, b) => {
        const images = Array.from({ length: 5 }, (_, i) => ({ ...sample(12)[(b * 3 + i) % 12], id: `b${b}-${i}` }));
        return {
          id: `board-${b}`,
          name,
          images,
          tiles: arrange(
            images.map((x) => ({ id: x.id, ratio: x.width / x.height })),
            { starter: "hero-left", seed: b + 1 },
          ),
        };
      });
  const picked = boards.length ? [boards[0].images[0], boards[2].images[1], boards[3].images[0], boards[0].images[3], boards[2].images[2]] : [];
  const tiles = arrange(
    picked.map((x) => ({ id: x.id, ratio: x.width / x.height })),
    { starter: "hero-left", seed: 2 },
  );
  return (
    <ProjectCanvas
      api={projectApi}
      shared={shared ? { by: "Ada", signedIn: false, signInHref: "/sign-in" } : undefined}
      data={{
        id: "demo-project",
        name: "Brand refresh",
        boards,
        doc: { v: 1, seed: 2, tiles },
        canEdit: !shared,
        people: [
          { initials: "AO", name: "Ada" },
          { initials: "TB", name: "Tunde" },
          { initials: "MA", name: "Michael" },
        ],
        share: { enabled: false, url: null },
        collab: !shared,
        me: { id: "me", name: "Michael Asere" },
        isOwner: true,
        locked,
        names: { a: "Ada Obi", t: "Tunde Bello", k: "Kemi Ade", me: "Michael Asere", s: "Sam Lee", d: "Dayo" },
        reactions: boards.length
          ? [
              ...["a", "t", "k", "s"].map((u) => ({ boardId: boards[0].id, emoji: "smile", userId: u })),
              ...["a", "t"].map((u) => ({ boardId: boards[0].id, emoji: "sparkle", userId: u })),
              { boardId: boards[1].id, emoji: "smile", userId: "a" },
              ...["a", "t", "k", "s", "d", "me"].map((u) => ({ boardId: boards[2].id, emoji: "smile", userId: u })),
              ...["a", "t", "k"].map((u) => ({ boardId: boards[2].id, emoji: "check", userId: u })),
              ...["a", "t"].map((u) => ({ boardId: boards[3].id, emoji: "eye", userId: u })),
            ]
          : [],
        versions: locked ? [{ id: "v1", lockedAt: "2026-11-26T10:00:00Z", by: "Michael", tiles }] : [],
      }}
    />
  );
}

export function DemoCanvas({
  state,
}: {
  state: "filled" | "empty" | "references" | "project" | "project-empty" | "project-shared" | "project-locked" | "shared" | "load";
}) {
  if (state.startsWith("project"))
    return <DemoProject empty={state === "project-empty"} shared={state === "project-shared"} locked={state === "project-locked"} />;
  const shared = state === "shared";
  if (shared) state = "filled";
  // "load": 200 images, all in the bento (Phase 8 load test).
  const load = state === "load";
  const images =
    state === "empty" ? [] : load ? Array.from({ length: 200 }, (_, i) => ({ ...sample(12)[i % 12], id: `load-${i}`, hash: `l${i}` })) : sample(12);
  const bentoImages = load ? images : images.slice(0, 7);
  const tiles =
    state === "filled" || load
      ? arrange(
          bentoImages.map((i) => ({ id: i.id, ratio: i.width / i.height })),
          { starter: "hero-left", seed: 4 },
        )
      : [];
  if (tiles[0]) tiles[0].locked = true;
  return (
    <MoodboardCanvas
      api={api}
      shared={shared ? { by: "Ada", signedIn: false, signInHref: "/sign-in" } : undefined}
      data={{
        id: "demo",
        name: state === "empty" ? "Untitled moodboard" : "Spring campaign",
        projectName: "Brand refresh",
        starter: "hero-left",
        images,
        doc: { v: 1, seed: 4, tiles },
        canEdit: !shared,
        plan: "free",
        imageLimit: load ? 2000 : 50,
        markLocked: true,
        collab: !shared,
        me: { id: "me", name: "Michael Asere" },
        people: [
          { initials: "AO", name: "Ada" },
          { initials: "TB", name: "Tunde" },
          { initials: "MA", name: "Michael" },
        ],
      }}
    />
  );
}
