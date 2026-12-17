import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Camera, Plus, Trash2 } from "lucide-react";
import { db } from "@/data/db.ts";
import { getFood, saveUserFood, softDelete } from "@/data/repo.ts";
import { refreshUserDocs } from "@/data/search.ts";
import { kcalFromKj, servingTo100 } from "@/core/nutrition/calc.ts";
import { validatePer100, ISSUE_TEXT } from "@/core/nutrition/validate.ts";
import { emptyNutrients, type Basis, type Food, type FoodState, type Nutrients } from "@/core/nutrition/types.ts";
import { fmtG, fmtKcal } from "@/core/text.ts";
import { hasValidCheckDigit } from "@/core/barcode.ts";
import { back, go, useRoute } from "@/app/router.ts";
import { errorToast, toast } from "@/app/store.ts";
import { Button, Card, Notice, NumberField, PageHeader, Segmented, Spinner, TextField, IconButton } from "@/ui/kit.tsx";

type Per = "100" | "serving";
type Energy = "kcal" | "kj";

interface Form {
  name: string;
  brand: string;
  barcode: string;
  state: FoodState;
  basis: Basis;
  per: Per;
  servingAmount: number | null;
  energyUnit: Energy;
  energy: number | null;
  values: Omit<Nutrients, "kcal">;
  packageSize: number | null;
  servings: { label: string; amount: number | null }[];
  photo: Blob | null;
}

const empty = (): Form => ({ name: "", brand: "", barcode: "", state: "packaged", basis: "g", per: "100", servingAmount: null, energyUnit: "kcal", energy: null, values: { protein: null, carbs: null, fat: null, fiber: null, sugar: null, satFat: null, salt: null }, packageSize: null, servings: [], photo: null });

function fromFood(f: Food): Form {
  const { kcal, ...values } = f.per100;
  return {
    name: f.nameTr,
    brand: f.brand ?? "",
    barcode: f.barcode ?? "",
    state: f.state,
    basis: f.basis,
    per: "100",
    servingAmount: null,
    energyUnit: "kcal",
    energy: kcal == null ? null : Math.round(kcal * 10) / 10,
    values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v == null ? null : Math.round(v * 1000) / 1000])) as Form["values"],
    packageSize: f.packageSize?.amount ?? null,
    servings: f.servings.map((s) => ({ label: s.label, amount: s.amount })),
    photo: null,
  };
}

const FIELDS: { key: keyof Form["values"]; label: string; indent?: boolean }[] = [
  { key: "fat", label: "Yağ" },
  { key: "satFat", label: "Doymuş yağ", indent: true },
  { key: "carbs", label: "Karbonhidrat" },
  { key: "sugar", label: "Şekerler", indent: true },
  { key: "fiber", label: "Lif" },
  { key: "protein", label: "Protein" },
  { key: "salt", label: "Tuz" },
];

export function LabelPage({ id: rawId }: { id?: string }) {
  const id = rawId && rawId !== "yeni" ? decodeURIComponent(rawId) : null;
  const route = useRoute();
  const q = route.query;
  const existing = useLiveQuery(() => (id ? db().userFoods.get(id) : undefined), [id]);
  const [form, setForm] = useState<Form | null>(null);
  const [sourceFood, setSourceFood] = useState<Food | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (form) return;
    if (id) {
      if (existing) setForm({ ...fromFood(existing.food), photo: existing.labelPhoto ?? null });
      return;
    }
    const src = q.get("kaynak");
    if (src) {
      getFood(src).then((f) => {
        setSourceFood(f);
        setForm(f ? fromFood(f) : empty());
      });
      return;
    }
    setForm({ ...empty(), barcode: q.get("barkod") ?? "", name: q.get("ad") ?? "" });
  }, [id, existing, q, form]);

  const per100 = useMemo<Nutrients | null>(() => {
    if (!form) return null;
    const kcal = form.energy == null ? null : form.energyUnit === "kj" ? kcalFromKj(form.energy) : form.energy;
    const raw = { ...form.values, kcal } as Nutrients;
    if (form.per === "serving") return form.servingAmount ? servingTo100(raw, form.servingAmount) : null;
    return raw;
  }, [form]);
  const check = useMemo(() => (per100 ? validatePer100(per100) : null), [per100]);

  if (!form) return <Spinner />;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const setV = (k: keyof Form["values"], v: number | null) => setForm({ ...form, values: { ...form.values, [k]: v } });
  const barcodeBad = form.barcode.trim() !== "" && (!/^\d{8}$|^\d{12,14}$/.test(form.barcode.trim()) || !hasValidCheckDigit(form.barcode.trim()));
  const canSave = form.name.trim().length > 0 && per100 != null && per100.kcal != null && check?.ok && !barcodeBad;

  const save = async () => {
    if (!canSave || !per100) return;
    setSaving(true);
    try {
      const servings = form.servings.filter((s) => s.label.trim() && s.amount && s.amount > 0).map((s) => ({ label: s.label.trim(), amount: s.amount! }));
      if (form.per === "serving" && form.servingAmount && !servings.some((s) => s.amount === form.servingAmount)) servings.unshift({ label: `1 porsiyon (${fmtG(form.servingAmount)} ${form.basis})`, amount: form.servingAmount });
      const food: Omit<Food, "id"> = {
        nameTr: form.name.trim(),
        brand: form.brand.trim() || undefined,
        barcode: form.barcode.trim() || undefined,
        state: form.state,
        basis: form.basis,
        per100,
        carbsConvention: "available",
        servings,
        packageSize: form.packageSize ? { amount: form.packageSize, unit: form.basis } : undefined,
        source: {
          kind: "label_user",
          ref: form.barcode.trim() || "etiket",
          retrievedAt: new Date().toISOString(),
          license: "Kendi girdiğiniz etiket",
          note: sourceFood ? `${sourceFood.source.kind === "off" ? "Open Food Facts" : "USDA"} kaydından başlanarak düzeltildi` : undefined,
        },
        confidence: "verified_label",
        checks: { atwaterDeviationPct: check!.atwaterDeviationPct, issues: check!.flags },
        energyCalculated: false,
      };
      const saved = await saveUserFood(food, existing ?? undefined);
      if (form.photo !== (existing?.labelPhoto ?? null)) await db().userFoods.update(saved.id, { labelPhoto: form.photo });
      await refreshUserDocs();
      toast({ text: existing ? "Etiket güncellendi." : "Etiket kaydedildi. Bu barkod artık önce sizin etiketinizle açılır." });
      if (q.get("gun") || q.get("hedef")) go(`/besin/${encodeURIComponent(saved.id)}?${q}`, { replace: true });
      else back("/");
    } catch (e) {
      errorToast(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={existing ? "Etiketi düzenle" : "Etiketten gir"} sub="Paketin üzerindeki besin değerleri tablosunu yazın" backTo="/ekle" />
      {sourceFood && (
        <div className="mb-3">
          <Notice title="Kaynaktan dolduruldu">Değerleri elinizdeki paketle karşılaştırın ve farklıysa düzeltin. Kaydettiğinizde "Etiketten doğrulandı" olarak saklanır ve bu ürünü açtığınızda önce sizin etiketiniz kullanılır.</Notice>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <TextField label="Ürün adı" value={form.name} onChange={(v) => set("name", v)} required maxLength={120} placeholder="Örn. Süzme yoğurt" />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Marka" value={form.brand} onChange={(v) => set("brand", v)} maxLength={60} />
              <TextField label="Barkod" value={form.barcode} inputMode="numeric" onChange={(v) => set("barcode", v.replace(/\D/g, ""))} maxLength={14} hint={barcodeBad ? <span className="text-danger">Barkod geçersiz: 8 ya da 12–14 hane ve doğru kontrol hanesi olmalı.</span> : undefined} />
            </div>
            <Segmented label="Durum" size="sm" value={form.state} onChange={(v) => set("state", v)} options={[{ value: "packaged", label: "Paketli" }, { value: "raw", label: "Çiğ" }, { value: "cooked", label: "Pişmiş" }, { value: "dry", label: "Kuru" }, { value: "prepared", label: "Hazır" }]} />
          </Card>
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="text-[15px] font-bold">Besin değerleri tablosu</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Segmented label="Birim" size="sm" value={form.basis} onChange={(v) => set("basis", v)} options={[{ value: "g", label: "Katı (g)" }, { value: "ml", label: "Sıvı (ml)" }]} />
              <Segmented label="Tablonun bazı" size="sm" value={form.per} onChange={(v) => set("per", v)} options={[{ value: "100", label: `100 ${form.basis} başına` }, { value: "serving", label: "Porsiyon başına" }]} />
            </div>
            {form.per === "serving" && <NumberField label="Porsiyon miktarı" unit={form.basis} value={form.servingAmount} onChange={(v) => set("servingAmount", v)} min={0.1} max={5000} hint={`Değerler kaydedilirken 100 ${form.basis} başına çevrilir.`} />}
            <div className="grid grid-cols-[minmax(0,1fr)_104px] items-end gap-2">
              <NumberField label="Enerji" unit={form.energyUnit === "kj" ? "kJ" : "kcal"} value={form.energy} onChange={(v) => set("energy", v)} max={form.energyUnit === "kj" ? 4000 : 950} required />
              <Segmented label="Enerji birimi" size="sm" value={form.energyUnit} onChange={(v) => set("energyUnit", v)} options={[{ value: "kcal", label: "kcal" }, { value: "kj", label: "kJ" }]} />
            </div>
            <p className="-mt-1 text-[12px] text-ink-3">Etikette ikisi de yazıyorsa kcal değerini girin.</p>
            <div className="grid grid-cols-2 gap-3">
              {FIELDS.map((f) => (
                <div key={f.key} className={f.indent ? "pl-3" : undefined}>
                  <NumberField label={f.indent ? `— ${f.label}` : f.label} unit="g" value={form.values[f.key]} onChange={(v) => setV(f.key, v)} max={100} />
                </div>
              ))}
            </div>
            <p className="text-[12px] text-ink-3">Etikette olmayan değeri boş bırakın; boş değer 0 sayılmaz, "değer yok" olarak saklanır. Karbonhidrat Türkiye etiketlerinde lif hariçtir.</p>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="text-[15px] font-bold">100 {form.basis} başına sonuç</h2>
            {per100 ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13.5px]">
                <dt className="text-ink-3">Enerji</dt>
                <dd className="num text-right font-semibold">{fmtKcal(per100.kcal)} kcal</dd>
                {FIELDS.map((f) => (
                  <div key={f.key} className="contents">
                    <dt className="text-ink-3">{f.label}</dt>
                    <dd className="num text-right">{per100[f.key] == null ? "—" : `${fmtG(per100[f.key])} g`}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-[13px] text-ink-3">Porsiyon miktarını girin.</p>
            )}
            {check && !check.ok && (
              <Notice tone="error" title="Bu değerler kaydedilemez">
                {check.errors.join(" ")}
              </Notice>
            )}
            {check?.flags.map((f) => (
              <Notice key={f} tone="warn">
                {ISSUE_TEXT[f]} Etiketi bir kez daha kontrol edin; doğruysa yine de kaydedebilirsiniz.
              </Notice>
            ))}
          </Card>
          <Card className="flex flex-col gap-3 p-4 sm:p-5">
            <h2 className="text-[15px] font-bold">Paket ve porsiyonlar</h2>
            <NumberField label="Paket boyutu (isteğe bağlı)" unit={form.basis} value={form.packageSize} onChange={(v) => set("packageSize", v)} min={1} max={20000} hint="Girilirse '1 paket' ile ekleyebilirsiniz." />
            {form.servings.map((s, i) => (
              <div key={i} className="grid grid-cols-[1fr_110px_auto] items-end gap-2">
                <TextField label={`Porsiyon ${i + 1}`} value={s.label} onChange={(v) => set("servings", form.servings.map((x, j) => (j === i ? { ...x, label: v } : x)))} placeholder="1 dilim" maxLength={40} />
                <NumberField label="Miktar" unit={form.basis} value={s.amount} onChange={(v) => set("servings", form.servings.map((x, j) => (j === i ? { ...x, amount: v } : x)))} min={0.1} max={5000} />
                <IconButton label={`Porsiyon ${i + 1}'i kaldır`} onClick={() => set("servings", form.servings.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            ))}
            <Button size="sm" variant="outline" className="self-start" onClick={() => set("servings", [...form.servings, { label: "", amount: null }])}>
              <Plus className="size-4" /> Porsiyon ekle
            </Button>
          </Card>
          <Card className="flex flex-col gap-2 p-4 sm:p-5">
            <h2 className="text-[15px] font-bold">Etiket fotoğrafı (isteğe bağlı)</h2>
            <p className="text-[12.5px] text-ink-3">Yalnızca bu cihazda saklanır, hiçbir yere gönderilmez.</p>
            {form.photo && <img src={URL.createObjectURL(form.photo)} alt="Etiket fotoğrafı" className="max-h-56 rounded-xl object-contain" />}
            <div className="flex gap-2">
              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-accent-soft px-3.5 text-[13px] font-semibold text-accent-ink">
                <Camera className="size-4" aria-hidden /> {form.photo ? "Değiştir" : "Fotoğraf ekle"}
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => e.target.files?.[0] && set("photo", e.target.files[0])} />
              </label>
              {form.photo && (
                <Button size="sm" variant="ghost" onClick={() => set("photo", null)}>
                  Kaldır
                </Button>
              )}
            </div>
          </Card>
          <div className="flex gap-2">
            {existing && (
              <Button
                variant="danger"
                onClick={async () => {
                  const undo = await softDelete("userFoods", existing.id);
                  await refreshUserDocs();
                  toast({ text: "Besin silindi.", undo: async () => (await undo(), await refreshUserDocs()) });
                  go("/", { replace: true });
                }}
              >
                <Trash2 className="size-4" /> Sil
              </Button>
            )}
            <Button variant="primary" size="lg" className="flex-1" disabled={!canSave || saving} onClick={save}>
              {existing ? "Değişiklikleri kaydet" : "Etiketi kaydet"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export const _emptyNutrients = emptyNutrients;
