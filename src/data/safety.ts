// Veri kaybına karşı koruma (plan §2.6): anlık görüntüler ayrı bir veritabanında tutulur, böylece ana
// veritabanının göçü ya da geri yüklenmesi bunları etkilemez.
import Dexie, { type EntityTable } from "dexie";

export type SnapshotReason = "daily" | "before-import" | "before-restore" | "before-migration" | "manual";

export const SNAPSHOT_REASON_LABELS: Record<SnapshotReason, string> = {
  daily: "Günlük otomatik",
  "before-import": "İçe aktarmadan önce",
  "before-restore": "Geri yüklemeden önce",
  "before-migration": "Veritabanı güncellemesinden önce",
  manual: "Elle alınan",
};

export interface Snapshot {
  id: string;
  createdAt: string;
  reason: SnapshotReason;
  /** gzip ile sıkıştırılmış yedek dosyası (JSON) */
  data: Uint8Array;
  bytes: number;
  sha256: string;
  counts: Record<string, number>;
  schemaVersion: number;
}

export interface HandleRow {
  key: string;
  handle: FileSystemDirectoryHandle;
}

export class SafetyDB extends Dexie {
  snapshots!: EntityTable<Snapshot, "id">;
  handles!: EntityTable<HandleRow, "key">;
  constructor(name = "tabak-safety") {
    super(name);
    this.version(1).stores({ snapshots: "&id, createdAt, reason", handles: "&key" });
  }
}

let safetyInstance: SafetyDB | null = null;
export const safetyDb = () => (safetyInstance ??= new SafetyDB());
export const setSafetyDb = (d: SafetyDB | null) => {
  safetyInstance = d;
};

export const DAILY_KEEP = 14;
export const OPERATION_KEEP = 5;

export async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function gunzip(data: Uint8Array): Promise<string> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

export async function sha256Hex(text: string | Uint8Array): Promise<string> {
  const buf = typeof text === "string" ? new TextEncoder().encode(text) : text;
  const h = await crypto.subtle.digest("SHA-256", buf as BufferSource);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Saklama kuralı: son 14 günlük görüntü (günde bir) + son 5 işlem öncesi görüntü */
export async function pruneSnapshots() {
  const all = await safetyDb().snapshots.orderBy("createdAt").reverse().toArray();
  const daily = all.filter((s) => s.reason === "daily");
  const ops = all.filter((s) => s.reason !== "daily" && s.reason !== "manual");
  const manual = all.filter((s) => s.reason === "manual");
  const drop = [...daily.slice(DAILY_KEEP), ...ops.slice(OPERATION_KEEP), ...manual.slice(OPERATION_KEEP)].map((s) => s.id);
  await safetyDb().snapshots.bulkDelete(drop);
  return drop.length;
}
