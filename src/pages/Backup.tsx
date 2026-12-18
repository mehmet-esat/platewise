import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, Upload, FolderOpen, History, Trash2, RotateCcw, HardDrive, FileSpreadsheet } from "lucide-react";
import { buildBackup, backupFileName, lastBackupAt, markBackedUp, restoreBackup, restoreSnapshot, takeSnapshot, verifyBackup, type BackupFile, type BackupPreview, type RestoreMode } from "@/data/backup.ts";
import { safetyDb, SNAPSHOT_REASON_LABELS } from "@/data/safety.ts";
import { listTrash, restoreDeleted, TRASH_DAYS, type TrashItem } from "@/data/repo.ts";
import { autoBackupSupported, chooseBackupFolder, forgetBackupFolder, grantAndBackup } from "@/data/autobackup.ts";
import { exportCsv } from "@/data/csv.ts";
import { exportText } from "@/data/export.ts";
import { Capacitor } from "@capacitor/core";
import { fmtDateTime } from "@/core/date.ts";
import { fmtInt } from "@/core/text.ts";
import { errorToast, toast, useSettings } from "@/app/store.ts";
import { Button, Card, Notice, PageHeader, Segmented, Sheet } from "@/ui/kit.tsx";

const TABLE_LABELS: Record<string, string> = { entries: "Günlük kaydı", userFoods: "Kendi besini", recipes: "Tarif", water: "Su kaydı", activities: "Aktivite", templates: "Antrenman şablonu", exercises: "Özel egzersiz", body: "Vücut ölçüsü", settings: "Ayar" };

function useStorage() {
  const [info, setInfo] = useState<{ persisted: boolean | null; usage: number | null; quota: number | null }>({ persisted: null, usage: null, quota: null });
  useEffect(() => {
    (async () => {
      const persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null;
      const est = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
      setInfo({ persisted, usage: est?.usage ?? null, quota: est?.quota ?? null });
    })().catch(() => {});
  }, []);
  return info;
}

const mb = (b: number | null) => (b == null ? "—" : b < 1e6 ? `${Math.max(1, Math.round(b / 1e3)).toLocaleString("tr-TR")} KB` : `${(b / 1e6).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} MB`);

export function BackupPage() {
  const native = Capacitor.isNativePlatform();
  const settings = useSettings();
  const storage = useStorage();
  const last = useLiveQuery(lastBackupAt, []);
  const snaps = useLiveQuery(() => safetyDb().snapshots.orderBy("createdAt").reverse().toArray(), []);
  const trash = useLiveQuery(listTrash, []);
  const [pending, setPending] = useState<{ backup: BackupFile; preview: BackupPreview; name: string } | null>(null);
  const [mode, setMode] = useState<RestoreMode>("merge");
  const [confirmSnap, setConfirmSnap] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sharedAt, setSharedAt] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    try {
      const b = await buildBackup();
      const result = await exportText(backupFileName(), JSON.stringify(b));
      if (result === "cancelled") return;
      if (result === "shared") return setSharedAt(b.createdAt);
      await markBackedUp(b.createdAt);
      toast({ text: "Yedek dosyası indirildi." });
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  };

  const pick = async (file: File) => {
    setMode("merge");
    const v = await verifyBackup(await file.text());
    if (!v.ok) return errorToast(new Error(v.error));
    setPending({ backup: v.backup, preview: v.preview, name: file.name });
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const r = await restoreBackup(pending.backup, mode);
      const n = Object.values(r.written).reduce((a, b) => a + b, 0);
      toast({ text: `Geri yüklendi: ${fmtInt(n)} kayıt yazıldı. Önceki hâliniz anlık görüntü olarak saklandı.` }, 7000);
      setPending(null);
    } catch (e) {
      errorToast(e);
    } finally {
      setBusy(false);
    }
  };

  const daysSince = last ? Math.floor((Date.now() - Date.parse(last)) / 86400_000) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Yedekleme" big />
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink">
              <HardDrive className="size-5" aria-hidden />
            </div>
            <div className="min-w-0 text-[13.5px] leading-5">
              <div className="font-semibold">Son yedek: {last ? fmtDateTime(last) : "henüz alınmadı"}</div>
              <div className="text-ink-2">
                {native ? "Uygulama depolaması" : storage.persisted ? "Kalıcı depolama" : storage.persisted === false ? "Tarayıcı yer açmak için verileri silebilir" : "Depolama durumu bilinmiyor"} · kullanılan {mb(storage.usage)}
                {storage.quota ? ` / ${mb(storage.quota)}` : ""}
              </div>
            </div>
          </div>
          {(daysSince == null || daysSince >= 7) && <Notice tone="warn">{daysSince == null ? "Hiç yedek alınmadı." : `Son yedek ${daysSince} gün önce.`} {native ? "Uygulamayı kaldırırsanız kayıtlar da silinir. Yedeği güvendiğiniz bir konuma kaydedin." : "Tarayıcı verileri silinirse kayıtlarınız da silinir. Bir yedek dosyası indirin."}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={download} disabled={busy}>
              <Download className="size-4" /> {native ? "Yedeği paylaş" : "Yedeği indir"}
            </Button>
            <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-accent-soft px-5 text-sm font-semibold text-accent-ink">
              <Upload className="size-4" aria-hidden /> Yedekten geri yükle
              <input type="file" accept={native ? "application/json" : "application/json,.json"} className="sr-only" onChange={(e) => (e.target.files?.[0] && pick(e.target.files[0]).catch(errorToast), (e.target.value = ""))} />
            </label>
          </div>
        </Card>

        {!native && <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="text-[16px] font-bold">Otomatik yedek klasörü</h2>
          {!autoBackupSupported() ? (
            <p className="text-[13px] text-ink-3">Bu tarayıcı klasöre yazmayı desteklemiyor (Chrome ya da Edge masaüstünde çalışır). Yedek dosyasını elle indirin.</p>
          ) : settings.backupFolderName ? (
            <>
              <p className="text-[13.5px] text-ink-2">
                Her gün ilk açılışta <strong>{settings.backupFolderName}</strong> klasörüne bir yedek yazılır. Klasördeki başka dosyalara dokunulmaz.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => grantAndBackup().then((ok) => toast({ text: ok ? "Klasöre yedek yazıldı." : "Klasör izni verilmedi." })).catch(errorToast)}>
                  Şimdi yedekle
                </Button>
                <Button size="sm" variant="ghost" onClick={() => forgetBackupFolder().then(() => toast({ text: "Otomatik yedek kapatıldı. Klasördeki dosyalar silinmedi." }))}>
                  Kapat
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[13px] text-ink-3">Bir klasör seçin (örneğin OneDrive içindeki bir klasör); her gün oraya bir yedek dosyası yazılır.</p>
              <Button size="sm" className="self-start" onClick={() => chooseBackupFolder().then((n) => toast({ text: `${n} klasörüne ilk yedek yazıldı.` })).catch((e) => (e?.name === "AbortError" ? null : errorToast(e)))}>
                <FolderOpen className="size-4" /> Klasör seç
              </Button>
            </>
          )}
        </Card>}

        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <History className="size-5 text-ink-3" aria-hidden />
            <h2 className="flex-1 text-[16px] font-bold">Anlık görüntüler</h2>
            <Button size="sm" variant="ghost" onClick={() => takeSnapshot("manual").then(() => toast({ text: "Anlık görüntü alındı." })).catch(errorToast)}>
              Şimdi al
            </Button>
          </div>
          <p className="text-[12.5px] text-ink-3">Her gün ilk açılışta ve her geri yüklemeden önce kendiliğinden alınır. Son 14 günlük ve son 5 işlem öncesi görüntü saklanır.</p>
          {snaps && snaps.length === 0 && <p className="text-[13px] text-ink-3">Henüz anlık görüntü yok.</p>}
          <ul className="flex flex-col divide-y divide-line">
            {snaps?.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2.5 text-[13.5px]">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{fmtDateTime(s.createdAt)}</div>
                  <div className="text-[12px] text-ink-3">
                    {SNAPSHOT_REASON_LABELS[s.reason]} · {fmtInt(s.counts.entries ?? 0)} günlük kaydı · {mb(s.bytes)}
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={() => setConfirmSnap(s.id)}>
                  <RotateCcw className="size-4" /> Geri dön
                </Button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Trash2 className="size-5 text-ink-3" aria-hidden />
            <h2 className="text-[16px] font-bold">Silinenler</h2>
          </div>
          <p className="text-[12.5px] text-ink-3">Silinen kayıtlar {TRASH_DAYS} gün burada kalır, sonra kalıcı olarak temizlenir.</p>
          {trash && trash.length === 0 && <p className="text-[13px] text-ink-3">Silinen kayıt yok.</p>}
          <ul className="flex flex-col divide-y divide-line">
            {trash?.slice(0, 50).map((t: TrashItem) => (
              <li key={`${t.table}:${t.id}`} className="flex items-center gap-3 py-2.5 text-[13.5px]">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{t.title}</div>
                  <div className="text-[12px] text-ink-3">
                    {t.detail} · silindi {fmtDateTime(t.deletedAt)}
                  </div>
                </div>
                <Button size="sm" variant="soft" onClick={() => restoreDeleted(t.table, t.id).then(() => toast({ text: `${t.title} geri alındı.` }))}>
                  Geri al
                </Button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="text-[16px] font-bold">Dışa aktar</h2>
          <p className="text-[12.5px] text-ink-3">Excel'de açılabilen CSV dosyaları (UTF-8, Türkçe karakterler korunur).</p>
          <div className="flex flex-wrap gap-2">
            {(["entries", "daily", "activities", "body"] as const).map((k) => (
              <Button key={k} size="sm" variant="outline" onClick={() => exportCsv(k).then(([name, text]) => exportText(name, text, "text/csv;charset=utf-8")).catch(errorToast)}>
                <FileSpreadsheet className="size-4" /> {k === "entries" ? "Tüm kayıtlar" : k === "daily" ? "Günlük toplamlar" : k === "activities" ? "Aktiviteler" : "Vücut ölçüleri"}
              </Button>
            ))}
          </div>
        </Card>
      </div>

      <Sheet open={!!sharedAt} onClose={() => setSharedAt(null)} title="Yedeği kaydettiniz mi?">
        <p className="mb-4 text-sm">Yedek tarihini güncellemeden önce dosyanın seçtiğiniz konumda olduğundan emin olun.</p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setSharedAt(null)}>Hayır</Button>
          <Button variant="primary" onClick={() => sharedAt && markBackedUp(sharedAt).then(() => setSharedAt(null)).catch(errorToast)}>Evet, kaydettim</Button>
        </div>
      </Sheet>
      <Sheet
        open={!!pending}
        onClose={() => setPending(null)}
        title="Yedeği geri yükle"
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setPending(null)}>
              Vazgeç
            </Button>
            <Button variant={mode === "replace" ? "danger" : "primary"} className="flex-1" disabled={busy} onClick={restore}>
              {mode === "replace" ? "Mevcut verinin yerine koy" : "Birleştir"}
            </Button>
          </div>
        }
      >
        {pending && (
          <div className="flex flex-col gap-3 text-[13.5px]">
            <Notice tone="ok" title="Dosya doğrulandı">
              {pending.name} · {fmtDateTime(pending.preview.createdAt)} tarihinde alınmış. Özet (SHA-256) tutuyor.
            </Notice>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
              <dt className="text-ink-3">Gün sayısı</dt>
              <dd className="num text-right">{fmtInt(pending.preview.days)}</dd>
              {pending.preview.firstDay && (
                <>
                  <dt className="text-ink-3">Tarih aralığı</dt>
                  <dd className="num text-right">
                    {pending.preview.firstDay} – {pending.preview.lastDay}
                  </dd>
                </>
              )}
              {Object.entries(pending.preview.counts)
                .filter(([, n]) => n > 0)
                .map(([k, n]) => (
                  <div key={k} className="contents">
                    <dt className="text-ink-3">{TABLE_LABELS[k] ?? k}</dt>
                    <dd className="num text-right">{fmtInt(n)}</dd>
                  </div>
                ))}
            </dl>
            <Segmented label="Geri yükleme türü" value={mode} onChange={setMode} options={[{ value: "merge", label: "Birleştir" }, { value: "replace", label: "Yerine koy" }]} />
            <p className="text-ink-2">{mode === "merge" ? "Yedekteki kayıtlar mevcut kayıtlarla birleştirilir. Aynı kayıt iki yerde varsa daha yeni olanı kalır; hiçbir şey yinelenmez." : "Bu cihazdaki tüm kayıtlar silinir ve yedektekiyle değiştirilir."}</p>
            <p className="text-[12.5px] text-ink-3">Her iki durumda da önce mevcut verinizin anlık görüntüsü alınır; gerekirse o ana geri dönebilirsiniz.</p>
          </div>
        )}
      </Sheet>

      <Sheet
        open={!!confirmSnap}
        onClose={() => setConfirmSnap(null)}
        title="Anlık görüntüye geri dön"
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmSnap(null)}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              className="flex-1"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await restoreSnapshot(confirmSnap!);
                  toast({ text: "Anlık görüntüye geri dönüldü. Önceki hâl de ayrıca saklandı." });
                  setConfirmSnap(null);
                } catch (e) {
                  errorToast(e);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Geri dön
            </Button>
          </div>
        }
      >
        <p className="text-[13.5px] text-ink-2">Tüm kayıtlarınız bu anlık görüntüdeki hâline döner. Şu anki hâliniz önce yeni bir anlık görüntü olarak saklanır.</p>
      </Sheet>
    </div>
  );
}
