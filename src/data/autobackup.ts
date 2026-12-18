// Otomatik yedek klasörü (File System Access API; Chrome/Edge masaüstü). Günde en çok bir dosya yazılır,
// klasörde yalnızca uygulamanın kendi yazdığı "tabak-yedek-*.json" dosyalarına dokunulur.
import { backupFileName, buildBackup, localDay, markBackedUp } from "./backup.ts";
import { db } from "./db.ts";
import { safetyDb } from "./safety.ts";
import { Capacitor } from "@capacitor/core";

type PermDir = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: "readwrite" }) => Promise<PermissionState>;
};

export const autoBackupSupported = () => !Capacitor.isNativePlatform() && typeof window !== "undefined" && "showDirectoryPicker" in window;

export async function chooseBackupFolder(): Promise<string> {
  const picker = (window as unknown as { showDirectoryPicker: (o: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  const handle = (await picker({ id: "tabak-yedek", mode: "readwrite", startIn: "documents" })) as PermDir;
  await safetyDb().handles.put({ key: "backupDir", handle });
  await db().settings.put({ key: "backupFolderName", value: handle.name });
  await writeBackupTo(handle);
  return handle.name;
}

export async function forgetBackupFolder() {
  await safetyDb().handles.delete("backupDir");
  await db().settings.put({ key: "backupFolderName", value: null });
}

async function writeBackupTo(dir: FileSystemDirectoryHandle) {
  const backup = await buildBackup();
  const file = await dir.getFileHandle(backupFileName(), { create: true });
  const w = await file.createWritable();
  await w.write(JSON.stringify(backup));
  await w.close();
  await markBackedUp(backup.createdAt);
  await db().meta.put({ key: "lastAutoBackupDay", value: localDay(new Date()) });
}

/** Açılışta çağrılır. İzin istemek kullanıcı hareketi gerektirdiği için burada istenmez. */
export async function runAutoBackup(): Promise<"done" | "skipped" | "needs-permission" | "unsupported"> {
  if (!autoBackupSupported()) return "unsupported";
  const row = await safetyDb().handles.get("backupDir");
  if (!row) return "skipped";
  const last = (await db().meta.get("lastAutoBackupDay"))?.value;
  if (last === localDay(new Date())) return "skipped";
  const dir = row.handle as PermDir;
  const state = (await dir.queryPermission?.({ mode: "readwrite" })) ?? "granted";
  if (state !== "granted") return "needs-permission";
  await writeBackupTo(dir);
  return "done";
}

/** "İzin ver ve yedekle" düğmesi (kullanıcı hareketiyle) */
export async function grantAndBackup(): Promise<boolean> {
  const row = await safetyDb().handles.get("backupDir");
  if (!row) return false;
  const dir = row.handle as PermDir;
  const state = (await dir.requestPermission?.({ mode: "readwrite" })) ?? "granted";
  if (state !== "granted") return false;
  await writeBackupTo(dir);
  return true;
}
