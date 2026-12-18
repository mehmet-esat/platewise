// Yedekleme, geri yükleme, anlık görüntüler ve dışa aktarma (plan §2.6).
import { z } from "zod";
import { db, nowIso, SCHEMA_VERSION, USER_TABLES, type UserTable } from "./db.ts";
import { gunzip, gzip, pruneSnapshots, safetyDb, sha256Hex, type Snapshot, type SnapshotReason } from "./safety.ts";

export const BACKUP_APP = "tabak";
export const BACKUP_FORMAT = 1;

export type BackupData = Record<UserTable, Record<string, unknown>[]>;

export interface BackupFile {
  app: typeof BACKUP_APP;
  format: number;
  schemaVersion: number;
  createdAt: string;
  counts: Record<string, number>;
  sha256: string;
  data: BackupData;
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

const photoUrl = z.string().regex(/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+={0,2}$/i);

function dataUrlToBlob(u: string): Blob {
  const [header, payload] = photoUrl.parse(u).split(",");
  const bytes = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: header.slice(5, -7) });
}

/** Tüm kullanıcı tabloları (silinenler dahil). Etiket fotoğrafları metne çevrilir. */
export async function exportUserData(): Promise<BackupData> {
  const data = {} as BackupData;
  await db().transaction("r", USER_TABLES.map((t) => db()[t]), async () => {
    for (const t of USER_TABLES) data[t] = (await db()[t].toArray()) as unknown as Record<string, unknown>[];
  });
  for (const row of data.userFoods) {
    if (row.labelPhoto instanceof Blob) row.labelPhoto = { dataUrl: await blobToDataUrl(row.labelPhoto) };
  }
  return data;
}

export const countsOf = (data: BackupData) => Object.fromEntries(USER_TABLES.map((t) => [t, data[t]?.length ?? 0]));

export async function buildBackup(): Promise<BackupFile> {
  const data = await exportUserData();
  return { app: BACKUP_APP, format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, createdAt: nowIso(), counts: countsOf(data), sha256: await sha256Hex(JSON.stringify(data)), data };
}

export const backupFileName = (d = new Date()) => `platewise-yedek-${d.toISOString().slice(0, 10)}.json`;

// ------------------------------------------------------------------ doğrulama

const versioned = z.object({ id: z.string().min(1), createdAt: z.string(), updatedAt: z.string(), rev: z.number().int().positive(), deletedAt: z.string().nullable().optional() }).passthrough();
const nutrients = z.object({ kcal: z.number().nullable(), protein: z.number().nullable(), carbs: z.number().nullable(), fat: z.number().nullable(), fiber: z.number().nullable(), sugar: z.number().nullable(), satFat: z.number().nullable(), salt: z.number().nullable() });
const quantity = z.union([
  z.object({ mode: z.literal("base"), amount: z.number().nonnegative(), unit: z.enum(["g", "ml"]) }),
  z.object({ mode: z.literal("serving"), servingIndex: z.number().int().nonnegative(), count: z.number().nonnegative() }),
  z.object({ mode: z.literal("package"), count: z.number().nonnegative() }),
]);
const snapshot = z.object({ nameTr: z.string(), basis: z.enum(["g", "ml"]), per100: nutrients, confidence: z.string(), source: z.object({ kind: z.string() }).passthrough() }).passthrough();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const TABLE_SCHEMAS: Record<UserTable, z.ZodTypeAny> = {
  entries: versioned.extend({ date: day, meal: z.enum(["breakfast", "lunch", "dinner", "snack"]), slot: z.number().int().positive(), foodId: z.string(), quantity, snapshot, nutrients }),
  userFoods: versioned.extend({
    food: z.object({ id: z.string(), nameTr: z.string(), basis: z.enum(["g", "ml"]), per100: nutrients }).passthrough(),
    labelPhoto: z.object({ dataUrl: photoUrl }).nullish(),
  }),
  recipes: versioned.extend({ name: z.string(), ingredients: z.array(z.object({ foodId: z.string(), snapshot, quantity, nutrients }).passthrough()), cookedWeight: z.number().positive().nullable(), servings: z.number().positive() }),
  water: versioned.extend({ date: day, ml: z.number().nonnegative() }),
  activities: versioned.extend({ date: day, kind: z.enum(["cardio", "strength", "other"]), name: z.string() }),
  templates: versioned.extend({ name: z.string(), exercises: z.array(z.object({ name: z.string() }).passthrough()) }),
  exercises: versioned.extend({ name: z.string(), kind: z.enum(["cardio", "strength", "other"]) }),
  body: versioned.extend({ date: day, weightKg: z.number().positive().nullable(), waistCm: z.number().positive().nullable() }),
  settings: z.object({ key: z.string(), value: z.unknown() }),
};

export interface BackupPreview {
  createdAt: string;
  schemaVersion: number;
  days: number;
  firstDay: string | null;
  lastDay: string | null;
  counts: Record<string, number>;
}

export type VerifyResult = { ok: true; backup: BackupFile; preview: BackupPreview } | { ok: false; error: string };

/** Yedek dosyasını doğrular: biçim, özet (SHA-256), şema sürümü ve tablo şemaları. */
export async function verifyBackup(text: string): Promise<VerifyResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "Dosya okunamadı: geçerli bir JSON değil ya da kesik." };
  }
  const head = z.object({ app: z.literal(BACKUP_APP), format: z.number(), schemaVersion: z.number().int(), createdAt: z.string(), sha256: z.string().length(64), data: z.record(z.string(), z.array(z.unknown())) }).safeParse(parsed);
  if (!head.success) return { ok: false, error: "Bu bir Platewise yedek dosyası değil ya da dosya eksik." };
  const b = head.data;
  if (b.format > BACKUP_FORMAT) return { ok: false, error: "Yedek, uygulamanın daha yeni bir sürümüyle alınmış; önce uygulamayı güncelleyin." };
  if (b.schemaVersion > SCHEMA_VERSION) return { ok: false, error: `Yedek daha yeni bir veri şemasıyla (sürüm ${b.schemaVersion}) alınmış; bu sürüm ${SCHEMA_VERSION}. Önce uygulamayı güncelleyin.` };
  const digest = await sha256Hex(JSON.stringify(b.data));
  if (digest !== b.sha256) return { ok: false, error: "Dosyanın özeti tutmuyor: dosya bozulmuş ya da değiştirilmiş. Hiçbir şey aktarılmadı." };
  const data = {} as BackupData;
  for (const t of USER_TABLES) {
    const rows = (b.data[t] ?? []) as unknown[];
    const schema = TABLE_SCHEMAS[t];
    for (const [i, r] of rows.entries()) {
      const res = schema.safeParse(r);
      if (!res.success) return { ok: false, error: `Yedekteki ${t} tablosunun ${i + 1}. kaydı geçersiz (${res.error.issues[0]?.path.join(".") ?? "?"}). Hiçbir şey aktarılmadı.` };
    }
    data[t] = rows as Record<string, unknown>[];
  }
  const backup = { ...(b as unknown as BackupFile), data };
  const days = new Set(data.entries.filter((e) => !e.deletedAt).map((e) => String(e.date)));
  const sorted = [...days].sort();
  return {
    ok: true,
    backup,
    preview: { createdAt: b.createdAt, schemaVersion: b.schemaVersion, days: days.size, firstDay: sorted[0] ?? null, lastDay: sorted.at(-1) ?? null, counts: countsOf(data) },
  };
}

// ------------------------------------------------------------------ anlık görüntüler

export async function takeSnapshot(reason: SnapshotReason): Promise<Snapshot> {
  const backup = await buildBackup();
  const text = JSON.stringify(backup);
  const data = await gzip(text);
  const snap: Snapshot = { id: crypto.randomUUID(), createdAt: backup.createdAt, reason, data, bytes: data.byteLength, sha256: backup.sha256, counts: backup.counts, schemaVersion: SCHEMA_VERSION };
  await safetyDb().snapshots.add(snap);
  await pruneSnapshots();
  return snap;
}

/** Günün ilk açılışında bir kez */
export async function dailySnapshotIfNeeded(now = new Date()): Promise<Snapshot | null> {
  const today = localDay(now);
  const last = await safetyDb().snapshots.where("reason").equals("daily").reverse().sortBy("createdAt");
  if (last[0] && localDay(new Date(last[0].createdAt)) === today) return null;
  const counts = await Promise.all(USER_TABLES.map((t) => db()[t].count()));
  if (counts.every((c) => c === 0)) return null; // boş veritabanının görüntüsü alınmaz
  return takeSnapshot("daily");
}

export const snapshotText = (s: Snapshot) => gunzip(s.data);

// ------------------------------------------------------------------ geri yükleme

export type RestoreMode = "replace" | "merge";

export interface RestoreResult {
  mode: RestoreMode;
  written: Record<string, number>;
  snapshotId: string;
}

/**
 * Doğrulanmış yedeği geri yükler. Önce otomatik anlık görüntü alınır; tüm yazma tek işlemdedir.
 * Birleştirmede aynı kimlikli kayıt yinelenmez: daha yeni olan (updatedAt) kalır.
 */
export async function restoreBackup(backup: BackupFile, mode: RestoreMode, reason: SnapshotReason = "before-restore"): Promise<RestoreResult> {
  const snap = await takeSnapshot(reason);
  const written: Record<string, number> = {};
  const data = backup.data;
  for (const row of data.userFoods ?? []) {
    const p = row.labelPhoto as { dataUrl?: string } | null | undefined;
    if (p?.dataUrl) row.labelPhoto = dataUrlToBlob(p.dataUrl);
  }
  await db().transaction("rw", USER_TABLES.map((t) => db()[t]), async () => {
    for (const t of USER_TABLES) {
      const tbl = db()[t] as unknown as { clear(): Promise<void>; bulkPut(r: unknown[]): Promise<unknown>; get(k: string): Promise<Record<string, unknown> | undefined> };
      const rows = data[t] ?? [];
      if (mode === "replace") {
        await tbl.clear();
        await tbl.bulkPut(rows);
        written[t] = rows.length;
        continue;
      }
      const keep: unknown[] = [];
      for (const r of rows) {
        const key = (t === "settings" ? r.key : r.id) as string;
        const cur = await tbl.get(key);
        if (!cur) keep.push(r);
        else if (t !== "settings" && String(r.updatedAt) > String(cur.updatedAt)) keep.push(r);
      }
      await tbl.bulkPut(keep);
      written[t] = keep.length;
    }
  });
  return { mode, written, snapshotId: snap.id };
}

export async function restoreSnapshot(id: string): Promise<RestoreResult> {
  const s = await safetyDb().snapshots.get(id);
  if (!s) throw new Error("Anlık görüntü bulunamadı.");
  const v = await verifyBackup(await gunzip(s.data));
  if (!v.ok) throw new Error(v.error);
  return restoreBackup(v.backup, "replace");
}

// ------------------------------------------------------------------ yardımcılar

export function localDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function lastBackupAt(): Promise<string | null> {
  return ((await db().meta.get("lastBackupAt"))?.value as string) ?? null;
}

export async function markBackedUp(at = nowIso()) {
  await db().meta.put({ key: "lastBackupAt", value: at });
}
