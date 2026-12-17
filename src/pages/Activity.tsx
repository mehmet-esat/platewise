import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Trash2, Dumbbell, Footprints, Sparkles, Save, Copy } from "lucide-react";
import { db, type Activity, type ActivityKind, type StrengthExercise, type WorkoutTemplate } from "@/data/db.ts";
import { softDelete, stamp, updateVersioned } from "@/data/repo.ts";
import { EXERCISES, LIFTS, metKcal, volumeKg } from "@/core/exercises.ts";
import { addDays, fmtDayLong, fmtDayShort } from "@/core/date.ts";
import { fmtG, fmtInt, fmtKcal } from "@/core/text.ts";
import { back, go, href, useRoute } from "@/app/router.ts";
import { errorToast, today, toast, useSettings } from "@/app/store.ts";
import { Button, Card, Empty, IconButton, Notice, NumberField, PageHeader, Segmented, TextField, cx } from "@/ui/kit.tsx";

const KIND_LABEL: Record<ActivityKind, string> = { cardio: "Kardiyo", strength: "Ağırlık antrenmanı", other: "Diğer" };
const KIND_ICON: Record<ActivityKind, typeof Dumbbell> = { cardio: Footprints, strength: Dumbbell, other: Sparkles };

export function ActivityPage() {
  const since = addDays(today(), -60);
  const acts = useLiveQuery(async () => (await db().activities.where("date").aboveOrEqual(since).toArray()).filter((a) => !a.deletedAt).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), [since]);
  const templates = useLiveQuery(async () => (await db().templates.toArray()).filter((t) => !t.deletedAt), []);
  const week = useMemo(() => {
    const from = addDays(today(), -6);
    const list = (acts ?? []).filter((a) => a.date >= from);
    return { min: list.reduce((s, a) => s + (a.durationMin ?? 0), 0), n: list.length, vol: list.reduce((s, a) => s + volumeKg((a.exercises ?? []).flatMap((e) => e.sets)), 0) };
  }, [acts]);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Aktivite"
        big
        actions={
          <Button variant="primary" size="sm" onClick={() => go(`/aktivite/yeni?gun=${today()}`)}>
            <Plus className="size-4" /> Ekle
          </Button>
        }
      />
      <div className="grid grid-cols-3 gap-3">
        {[
          { v: fmtInt(week.min), u: "dk", l: "Son 7 gün" },
          { v: fmtInt(week.n), u: "kayıt", l: "Son 7 gün" },
          { v: fmtInt(Math.round(week.vol)), u: "kg", l: "Antrenman hacmi" },
        ].map((x, i) => (
          <Card key={i} className="p-4">
            <div className="flex items-baseline gap-1">
              <span className="num text-[26px] font-light leading-none">{x.v}</span>
              <span className="text-[12px] font-semibold text-ink-3">{x.u}</span>
            </div>
            <div className="mt-1 text-[12px] text-ink-3">{x.l}</div>
          </Card>
        ))}
      </div>
      <p className="mt-2 px-1 text-[12px] text-ink-3">Aktiviteler beslenme kayıtlarından ayrı tutulur; harcanan kalori yediklerinizden düşülmez.</p>
      {templates && templates.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 px-1 text-[15px] font-bold">Antrenman şablonları</h2>
          <div className="scroll-x -mx-4 flex gap-2 overflow-x-auto px-4">
            {templates.map((t) => (
              <a key={t.id} href={href(`/aktivite/yeni?gun=${today()}&sablon=${t.id}`)} className="card shrink-0 px-4 py-3">
                <div className="text-[14px] font-semibold">{t.name}</div>
                <div className="text-[12px] text-ink-3">{t.exercises.length} hareket</div>
              </a>
            ))}
          </div>
        </section>
      )}
      <section className="mt-5">
        <h2 className="mb-2 px-1 text-[15px] font-bold">Son 60 gün</h2>
        {acts && acts.length === 0 && (
          <Card>
            <Empty icon={<Dumbbell className="size-6" />} title="Henüz aktivite yok" action={<Button onClick={() => go(`/aktivite/yeni?gun=${today()}`)}>İlk aktiviteyi ekle</Button>}>
              Yürüyüş, koşu, ağırlık antrenmanı ya da başka bir egzersiz ekleyebilirsiniz.
            </Empty>
          </Card>
        )}
        <ul className="flex flex-col gap-2">
          {acts?.map((a) => {
            const Icon = KIND_ICON[a.kind];
            const sets = (a.exercises ?? []).flatMap((e) => e.sets);
            return (
              <li key={a.id}>
                <a href={href(`/aktivite/${a.id}`)} className="card flex items-center gap-3 px-4 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14.5px] font-semibold">{a.name}</div>
                    <div className="num truncate text-[12.5px] text-ink-3">
                      {fmtDayShort(a.date)}
                      {a.durationMin ? ` · ${fmtInt(a.durationMin)} dk` : ""}
                      {a.distanceKm ? ` · ${fmtG(a.distanceKm)} km` : ""}
                      {sets.length ? ` · ${sets.length} set · ${fmtInt(Math.round(volumeKg(sets)))} kg hacim` : ""}
                    </div>
                  </div>
                </a>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

interface Draft {
  date: string;
  kind: ActivityKind;
  exerciseId: string;
  name: string;
  durationMin: number | null;
  distanceKm: number | null;
  avgHr: number | null;
  deviceKcal: number | null;
  exercises: StrengthExercise[];
  note: string;
}

export function ActivityEditPage({ id }: { id: string }) {
  const route = useRoute();
  const isNew = id === "yeni";
  const settings = useSettings();
  const existing = useLiveQuery(() => (isNew ? undefined : db().activities.get(id)), [id]);
  const tpl = useLiveQuery(() => (route.query.get("sablon") ? db().templates.get(route.query.get("sablon")!) : undefined), [route.query]);
  const weight = useLiveQuery(async () => (await db().body.orderBy("date").reverse().filter((b) => !b.deletedAt && b.weightKg != null).first())?.weightKg ?? null, []);
  const [d, setD] = useState<Draft | null>(null);
  const [tplName, setTplName] = useState("");

  useEffect(() => {
    if (d) return;
    if (!isNew && existing) {
      setD({ date: existing.date, kind: existing.kind, exerciseId: existing.exerciseId, name: existing.name, durationMin: existing.durationMin, distanceKm: existing.distanceKm ?? null, avgHr: existing.avgHr ?? null, deviceKcal: existing.deviceKcal ?? null, exercises: existing.exercises ?? [], note: existing.note ?? "" });
    } else if (isNew && (!route.query.get("sablon") || tpl)) {
      const base: Draft = { date: route.query.get("gun") ?? today(), kind: "cardio", exerciseId: "walk", name: "Yürüyüş (normal tempo)", durationMin: null, distanceKm: null, avgHr: null, deviceKcal: null, exercises: [], note: "" };
      if (tpl) {
        base.kind = "strength";
        base.exerciseId = "strength-session";
        base.name = tpl.name;
        base.exercises = tpl.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, sets: Array.from({ length: e.sets }, () => ({ reps: e.reps, weightKg: e.weightKg })) }));
      }
      setD(base);
    }
  }, [isNew, existing, tpl, route.query, d]);

  if (!d) return null;
  const def = EXERCISES.find((e) => e.id === d.exerciseId);
  const est = settings.metEstimate ? metKcal(def?.met, weight, d.durationMin) : null;
  const options = EXERCISES.filter((e) => e.kind === d.kind);
  const allSets = d.exercises.flatMap((e) => e.sets);
  const valid = d.name.trim() && (d.kind === "strength" ? d.exercises.length > 0 || (d.durationMin ?? 0) > 0 : (d.durationMin ?? 0) > 0);

  const save = async () => {
    try {
      const data = { date: d.date, kind: d.kind, exerciseId: d.exerciseId, name: d.name.trim(), durationMin: d.durationMin, distanceKm: d.distanceKm, avgHr: d.avgHr, deviceKcal: d.deviceKcal, metKcal: est, exercises: d.kind === "strength" ? d.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.reps > 0) })).filter((e) => e.sets.length) : undefined, note: d.note.trim() || undefined };
      if (existing) await updateVersioned<Activity>("activities", existing.id, existing.rev, data);
      else await db().activities.add(stamp(data) as Activity);
      toast({ text: "Aktivite kaydedildi." });
      back("/aktivite");
    } catch (e) {
      errorToast(e);
    }
  };

  const setEx = (i: number, e: StrengthExercise | null) => setD({ ...d, exercises: e ? d.exercises.map((x, j) => (j === i ? e : x)) : d.exercises.filter((_, j) => j !== i) });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={existing ? "Aktiviteyi düzenle" : "Aktivite ekle"} sub={fmtDayLong(d.date)} backTo="/aktivite" />
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <Segmented label="Tür" value={d.kind} onChange={(k) => { const first = EXERCISES.find((e) => e.kind === k)!; setD({ ...d, kind: k, exerciseId: first.id, name: first.name }); }} options={(Object.keys(KIND_LABEL) as ActivityKind[]).map((k) => ({ value: k, label: k === "strength" ? "Ağırlık" : KIND_LABEL[k] }))} />
          <div>
            <label htmlFor="act-type" className="mb-1.5 block text-[13px] font-semibold text-ink-2">
              Aktivite
            </label>
            <select id="act-type" className="h-12 w-full rounded-[var(--radius-inner)] border border-line bg-surface px-3 text-base" value={d.exerciseId} onChange={(e) => { const x = EXERCISES.find((o) => o.id === e.target.value); setD({ ...d, exerciseId: e.target.value, name: x?.name ?? d.name }); }}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
              <option value="custom">Listede yok (adını yazacağım)</option>
            </select>
          </div>
          {d.exerciseId === "custom" && <TextField label="Aktivite adı" value={d.name} onChange={(v) => setD({ ...d, name: v })} maxLength={60} />}
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Süre" unit="dk" value={d.durationMin} onChange={(v) => setD({ ...d, durationMin: v })} min={1} max={1440} />
            {def?.distance && <NumberField label="Mesafe" unit="km" value={d.distanceKm} onChange={(v) => setD({ ...d, distanceKm: v })} max={500} />}
            {d.kind !== "strength" && <NumberField label="Ortalama nabız" unit="atım/dk" value={d.avgHr} onChange={(v) => setD({ ...d, avgHr: v })} min={30} max={230} />}
            <NumberField label="Cihazın gösterdiği" unit="kcal" value={d.deviceKcal} onChange={(v) => setD({ ...d, deviceKcal: v })} max={5000} hint="İsteğe bağlı" />
          </div>
          <TextField label="Tarih" value={d.date} onChange={(v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && setD({ ...d, date: v })} hint="YYYY-AA-GG" />
          {settings.metEstimate && (
            <Notice>
              {est != null ? (
                <>
                  MET tahmini: yaklaşık <strong className="num">{fmtKcal(est)} kcal</strong> ({def?.met} MET × {fmtG(weight)} kg × {fmtInt(d.durationMin ?? 0)} dk). Kabaca bir tahmindir ve yediklerinizden düşülmez.
                </>
              ) : (
                "MET tahmini için süre ve Vücut sayfasında bir kilo kaydı gerekiyor."
              )}
            </Notice>
          )}
        </Card>

        {d.kind === "strength" && (
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center">
              <h2 className="flex-1 text-[16px] font-bold">Hareketler</h2>
              <span className="num text-[13px] text-ink-3">
                {allSets.length} set · {fmtInt(Math.round(volumeKg(allSets)))} kg hacim
              </span>
            </div>
            {d.exercises.map((ex, i) => (
              <div key={i} className="rounded-[var(--radius-inner)] bg-surface-2 p-3">
                <div className="mb-2 flex items-center gap-2">
                  <select aria-label={`${i + 1}. hareket`} className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-2 text-[14px] font-semibold" value={ex.exerciseId} onChange={(e) => setEx(i, { ...ex, exerciseId: e.target.value, name: LIFTS.find((l) => l.id === e.target.value)?.name ?? ex.name })}>
                    {LIFTS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <IconButton label={`${ex.name} hareketini kaldır`} onClick={() => setEx(i, null)}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
                <div className="grid grid-cols-[28px_1fr_1fr_36px] items-center gap-2 text-[12px] font-semibold text-ink-3">
                  <span>Set</span>
                  <span>Tekrar</span>
                  <span>Ağırlık (kg)</span>
                  <span />
                </div>
                {ex.sets.map((s, j) => (
                  <div key={j} className="mt-1.5 grid grid-cols-[28px_1fr_1fr_36px] items-center gap-2">
                    <span className="num text-center text-[13px] font-semibold text-ink-2">{j + 1}</span>
                    <input aria-label={`${ex.name} ${j + 1}. set tekrar`} inputMode="numeric" className="num h-10 rounded-xl border border-line bg-surface px-3" value={s.reps || ""} onChange={(e) => setEx(i, { ...ex, sets: ex.sets.map((x, k) => (k === j ? { ...x, reps: Math.min(500, Number(e.target.value.replace(/\D/g, "")) || 0) } : x)) })} />
                    <input aria-label={`${ex.name} ${j + 1}. set ağırlık`} inputMode="decimal" className="num h-10 rounded-xl border border-line bg-surface px-3" value={s.weightKg == null ? "" : String(s.weightKg).replace(".", ",")} onChange={(e) => { const v = e.target.value.replace(",", "."); const n = v === "" ? null : Number(v); if (v === "" || (Number.isFinite(n) && n! >= 0 && n! <= 1000)) setEx(i, { ...ex, sets: ex.sets.map((x, k) => (k === j ? { ...x, weightKg: n } : x)) }); }} />
                    <IconButton label={`${j + 1}. seti kaldır`} className="size-9" onClick={() => setEx(i, { ...ex, sets: ex.sets.filter((_, k) => k !== j) })}>
                      <Trash2 className="size-3.5" />
                    </IconButton>
                  </div>
                ))}
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setEx(i, { ...ex, sets: [...ex.sets, ex.sets.at(-1) ? { ...ex.sets.at(-1)! } : { reps: 10, weightKg: null }] })}>
                    <Plus className="size-4" /> Set
                  </Button>
                  {ex.sets.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={() => setEx(i, { ...ex, sets: [...ex.sets, { ...ex.sets.at(-1)! }] })}>
                      <Copy className="size-4" /> Son seti tekrarla
                    </Button>
                  )}
                </div>
              </div>
            ))}
            <Button variant="soft" className="self-start" onClick={() => setD({ ...d, exercises: [...d.exercises, { exerciseId: LIFTS[0].id, name: LIFTS[0].name, sets: [{ reps: 10, weightKg: null }] }] })}>
              <Plus className="size-4" /> Hareket ekle
            </Button>
            {d.exercises.length > 0 && (
              <div className="flex items-end gap-2 border-t border-line pt-3">
                <div className="flex-1">
                  <TextField label="Şablon olarak kaydet" value={tplName} onChange={setTplName} placeholder="Örn. Bacak günü" maxLength={40} />
                </div>
                <Button
                  variant="outline"
                  disabled={!tplName.trim()}
                  onClick={async () => {
                    const t = stamp({ name: tplName.trim(), exercises: d.exercises.map((e) => ({ exerciseId: e.exerciseId, name: e.name, sets: e.sets.length, reps: e.sets[0]?.reps ?? 10, weightKg: e.sets[0]?.weightKg ?? null })) }) as WorkoutTemplate;
                    await db().templates.add(t);
                    setTplName("");
                    toast({ text: "Şablon kaydedildi." });
                  }}
                >
                  <Save className="size-4" /> Kaydet
                </Button>
              </div>
            )}
          </Card>
        )}

        <Card className="p-4 sm:p-5">
          <TextField label="Not (isteğe bağlı)" value={d.note} onChange={(v) => setD({ ...d, note: v })} maxLength={300} />
        </Card>

        <div className="flex gap-2">
          {existing && (
            <Button
              variant="danger"
              onClick={async () => {
                const undo = await softDelete("activities", existing.id);
                toast({ text: "Aktivite silindi.", undo });
                back("/aktivite");
              }}
            >
              <Trash2 className="size-4" /> Sil
            </Button>
          )}
          <Button variant="primary" size="lg" className={cx("flex-1")} disabled={!valid} onClick={save}>
            Kaydet
          </Button>
        </div>
      </div>
    </div>
  );
}
