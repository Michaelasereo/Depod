"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/controls";
import { Modal } from "@/components/ui/overlays";
import { Overlay } from "@/components/app/moodboard-dialogs";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { prepare } from "@/lib/upload/prepare";
import { leaveWorkspace, updateWorkspace } from "@/app/workspace/actions";

export function WorkspaceForm({
  id,
  name,
  label,
  logo,
  personal,
  isOwner,
  onlyOwner,
}: {
  id: string;
  name: string;
  label: string;
  logo: string | null;
  personal: boolean;
  isOwner: boolean;
  onlyOwner: boolean;
}) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [logoUrl, setLogoUrl] = useState(logo);
  const [saved, setSaved] = useState<string>();
  const [error, setError] = useState<string>();
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();

  const upload = (f: File) =>
    start(async () => {
      setError(undefined);
      try {
        const p = await prepare(f);
        const path = `${id}/logo/${crypto.randomUUID()}.webp`;
        const { error: e } = await supabaseBrowser().storage.from("images").upload(path, p.blob, { contentType: p.blob.type, upsert: false });
        if (e) throw e;
        const r = await updateWorkspace(id, { logo_path: path });
        if (!r.ok) throw new Error(r.error);
        setLogoUrl(URL.createObjectURL(p.blob));
        router.refresh();
      } catch {
        setError("We couldn't change the logo. Try a PNG or JPG under 20 MB.");
      }
    });

  const rename = (value: string) => {
    if (!value.trim() || value.trim() === name) return;
    start(async () => {
      const r = await updateWorkspace(id, { name: value });
      if (!r.ok) return setError("We couldn't rename the workspace. Only owners can.");
      setSaved("Saved");
      setTimeout(() => setSaved(undefined), 2000);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {!personal && (
        <div className="flex items-center gap-4">
          <span className="size-16 rounded-2xl bg-action-primary bg-cover bg-center" style={logoUrl ? { backgroundImage: `url("${logoUrl}")` } : undefined} />
          {isOwner && (
            <Button variant="secondary" size="small" onClick={() => file.current?.click()} disabled={pending}>
              Change logo
            </Button>
          )}
          <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </div>
      )}

      <label className="flex max-w-[420px] flex-col gap-2">
        <span className="text-label-13 text-text-primary">Workspace name</span>
        <Input
          defaultValue={personal ? label : name}
          placeholder="Studio Co."
          disabled={personal || !isOwner}
          maxLength={80}
          onBlur={(e) => rename(e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        />
        {saved && <span className="text-caption-12 text-text-tertiary">{saved}</span>}
        {personal && (
          <span className="text-caption-12 text-text-tertiary">Your personal workspace is just for you. Create a team workspace to work with others.</span>
        )}
      </label>
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}

      {!personal && (
        <div className="flex items-center justify-between gap-6 rounded-2xl border border-border-default bg-bg-surface px-5 py-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-label-13 text-text-primary">Leave {name}</span>
            <span className="max-w-[520px] text-body-15 text-text-secondary">
              You&apos;ll lose access to its projects. What you added stays with the team.{onlyOwner && " The only owner has to make someone else owner first."}
            </span>
          </div>
          <Button variant="danger" leadingIcon="logout" disabled={onlyOwner} onClick={() => setLeaving(true)}>
            Leave workspace
          </Button>
        </div>
      )}

      {leaving && (
        <Overlay onClose={() => setLeaving(false)}>
          <Modal
            title={`Leave ${name}?`}
            body="You'll lose access to its projects. Everything you added stays with the team."
            secondaryLabel="Cancel"
            onSecondary={() => setLeaving(false)}
            primaryLabel={pending ? "Leaving…" : "Leave"}
            primaryVariant="danger"
            onPrimary={() =>
              start(async () => {
                const r = await leaveWorkspace(id);
                if (!r.ok) {
                  setLeaving(false);
                  return setError(r.error === "last_owner" ? "Make someone else owner first." : "We couldn't leave the workspace. Try again.");
                }
                router.push("/home");
                router.refresh();
              })
            }
            onClose={() => setLeaving(false)}
          />
        </Overlay>
      )}
    </div>
  );
}
