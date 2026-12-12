import { Wordmark } from "@/components/brand/Logo";
import { Icon } from "@/components/icon/Icon";

const bar = "rounded-xl bg-bg-subtle animate-pulse motion-reduce:animate-none";

/* 58a Loading · Home (also Projects and Shared). */
export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="min-h-screen">
      <div className="flex h-16 items-center border-b border-border-default bg-bg-surface px-8">
        <Wordmark className="text-text-primary" />
      </div>
      <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-12 pt-14">
        <div className="flex flex-col gap-3">
          <span className={`h-10 w-[420px] ${bar}`} />
          <span className={`h-10 w-[300px] ${bar}`} />
        </div>
        <span className={`h-[120px] w-full rounded-3xl ${bar}`} />
        <div className="grid grid-cols-4 gap-6">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-7 w-24 rounded-full ${bar}`} />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2.5">
              <span className={`aspect-[320/208] w-full rounded-2xl ${bar}`} />
              <span className={`h-3 w-1/2 ${bar}`} />
              <span className={`h-3 w-1/3 ${bar}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* 58b Loading · canvas. */
export function CanvasSkeleton() {
  const refs = [
    ["col-start-1", "h-[130px]"],
    ["col-start-1", "h-[150px]"],
    ["col-start-2", "h-[180px]"],
    ["col-start-2", "h-[170px]"],
    ["col-start-3", "h-[140px]"],
    ["col-start-3", "h-[120px]"],
  ];
  return (
    <div role="status" aria-label="Loading" className="fixed inset-0 bg-bg-canvas">
      <div className="absolute left-4 top-4 inline-flex h-[52px] items-center gap-3 rounded-[14px] bg-bg-surface px-4 shadow-float">
        <Wordmark className="text-text-primary" />
      </div>
      <div className="absolute inset-x-12 bottom-24 top-24 grid grid-cols-[minmax(0,560fr)_minmax(0,728fr)] gap-16">
        <div className="grid grid-cols-3 content-start gap-2 rounded-3xl border-[1.5px] border-dashed border-border-default p-5">
          {refs.map(([c, h], i) => (
            <span key={i} className={`${c} ${h} ${bar}`} />
          ))}
        </div>
        <div className="grid grid-cols-2 grid-rows-[1fr_1fr_1fr] gap-2 rounded-3xl bg-bg-surface p-2">
          <span className={`row-span-2 ${bar}`} />
          <span className={bar} />
          <span className={bar} />
          <span className={`col-span-2 ${bar}`} />
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-5 flex justify-center">
        <div className="inline-flex gap-1 rounded-[14px] bg-bg-surface p-1.5 shadow-float">
          {(["cursor", "hand", "image", "note", "comment"] as const).map((n, i) => (
            <span key={n} className={`inline-flex size-9 items-center justify-center rounded-lg ${i === 0 ? "bg-action-primary text-action-on-primary" : "text-icon-secondary"}`}>
              <Icon name={n} size={16} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
