"use client";

import type { BentoDoc } from "@/lib/bento/doc";

/*
 * The try-before-signup board (31–33) lives in this browser only, in IndexedDB, so it survives a refresh
 * and the sign-up redirect. /try/save moves it into the new account, then clears it.
 */
export type TryImage = { id: string; blob: Blob; width: number; height: number; hash: string; name: string; type: string };
export type TryBoard = { images: TryImage[]; doc: BentoDoc; savedAt: number };

const DB = "depod-try";
const STORE = "board";
const KEY = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadBoard(): Promise<TryBoard | null> {
  try {
    return ((await run("readonly", (s) => s.get(KEY))) as TryBoard | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function saveBoard(board: Omit<TryBoard, "savedAt">) {
  try {
    await run("readwrite", (s) => s.put({ ...board, savedAt: Date.now() }, KEY));
  } catch {}
}

export async function clearBoard() {
  try {
    await run("readwrite", (s) => s.delete(KEY));
  } catch {}
}
