"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/icon/Icon";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/* 59c Offline: a pill at the top while the connection is down. */
export function OfflineNotice() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-4 z-[60] flex justify-center">
      <span className="inline-flex items-center gap-2 rounded-full bg-bg-inverse px-4 py-2 text-label-13 text-text-inverse shadow-float">
        <Icon name="alert" size={16} /> You&apos;re offline. Changes save when you&apos;re back online.
      </span>
    </div>
  );
}
