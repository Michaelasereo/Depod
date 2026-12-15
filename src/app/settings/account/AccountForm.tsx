"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/controls";
import { Avatar } from "@/components/ui/display";
import { Modal } from "@/components/ui/overlays";
import { Overlay } from "@/components/app/moodboard-dialogs";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { prepare } from "@/lib/upload/prepare";
import { initialsOf } from "@/lib/format";
import { deleteAccount, updateProfile } from "./actions";
import { useConfirmGuard } from "@/components/security/ConfirmProvider";

export function AccountForm({
  name,
  fallbackName,
  email,
  photo,
  personalId,
  soleOwnerOf,
}: {
  name: string;
  fallbackName: string;
  email: string;
  photo: string | null;
  personalId: string | null;
  soleOwnerOf: string[];
}) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState(photo);
  const [saved, setSaved] = useState<string>();
  const [error, setError] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, start] = useTransition();
  const guard = useConfirmGuard();

  const flash = (m: string) => {
    setSaved(m);
    setTimeout(() => setSaved(undefined), 2000);
  };

  const upload = (f: File) =>
    start(async () => {
      setError(undefined);
      if (!personalId) return setError("We couldn't change your photo. Try again.");
      try {
        const p = await prepare(f);
        const path = `${personalId}/avatar/${crypto.randomUUID()}.webp`;
        const { error: e } = await supabaseBrowser().storage.from("images").upload(path, p.blob, { contentType: p.blob.type });
        if (e) throw e;
        const r = await updateProfile({ avatar: path });
        if (!r.ok) throw new Error(r.error);
        setSrc(URL.createObjectURL(p.blob));
        router.refresh();
      } catch {
        setError("We couldn't change your photo. Try a PNG or JPG under 20 MB.");
      }
    });

  const rename = (value: string) => {
    if (value.trim() === name.trim()) return;
    start(async () => {
      const r = await updateProfile({ name: value });
      if (!r.ok) return setError("We couldn't save your name. Try again.");
      flash("Saved");
      router.refresh();
    });
  };

  const blocked = soleOwnerOf.length > 0;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Avatar initials={initialsOf(fallbackName)} size={40} src={src ?? undefined} name={fallbackName} />
        <Button variant="secondary" size="small" onClick={() => file.current?.click()} disabled={pending}>
          Change photo
        </Button>
        {src && (
          <Button
            variant="ghost"
            size="small"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await updateProfile({ avatar: null });
                setSrc(null);
                router.refresh();
              })
            }
          >
            Remove
          </Button>
        )}
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      </div>

      <label className="flex max-w-[420px] flex-col gap-2">
        <span className="text-label-13 text-text-primary">Name</span>
        <Input
          defaultValue={name}
          placeholder={fallbackName}
          maxLength={80}
          onBlur={(e) => rename(e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        {saved && <span className="text-caption-12 text-text-tertiary">{saved}</span>}
      </label>

      <label className="flex max-w-[420px] flex-col gap-2">
        <span className="text-label-13 text-text-primary">Email</span>
        <Input value={email} disabled readOnly />
        <span className="text-caption-12 text-text-tertiary">You sign in with this email.</span>
      </label>
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}

      <div className="flex items-center justify-between gap-6 rounded-2xl border border-border-default bg-bg-surface px-5 py-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-label-13 text-text-primary">Delete account</span>
          <span className="max-w-[520px] text-body-15 text-text-secondary">
            Removes your personal workspace and its files. Moodboards you added to team workspaces stay with those teams.
            {blocked && ` Make someone else owner of ${soleOwnerOf.join(", ")} first.`}
          </span>
        </div>
        <Button variant="danger" leadingIcon="trash" disabled={blocked} onClick={() => setDeleting(true)}>
          Delete account
        </Button>
      </div>

      {deleting && (
        <Overlay onClose={() => setDeleting(false)}>
          <Modal
            title="Delete your account?"
            body="Your personal workspace and its files are deleted within 30 days. Moodboards you added to team workspaces stay with those teams. If you're the only owner of a team workspace, make someone else owner first."
            secondaryLabel="Cancel"
            onSecondary={() => setDeleting(false)}
            primaryLabel={pending ? "Deleting…" : "Delete account"}
            primaryVariant="danger"
            primaryDisabled={pending || typed.trim().toLowerCase() !== email.toLowerCase()}
            onPrimary={() =>
              start(async () => {
                const r = await guard(() => deleteAccount(typed));
                if (!r.ok && r.error === "confirm") return;
                if (!r.ok) {
                  setDeleting(false);
                  return setError(
                    r.error === "only_owner" ? "Make someone else owner of your team workspaces first." : "We couldn't delete your account. Try again.",
                  );
                }
                await supabaseBrowser().auth.signOut();
                window.location.assign("/sign-in");
              })
            }
            onClose={() => setDeleting(false)}
          >
            <label className="flex flex-col gap-2">
              <span className="text-label-13 text-text-primary">Type your email to confirm</span>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={email} autoFocus />
            </label>
          </Modal>
        </Overlay>
      )}
    </div>
  );
}
