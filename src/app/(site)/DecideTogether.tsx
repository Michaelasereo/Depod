import { LinkButton } from "@/components/ui/Button";
import { Avatar, Badge } from "@/components/ui/display";
import { Icon } from "@/components/icon/Icon";
import { CursorMark, PRESENCE } from "@/components/canvas/LiveCursors";

/* Home, "Decide together" (M1b): the project canvas as a team sees it. Drawn, not interactive.
   Everything in the picture is a real feature: cursors, the avatar row, votes, comments, locking the direction. */
const points = ["Comments on tiles, with replies", "Live cursors and votes", "Lock the direction, keep history"];

export function DecideTogether() {
  return (
    <section className="mx-auto grid max-w-[1280px] items-center gap-12 px-5 pb-28 md:grid-cols-[480px_1fr] md:px-20">
      <div className="flex flex-col gap-5">
        <span className="text-caption-12 text-text-tertiary">For teams</span>
        <h2 className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-text-primary md:text-[48px]">Decide together.</h2>
        <p className="text-body-15 text-text-secondary">
          Work on the same canvas at the same time. Comment on a single tile, vote between moodboards, then lock the project bento as the chosen
          direction. History keeps every version.
        </p>
        <ul className="flex flex-col gap-3">
          {points.map((t) => (
            <li key={t} className="flex items-center gap-2 text-body-15 text-text-primary">
              <Icon name="check" size={16} /> {t}
            </li>
          ))}
        </ul>
        <div>
          <LinkButton href="/sign-in?next=/new-team">Start a Team trial</LinkButton>
        </div>
      </div>
      <TeamCanvas />
    </section>
  );
}

const boards: Array<[string, string[], string]> = [
  ["Warm and editorial", ["#C9A27E", "#2F4A3A", "#8C3B2E", "#D8B44A"], "5 votes"],
  ["Bold and graphic", ["#D8B44A", "#3E5C76", "#E07A5F", "#6E5A7E"], "2 votes"],
];

function Cursor({ name, color, className }: { name: string; color: (typeof PRESENCE)[number]; className: string }) {
  return (
    <span className={`absolute z-10 ${className}`}>
      <CursorMark name={name} color={color} />
    </span>
  );
}

function TeamCanvas() {
  return (
    <div aria-hidden className="rounded-[28px] bg-bg-subtle p-4 md:p-6">
      <div className="relative flex flex-col gap-4 rounded-2xl bg-bg-canvas p-4">
        {/* Avatar row and actions, top right, as in the app. */}
        <div className="flex justify-end">
          <div className="inline-flex items-center gap-2 rounded-[14px] border border-border-default bg-bg-surface-raised p-2 shadow-float">
            <span className="flex -space-x-1 px-1">
              <Avatar initials="AO" name="Ada" size={24} />
              <Avatar initials="TA" name="Tunde" size={24} />
              <Avatar initials="CE" name="Chidi" size={24} />
            </span>
            <span className="rounded-lg bg-action-secondary px-3 py-1.5 text-label-13 text-action-on-secondary">Share</span>
            <span className="rounded-lg bg-action-primary px-3 py-1.5 text-label-13 text-action-on-primary">Lock as direction</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_1.1fr]">
          {boards.map(([name, cs, votes], i) => (
            <div key={name} className="relative flex flex-col gap-1.5">
              <span className="text-[10px] text-text-secondary">{name}</span>
              <div className="grid aspect-[4/3] grid-cols-2 grid-rows-2 gap-1 rounded-lg bg-bg-surface p-1">
                {cs.map((c, j) => (
                  <span key={j} className="rounded" style={{ background: c }} />
                ))}
              </div>
              <span
                className={`inline-flex h-6 w-fit items-center rounded-full border px-2.5 text-[11px] ${
                  i === 0 ? "border-action-primary bg-action-primary text-action-on-primary" : "border-border-default bg-bg-surface text-text-primary"
                }`}
              >
                {votes}
              </span>
              {i === 0 && <Cursor name="Tunde" color={PRESENCE[0]} className="left-[60%] top-[55%]" />}
              {i === 1 && <Cursor name="Chidi" color={PRESENCE[3]} className="left-[35%] top-[30%]" />}
            </div>
          ))}
          <div className="col-span-2 flex flex-col gap-2 md:col-span-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-text-secondary">Project bento</span>
              <Badge type="inverse" icon="lock">
                Direction
              </Badge>
            </div>
            <div className="grid min-h-[132px] flex-1 grid-cols-2 grid-rows-3 gap-1.5 rounded-xl border-2 border-border-focus bg-bg-surface p-1.5">
              <span className="row-span-2 rounded-lg" style={{ background: "#C9A27E" }} />
              <span className="rounded-lg" style={{ background: "#8C3B2E" }} />
              <span className="rounded-lg" style={{ background: "#B8C4A8" }} />
              <span className="rounded-lg" style={{ background: "#B5677A" }} />
              <span className="rounded-lg" style={{ background: "#2F4A3A" }} />
            </div>
            <span className="text-[10px] text-text-tertiary">Locked by Ada · 26 Nov</span>
          </div>
        </div>

        {/* A thread in the comments panel. */}
        <div className="flex flex-col gap-2.5 rounded-2xl border border-border-default bg-bg-surface-raised p-3 shadow-float md:ml-auto md:w-[300px]">
          <div className="flex items-start gap-2">
            <Avatar initials="TA" name="Tunde" size={24} />
            <p className="text-label-13 text-text-primary">
              Tunde <span className="text-text-tertiary">· On tile 1</span>
              <span className="mt-0.5 block text-text-secondary">This warm sand is the one. Can we lead with it?</span>
            </p>
          </div>
          <div className="flex items-start gap-2 pl-6">
            <Avatar initials="AO" name="Ada" size={24} />
            <p className="text-label-13 text-text-primary">
              Ada
              <span className="mt-0.5 block text-text-secondary">Yes. Locking it as the direction.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
