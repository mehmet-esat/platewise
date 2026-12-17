// Açılışta bir kez: kalıcı depolama isteği, günlük anlık görüntü, Silinenler temizliği, paket güncellemesi.
import { dailySnapshotIfNeeded } from "@/data/backup.ts";
import { purgeTrash } from "@/data/repo.ts";
import { checkDatasetUpdates } from "@/data/refstore.ts";
import { runAutoBackup } from "@/data/autobackup.ts";
import { db } from "@/data/db.ts";

export interface BootResult {
  persisted: boolean | null;
  purged: number;
  flagged: number;
  autoBackup: "done" | "skipped" | "needs-permission" | "error" | "unsupported";
  error?: string;
}

let once: Promise<BootResult> | null = null;

/** Bir kez çalışır (geliştirmede StrictMode etkileri iki kez çağırsa da anlık görüntü yinelenmez). */
export function boot(): Promise<BootResult> {
  once ??= runBoot();
  return once;
}

async function runBoot(): Promise<BootResult> {
  const res: BootResult = { persisted: null, purged: 0, flagged: 0, autoBackup: "skipped" };
  try {
    await db().open();
  } catch (e) {
    res.error = e instanceof Error ? e.message : String(e);
    return res;
  }
  try {
    if (navigator.storage?.persisted) {
      res.persisted = await navigator.storage.persisted();
      if (!res.persisted && navigator.storage.persist) res.persisted = await navigator.storage.persist();
    }
  } catch {
    res.persisted = null;
  }
  const tasks: Promise<unknown>[] = [
    dailySnapshotIfNeeded().catch(() => null),
    purgeTrash().then((n) => (res.purged = n)).catch(() => 0),
    checkDatasetUpdates().then((r) => (res.flagged = r.flagged)).catch(() => null),
  ];
  await Promise.all(tasks);
  res.autoBackup = await runAutoBackup().catch(() => "error" as const);
  return res;
}
