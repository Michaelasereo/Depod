import { cn } from "@/lib/cn";
import type { Cursor } from "./useLive";

/* One colour per person, the same on every screen: picked from their id. Literal class names so Tailwind keeps them. */
export const PRESENCE = [
  { fill: "text-presence-1", tag: "bg-presence-1" },
  { fill: "text-presence-2", tag: "bg-presence-2" },
  { fill: "text-presence-3", tag: "bg-presence-3" },
  { fill: "text-presence-4", tag: "bg-presence-4" },
  { fill: "text-presence-5", tag: "bg-presence-5" },
  { fill: "text-presence-6", tag: "bg-presence-6" },
] as const;
export const presenceOf = (id: string) => {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PRESENCE[h % PRESENCE.length];
};

/* A pointer with a name tag. */
export function CursorMark({ name, color }: { name: string; color: (typeof PRESENCE)[number] }) {
  return (
    <>
      <svg width="16" height="20" viewBox="0 0 16 20" className={color.fill} fill="currentColor">
        <path d="M1 1l13 7.2-5.6 1.6L6.6 15.6 1 1z" className="stroke-bg-surface" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className={cn("-mt-0.5 ml-3 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-caption-12 text-text-on-presence", color.tag)}>
        {name}
      </span>
    </>
  );
}

/* Other people's pointers, drawn in world space so they follow the canvas as it pans and zooms.
   The size is divided by the zoom, so a cursor stays the same size on screen. */
export function LiveCursors({ cursors, zoom }: { cursors: Cursor[]; zoom: number }) {
  return (
    <>
      {cursors.map((c) => (
        <div
          key={c.userId}
          aria-hidden
          className="pointer-events-none absolute left-0 top-0 z-30 transition-transform duration-100 ease-linear"
          style={{ transform: `translate(${c.x}px, ${c.y}px) scale(${1 / zoom})`, transformOrigin: "0 0" }}
        >
          <CursorMark name={c.name.split(" ")[0]} color={presenceOf(c.userId)} />
        </div>
      ))}
    </>
  );
}
