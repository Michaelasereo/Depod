"use client";

import { useEffect, useState, useTransition } from "react";
import { Radio, Toggle } from "@/components/ui/controls";
import { cn } from "@/lib/cn";
import { applyTheme, type Theme } from "@/lib/theme";
import { updatePreferences } from "../account/actions";

const THEMES: { id: Theme; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "system", label: "System" },
];

/* A small picture of the app in each theme. */
function Swatch({ theme }: { theme: Theme }) {
  const half = (t: "light" | "dark") => (
    <div data-theme={t} className="flex h-full flex-1 flex-col gap-1.5 bg-bg-canvas p-2.5">
      <span className="h-2 w-10 rounded-full bg-text-primary/80" />
      <div className="grid flex-1 grid-cols-3 gap-1">
        <span className="col-span-2 rounded bg-bg-subtle" />
        <span className="rounded bg-bg-subtle" />
        <span className="rounded bg-bg-subtle" />
        <span className="col-span-2 rounded bg-bg-subtle" />
      </div>
    </div>
  );
  return (
    <div className="flex h-24 overflow-hidden rounded-xl border border-border-default">{theme === "system" ? [half("light"), half("dark")] : half(theme)}</div>
  );
}

export function PreferencesForm({ theme: initialTheme, dailySummary }: { theme: Theme; dailySummary: boolean }) {
  const [theme, setTheme] = useState(initialTheme);
  const [summary, setSummary] = useState(dailySummary);
  const [, start] = useTransition();

  // The server's choice wins on a new device.
  useEffect(() => applyTheme(initialTheme), [initialTheme]);

  const pick = (t: Theme) => {
    setTheme(t);
    applyTheme(t);
    start(async () => void (await updatePreferences({ theme: t })));
  };

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-title-17 text-text-primary">Theme</h2>
        <div role="radiogroup" aria-label="Theme" className="grid max-w-[620px] grid-cols-3 gap-3">
          {THEMES.map((t) => (
            <div
              key={t.id}
              onClick={() => pick(t.id)}
              className={cn(
                "flex cursor-pointer flex-col gap-3 rounded-2xl border bg-bg-surface p-3",
                theme === t.id ? "border-border-focus ring-1 ring-border-focus" : "border-border-default hover:border-border-strong",
              )}
            >
              <Swatch theme={t.id} />
              <div className="flex items-center gap-2">
                <Radio selected={theme === t.id} onSelect={() => pick(t.id)} label={t.label} />
                <span className="text-label-13 text-text-primary">{t.label}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="text-caption-12 text-text-tertiary">System follows your computer&apos;s setting.</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title-17 text-text-primary">Email</h2>
        <div className="flex max-w-[620px] flex-col divide-y divide-border-default rounded-2xl border border-border-default bg-bg-surface">
          <div className="flex items-center justify-between gap-6 px-5 py-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-label-13 text-text-primary">Daily summary</span>
              <span className="text-body-15 text-text-secondary">
                One email a day with new comments, reactions and direction changes. Only sent on days with activity.
              </span>
            </div>
            <Toggle
              label="Daily summary"
              checked={summary}
              onChange={(next) => {
                setSummary(next);
                start(async () => void (await updatePreferences({ daily_summary: next })));
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-6 px-5 py-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-label-13 text-text-primary">Account and billing emails</span>
              <span className="text-body-15 text-text-secondary">Sign-in links, invites, receipts and payment notices. These always send.</span>
            </div>
            <Toggle label="Account and billing emails" checked disabled />
          </div>
        </div>
      </section>
    </div>
  );
}
