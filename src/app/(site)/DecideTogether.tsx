import { LinkButton } from "@/components/ui/Button";
import { Avatar, Badge } from "@/components/ui/display";
import { CursorMark, PRESENCE } from "@/components/canvas/LiveCursors";
import { cn } from "@/lib/cn";

/* Home, "Decide together" (M1b desktop, M2b phone): the project canvas as a team sees it. Drawn, not interactive.
   Everything in the picture is a real feature: cursors, who's here, votes, comments, locking the direction. */
export function DecideTogether() {
  return (
    <section className="mx-auto flex max-w-[1280px] flex-col items-start gap-8 px-5 pb-20 pt-16 md:items-center md:gap-14 md:px-20 md:pb-28 md:pt-24">
      <div className="flex max-w-[640px] flex-col items-start gap-3 md:items-center md:text-center">
        <span className="rounded-full border border-border-default bg-bg-surface px-4 py-2 text-label-13 text-text-primary">For teams</span>
        <h2 className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-text-primary md:text-display-48">Decide together.</h2>
        <p className="text-body-15 text-text-secondary">
          Work on the same canvas at the same time. Comment on a single tile, vote between moodboards, then lock the project bento as the chosen
          direction. History keeps every version.
        </p>
      </div>
      <TeamCanvas />
      <LinkButton href="/sign-in?next=/new-team">Start a Team trial</LinkButton>
    </section>
  );
}

function Pill({ children, on }: { children: React.ReactNode; on?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-caption-12",
        on ? "bg-action-primary text-action-on-primary" : "bg-bg-canvas text-text-secondary",
      )}
    >
      {children}
    </span>
  );
}

function BoardCard({ name, votes, on, selected, children }: { name: string; votes: string; on?: boolean; selected?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("relative flex flex-col gap-2 rounded-xl bg-bg-surface p-3", selected && "outline outline-1 outline-border-focus")}>
      <div className="flex items-center justify-between">
        <span className="text-caption-12 text-text-primary">{name}</span>
        <Pill on={on}>{votes}</Pill>
      </div>
      {children}
    </div>
  );
}

const T = ({ c, className }: { c: string; className?: string }) => <span className={cn("rounded-lg", className)} style={{ background: c }} />;

function Cursor({ name, color, className }: { name: string; color: (typeof PRESENCE)[number]; className: string }) {
  return (
    <span className={cn("absolute z-10", className)}>
      <CursorMark name={name} color={color} />
    </span>
  );
}

function TeamCanvas() {
  return (
    <div aria-hidden className="w-full max-w-[1200px] rounded-[20px] border border-border-default bg-bg-surface p-3 shadow-float md:rounded-[28px] md:p-8 md:pt-5">
      <div className="mb-3 flex justify-end md:mb-4">
        <div className="inline-flex items-center gap-2 rounded-[14px] border border-border-default bg-bg-surface-raised p-2 shadow-float">
          <span className="flex -space-x-1 px-1">
            <Avatar initials="AO" name="Ada" size={24} />
            <Avatar initials="TA" name="Tunde" size={24} />
            <Avatar initials="CE" name="Chidi" size={24} />
          </span>
          <span className="rounded-lg bg-action-secondary px-3 py-1.5 text-label-13 text-action-on-secondary">Share</span>
          <span className="hidden rounded-lg bg-action-primary px-3 py-1.5 text-label-13 text-action-on-primary md:inline">Lock as direction</span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1.46fr_1fr] md:gap-6">
        <div className="flex flex-col gap-3 rounded-2xl bg-bg-canvas p-3 md:gap-4 md:p-5">
          <span className="text-label-13 text-text-primary">Brand direction</span>
          <div className="grid gap-3 md:grid-cols-2 md:gap-4">
            <BoardCard name="Warm and editorial" votes="5 votes" on selected>
              <div className="relative grid aspect-[302/170] grid-cols-6 grid-rows-3 gap-1.5">
                <T c="#C9A27E" className="col-span-3 row-span-2" />
                <T c="#8C3B2E" className="col-span-3" />
                <T c="#D8B44A" className="col-span-3" />
                <T c="#2F4A3A" className="col-span-2" />
                <T c="#F2EAD3" className="col-span-4" />
                <Cursor name="Tunde" color={PRESENCE[0]} className="left-[52%] top-[48%]" />
              </div>
            </BoardCard>
            <BoardCard name="Bold and graphic" votes="2 votes">
              <div className="relative grid aspect-[302/170] grid-cols-2 grid-rows-2 gap-1.5">
                <T c="#D8B44A" />
                <T c="#3E5C76" />
                <T c="#E07A5F" />
                <T c="#6E5A7E" />
                <Cursor name="Chidi" color={PRESENCE[3]} className="left-[68%] top-[18%]" />
              </div>
            </BoardCard>
          </div>
          <div className="flex flex-col gap-2 rounded-xl bg-bg-surface p-3.5 text-label-13">
            <div className="flex items-start gap-2.5">
              <Avatar initials="TA" name="Tunde" size={24} />
              <p className="text-text-primary">
                <span className="text-text-tertiary">Tunde · on the sand tile</span>
                <span className="mt-0.5 block text-body-15">Love the sand and rust. Can we push the headings warmer?</span>
              </p>
            </div>
            <div className="flex items-start gap-2.5 pl-7">
              <Avatar initials="AO" name="Ada" size={24} />
              <p className="text-text-primary">
                <span className="text-text-tertiary">Ada · reply</span>
                <span className="mt-0.5 block text-body-15">Agreed. Locking this one as our direction.</span>
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-2xl bg-bg-canvas p-3 md:p-5">
          <div className="flex items-center gap-2">
            <span className="text-label-13 text-text-primary">Project bento</span>
            <Badge type="inverse" icon="lock">
              Direction locked
            </Badge>
          </div>
          <div className="grid min-h-[260px] flex-1 grid-cols-6 grid-rows-[1.6fr_1fr_1fr_1.2fr] gap-2 rounded-xl border-2 border-border-focus bg-bg-surface p-2.5">
            <T c="#C9A27E" className="col-span-4 row-span-3" />
            <T c="#8C3B2E" className="col-span-2 row-span-1" />
            <T c="#B8C4A8" className="col-span-2 row-span-2" />
            <T c="#B5677A" className="col-span-2 row-span-1" />
            <T c="#2F4A3A" className="col-span-4 row-span-1" />
          </div>
          <div className="flex items-center justify-between text-caption-12 text-text-tertiary">
            <span>Locked by Ada · 26 Nov</span>
            <span>History · 5 versions</span>
          </div>
        </div>
      </div>
    </div>
  );
}
