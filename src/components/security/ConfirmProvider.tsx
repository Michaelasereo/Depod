"use client";

import { createContext, useCallback, useContext, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/overlays";
import { CodeInput } from "@/components/auth/CodeInput";
import { startConfirm, submitConfirm } from "@/app/confirm/actions";

/*
 * Figma 65 Confirm it's you. Wrap a protected action with guard(): when the server says "confirm",
 * the dialog asks for a code (email, or the authenticator app), then the action runs again.
 */
type Guard = <T>(run: () => Promise<T>) => Promise<T>;
const Ctx = createContext<Guard | null>(null);

const needsConfirm = (r: unknown) => typeof r === "object" && r !== null && "error" in r && (r as { error?: unknown }).error === "confirm";

/** True when the person closed the dialog without confirming: show nothing. */
export const cancelled = (r: unknown) => needsConfirm(r);

export function useConfirmGuard(): Guard {
  const g = useContext(Ctx);
  if (!g) throw new Error("useConfirmGuard needs ConfirmProvider");
  return g;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<Mode | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  /** Sends the code (or finds out an authenticator app is on), then opens the dialog. */
  const ask = useCallback(async () => {
    const r = await startConfirm();
    if (!("error" in r) && r.mode === "done") return true;
    const initial: Mode = "error" in r ? { kind: "error", message: r.error } : r.mode === "email" ? { kind: "email", masked: r.masked } : { kind: "authenticator" };
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setDialog(initial);
    });
  }, []);
  const finish = (ok: boolean) => {
    setDialog(null);
    resolver.current?.(ok);
    resolver.current = null;
  };

  const guard: Guard = useCallback(
    async (run) => {
      const first = await run();
      if (!needsConfirm(first)) return first;
      return (await ask()) ? run() : first;
    },
    [ask],
  );

  return (
    <Ctx.Provider value={guard}>
      {children}
      {dialog && <ConfirmDialog initial={dialog} onDone={finish} />}
    </Ctx.Provider>
  );
}

type Mode = { kind: "email"; masked: string } | { kind: "authenticator" } | { kind: "error"; message: string };

function ConfirmDialog({ initial, onDone }: { initial: Mode; onDone: (ok: boolean) => void }) {
  const mode = initial;
  const [error, setError] = useState<string>();
  const [note, setNote] = useState<string>();
  const [pending, start] = useTransition();
  const [attempt, setAttempt] = useState(0);

  const body =
    mode.kind === "email"
      ? `We sent a 6-digit code to ${mode.masked}. It expires in 10 minutes.`
      : mode.kind === "authenticator"
        ? "Enter the 6-digit code from your authenticator app."
        : mode.message;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-bg-overlay p-4"
      onKeyDown={(e) => e.key === "Escape" && onDone(false)}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const code = String(new FormData(e.currentTarget).get("code") ?? "");
          start(async () => {
            const r = await submitConfirm(code);
            if (r.ok) return onDone(true);
            setError(r.error);
            setAttempt((n) => n + 1);
          });
        }}
      >
        <Modal
          title="Confirm it's you"
          body={body}
          secondaryLabel="Cancel"
          onSecondary={() => onDone(false)}
          primaryLabel={pending ? "Checking…" : "Confirm"}
          primaryType="submit"
          primaryDisabled={pending || mode.kind === "error"}
          onClose={() => onDone(false)}
        >
          {(mode.kind === "email" || mode.kind === "authenticator") && (
            <>
              <CodeInput key={attempt} error={!!error} />
              {error && <p className="text-caption-12 text-text-danger">{error}</p>}
              {mode.kind === "email" && (
                <div className="flex flex-col gap-1">
                  <Button
                    htmlType="button"
                    variant="ghost"
                    size="small"
                    className="self-start"
                    disabled={pending}
                    onClick={() =>
                      start(async () => {
                        setError(undefined);
                        const r = await startConfirm();
                        if ("error" in r) return setError(r.error);
                        setNote("New code sent. The old one no longer works.");
                        setAttempt((n) => n + 1);
                      })
                    }
                  >
                    Resend code
                  </Button>
                  {note && <p className="text-caption-12 text-text-secondary">{note}</p>}
                </div>
              )}
            </>
          )}
        </Modal>
      </form>
    </div>
  );
}
