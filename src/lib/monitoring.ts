/*
 * Error reporting to Sentry, with no SDK: one envelope per error, sent with fetch.
 * Off unless NEXT_PUBLIC_SENTRY_DSN is set. Works in the browser and on the server.
 */
type Dsn = { url: string; key: string };

function parseDsn(dsn: string | undefined): Dsn | null {
  if (!dsn) return null;
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\//, "");
    return { url: `${u.protocol}//${u.host}/api/${project}/envelope/`, key: u.username };
  } catch {
    return null;
  }
}

export function reportError(error: unknown, extra?: Record<string, unknown>) {
  const dsn = parseDsn(process.env.NEXT_PUBLIC_SENTRY_DSN);
  if (!dsn) return;
  const err = error instanceof Error ? error : new Error(String(error));
  const event = {
    event_id: crypto.randomUUID().replace(/-/g, ""),
    timestamp: Date.now() / 1000,
    platform: "javascript",
    level: "error",
    environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
    release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
    request: typeof window !== "undefined" ? { url: window.location.pathname } : undefined,
    exception: {
      values: [
        { type: err.name, value: err.message, stacktrace: err.stack ? { frames: [{ filename: "stack", function: err.stack.slice(0, 2000) }] } : undefined },
      ],
    },
    extra: { digest: (err as { digest?: string }).digest, ...extra },
  };
  const body = `${JSON.stringify({ event_id: event.event_id, sent_at: new Date().toISOString() })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}`;
  void fetch(`${dsn.url}?sentry_key=${dsn.key}&sentry_version=7`, { method: "POST", body, keepalive: true }).catch(() => {});
}
