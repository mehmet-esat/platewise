import { ArrowUpRight, Scale } from "lucide-react";
import { ACTIVITY, type ActivityLevel } from "@/core/nutrition/reference.ts";
import { fmtDayYear } from "@/core/date.ts";
import { fmtG, fmtInt } from "@/core/text.ts";
import { setSetting, type Settings } from "@/app/store.ts";
import { useDailyReference } from "@/app/useDailyReference.ts";
import { href } from "@/app/router.ts";

const tables = "https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/";

export function DailyTargets({ settings }: { settings: Settings }) {
  const { estimate, weight } = useDailyReference(settings);
  const needs = [
    !settings.birthYear && "doğum yılı", !settings.birthMonth && "doğum ayı",
    !settings.heightCm && "boy", !settings.sex && "cinsiyet",
    !weight && "kilo ölçümü", !settings.activityLevel && "hareket düzeyi",
  ].filter(Boolean);

  return (
    <>
      <a href={href("/vucut?hedefler=1")} className="flex items-center gap-2 rounded-2xl bg-surface-2 p-3 text-sm font-semibold">
        <Scale className="size-4" aria-hidden />
        <span className="flex-1">{weight ? `${fmtG(weight.weightKg)} kg · ${fmtDayYear(weight.date)}` : "Kilo ölçümü ekle"}</span>
        <ArrowUpRight className="size-4" aria-hidden />
      </a>
      <label htmlFor="habitual" className="text-sm font-semibold">Günlük hareket düzeyi</label>
      <select id="habitual" className="h-12 w-full rounded-2xl border border-line bg-surface px-3"
        value={settings.activityLevel ?? ""}
        onChange={(e) => setSetting("activityLevel", (e.target.value || null) as ActivityLevel | null)}>
        <option value="">Elle belirle</option>
        {Object.entries(ACTIVITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <p className="text-[13px] leading-5 text-ink-2">Olağan haftanızı düşünün. Günün çoğunu oturarak geçiriyorsanız hareketsiz, günlük işlere ek olarak biraz yürüyorsanız az hareketli, düzenli egzersiz yapıyorsanız hareketli, yoğun antrenman veya ağır iş yapıyorsanız çok hareketli seçeneğini değerlendirin.</p>
      {estimate ? (
        <div className="rounded-[20px] bg-accent-soft p-4" aria-live="polite">
          <h3 className="text-sm font-semibold text-accent-ink">Tahmini günlük enerji ihtiyacı</h3>
          <div className="num py-2 text-3xl font-bold" data-testid="estimated-kcal">≈ {fmtInt(estimate.kcal)} <span className="text-sm">kcal/gün</span></div>
          <p className="text-[13px] leading-5">Yaş ay bazında hesaplanır. {estimate.growth > 0 && "Büyüme payı dahildir. "}Hareket zaten hesaba katılır. İhtiyacınız günden güne değişebilir. Bu değer bir üst sınır değildir.</p>
          <dl className="mt-3 divide-y divide-ink/10 text-sm">
            {([["Protein", estimate.protein], ["Karbonhidrat", estimate.carbs], ["Yağ", estimate.fat]] as const).map(([label, range]) => (
              <div key={label} className="flex justify-between py-2"><dt>{label}</dt><dd className="num font-semibold">{range.join("–")} g</dd></div>
            ))}
            <div className="flex justify-between py-2"><dt>Lif</dt><dd className="num font-semibold">{estimate.fiber} g</dd></div>
            <div className="flex justify-between py-2"><dt>Toplam su</dt><dd className="num font-semibold">{fmtG(estimate.totalWaterL)} L</dd></div>
          </dl>
          <p className="mt-2 text-[12.5px] leading-5 text-ink-2">Makro aralıkları enerjinin dağılımını gösterir. Tüm üst uçları birlikte hedeflemeyin. Toplam suya yiyecekler ve tüm içecekler dahildir. İçtiğiniz su ayrıca kaydedilir.</p>
        </div>
      ) : <p className="rounded-2xl bg-surface-2 p-3 text-sm" role="status">{needs.length ? "Tahmin için gerekenler · " + needs.join(", ") : "Profil bilgilerini kontrol edin. Hesap 5 yaş ve üzeri için kullanılabilir."}</p>}
      <details className="text-[13px] leading-5 text-ink-2">
        <summary className="cursor-pointer font-semibold text-accent-ink">Hesap yöntemi ve kaynaklar</summary>
        <p className="my-2">DRI 2023 denklemleri benzer profillerin ortalama ihtiyacını tahmin eder. Bugüne kadarki son kilo ölçümü kullanılır. Büyüme hızınız veya sağlık durumunuz ihtiyacı değiştirebilir. Gebelik ve emzirme için bu hesap uygun değildir.</p>
        <p>Karbonhidrat için referans aralık toplam enerjinin %45–65’idir. 5–18 yaş için protein %10–30, yağ %25–35 aralığındadır. 19 yaşından itibaren aralıklar %10–35 ve %20–35 olur. Protein ve karbonhidrat için 4, yağ için 9 kcal/g kullanılır. Lif ve su yaş grubu için yeterli alım değerleridir.</p>
        <div className="mt-2 flex flex-wrap gap-3 font-semibold text-accent-ink underline">
          <a href={tables + "equations-estimate-energy-requirement.html"} target="_blank" rel="noreferrer">Enerji denklemleri</a>
          <a href={tables + "reference-values-macronutrients.html"} target="_blank" rel="noreferrer">Besin tabloları</a>
        </div>
      </details>
    </>
  );
}
