"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/*
 * Product analytics with PostHog, off unless NEXT_PUBLIC_POSTHOG_KEY is set.
 * Page views only, no session recording, no autocapture of inputs; respects Do Not Track.
 */
let ready: Promise<typeof import("posthog-js").default> | null = null;

function load() {
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (!key || typeof window === "undefined" || navigator.doNotTrack === "1") return null;
  ready ??= import("posthog-js").then(({ default: posthog }) => {
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
      capture_pageview: false,
      autocapture: false,
      disable_session_recording: true,
      persistence: "localStorage",
    });
    return posthog;
  });
  return ready;
}

/** Record a product event (no-op without a key). */
export function track(event: string, props?: Record<string, unknown>) {
  void load()?.then((p) => p.capture(event, props));
}

export function Analytics() {
  const path = usePathname();
  useEffect(() => {
    void load()?.then((p) => p.capture("$pageview", { $current_url: window.location.origin + path }));
  }, [path]);
  return null;
}
