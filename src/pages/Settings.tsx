import { useEffect, useState } from "react";
import { Check, ExternalLink } from "lucide-react";
import { loadManifest } from "@/data/refstore.ts";
import type { Manifest } from "@/data/pack.ts";
import { fmtInt } from "@/core/text.ts";
import { fmtDayYear } from "@/core/date.ts";
import { DailyTargets } from "@/ui/DailyTargets.tsx";
import { PALETTES, setSetting, useSettings, type Settings } from "@/app/store.ts";
import { Card, NumberField, PageHeader, Segmented, Switch, Notice, cx } from "@/ui/kit.tsx";

function Section({ title, children, desc }: { title: string; children: React.ReactNode; desc?: string }) {
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <div>
        <h2 className="text-[16px] font-bold">{title}</h2>
        {desc && <p className="text-[12.5px] leading-5 text-ink-3">{desc}</p>}
      </div>
      {children}
    </Card>
  );
}

export function SettingsPage() {
  const s = useSettings();
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [mErr, setMErr] = useState<string | null>(null);
  useEffect(() => {
    loadManifest().then(setManifest).catch((e) => setMErr(String(e?.message ?? e)));
  }, []);
  const num = <K extends keyof Settings>(k: K) => (v: number | null) => setSetting(k, v as Settings[K]);
  const year = new Date().getFullYear();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Ayarlar" big />
      <div className="flex flex-col gap-4">
        <Section title="Görünüm">
          <Segmented label="Tema" value={s.theme} onChange={(v) => setSetting("theme", v)} options={[{ value: "system", label: "Sistem" }, { value: "light", label: "Açık" }, { value: "dark", label: "Koyu" }]} />
          <div>
            <div id="palette-label" className="mb-2 text-[14.5px] font-medium text-ink">Renk</div>
            <div role="radiogroup" aria-labelledby="palette-label" className="grid grid-cols-5 gap-2">
              {PALETTES.map((p) => {
                const on = s.palette === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setSetting("palette", p.id)}
                    className={cx("flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-[12.5px] font-semibold transition-colors", on ? "bg-accent-soft text-ink" : "bg-surface-2 text-ink-3 hover:text-ink-2")}
                  >
                    <span className="grid size-8 place-items-center rounded-full text-white" style={{ background: p.swatch, boxShadow: on ? "0 0 0 2px var(--surface), 0 0 0 4px " + p.swatch : undefined }}>
                      {on && <Check size={16} strokeWidth={3} aria-hidden />}
                    </span>
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Section>

        <Section title="Profil ve hedef" desc="Bilgiler bu cihazda kalır. Bir değeri değiştirince günlük hedef hemen yeniden hesaplanır.">
          <div className="grid grid-cols-2 gap-3">
            <NumberField clearOnInvalid label="Doğum yılı" value={s.birthYear} onChange={num("birthYear")} min={1900} max={year} />
            <NumberField clearOnInvalid label="Doğum ayı (isteğe bağlı)" value={s.birthMonth} onChange={num("birthMonth")} min={1} max={12} />
            <NumberField clearOnInvalid label="Boy" unit="cm" value={s.heightCm} onChange={num("heightCm")} min={50} max={250} />
          </div>
          <Segmented label="Cinsiyet" size="sm" value={s.sex ?? "none"} onChange={(v) => setSetting("sex", v === "none" ? null : (v as "female" | "male"))} options={[{ value: "none", label: "Belirtilmedi" }, { value: "female", label: "Kadın" }, { value: "male", label: "Erkek" }]} />
          <DailyTargets settings={s} />
        </Section>

        <Section title="Kendi referans değerleriniz" desc="Enerji ve makrolar için bu değerleri kullanmak isterseniz hareket düzeyinde “Elle belirle” seçin. İçme suyu referansınız her iki durumda da korunur.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <NumberField label="Enerji" unit="kcal" value={s.refKcal} onChange={num("refKcal")} min={1} max={10000} />
            <NumberField label="Protein" unit="g" value={s.refProtein} onChange={num("refProtein")} min={1} max={1000} />
            <NumberField label="Karbonhidrat" unit="g" value={s.refCarbs} onChange={num("refCarbs")} min={1} max={2000} />
            <NumberField label="Yağ" unit="g" value={s.refFat} onChange={num("refFat")} min={1} max={1000} />
            <NumberField label="Lif" unit="g" value={s.refFiber} onChange={num("refFiber")} min={1} max={200} />
            <NumberField label="Su" unit="ml" value={s.refWaterMl} onChange={num("refWaterMl")} min={1} max={10000} />
          </div>
        </Section>

        <Section title="Su ve aktivite">
          <Switch label="VKİ kartını göster" checked={s.showBmi} onChange={(v) => setSetting("showBmi", v)} hint="Kapatırsanız Vücut sayfasında VKİ hiç gösterilmez." />
          <NumberField label="Bir bardak" unit="ml" value={s.glassMl} onChange={(v) => v && setSetting("glassMl", v)} min={50} max={1000} />
          <Switch label="MET ile kalori tahmini göster" checked={s.metEstimate} onChange={(v) => setSetting("metEstimate", v)} hint="Aktivite kayıtlarında kiloya ve süreye göre yaklaşık harcama gösterir. Kabaca bir tahmindir (kişiden kişiye ±%30'a kadar fark eder) ve yediklerinizden hiçbir zaman düşülmez." />
        </Section>

        <Section title="Veri kaynakları ve lisanslar" desc="Besin değerleri aşağıdaki açık veri kaynaklarından uygulamayla birlikte gelir ve internet olmadan çalışır.">
          {mErr && <Notice tone="error">{mErr}</Notice>}
          <ul className="flex flex-col gap-3">
            {manifest?.packages.map((p) => (
              <li key={p.dataset} className="rounded-[var(--radius-inner)] bg-surface-2 p-3.5 text-[13px] leading-5">
                <div className="font-semibold text-ink">{p.title}</div>
                <div className="text-ink-2">
                  Sürüm {p.sourceVersion} · {fmtInt(p.count)} kayıt{p.rejected ? ` · ${fmtInt(p.rejected)} kayıt doğrulamadan geçmediği için alınmadı` : ""}
                  {p.translated != null && ` · ${fmtInt(p.translated)} Türkçe ad`}
                </div>
                {p.note && <div className="text-ink-3">{p.note}</div>}
                <div className="mt-1 text-ink-3">Lisans: {p.license}</div>
                <div className="text-ink-3">Atıf: {p.attribution}</div>
                <div className="text-ink-3">Paket hazırlanma: {fmtDayYear(p.retrievedAt.slice(0, 10))}</div>
                <a href={p.licenseUrl} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-1 font-semibold text-accent-ink underline-offset-2 hover:underline">
                  Kullanım koşulları <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
          <p className="text-[12px] leading-5 text-ink-3">
            USDA adları uygulama içinde Türkçeye çevrilmiştir; çevrilemeyen adlar İngilizce gösterilir. Open Food Facts verileri Open Database License (ODbL) ile, içerikleri Database Contents License ile lisanslıdır; fotoğraflar CC BY-SA'dır. TürKomp verileri uygulamaya eklenmedi: değerleri kullanıcı kendisi girebilir. Türk mutfağı yemekleri standart ev tariflerinden, USDA çiğ malzeme değerleriyle hesaplanır; her yemeğin tarifi besin sayfasında görünür. Fotoğraflar uygulamaya dahil değildir, internet varken gösterilir: paketli ürünlerde ürünün Open Food Facts ön yüz fotoğrafı (CC BY-SA), Türk mutfağı yemeklerinde tek tek seçilmiş Wikimedia Commons fotoğrafları, diğer besinlerde Vikipedi görseli (fotoğrafa göre CC lisansları). Yemek ve besin fotoğrafları temsilidir. Kaymak USDA'da olmadığı için krema ve tereyağı karışımıyla yaklaşık hesaplanır.
          </p>
        </Section>

        <Section title="Uygulama hakkında">
          <p className="text-[13px] leading-5 text-ink-2">Platewise 0.2 · Hesap yok, reklam yok, izleme yok. Tüm kayıtlar yalnızca bu cihazda tutulur. Verileri temizlemeden önce yedek alın.</p>
        </Section>
      </div>
    </div>
  );
}
