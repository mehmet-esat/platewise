import { ArrowUpRight, RotateCcw, Scale } from "lucide-react";
import { ACTIVITY_LEVELS, GOALS, PACES, weightRange, type ActivityLevel, type Goal } from "@/core/nutrition/goals.ts";
import { addDays, fmtDayYear } from "@/core/date.ts";
import { fmtG, fmtInt } from "@/core/text.ts";
import { setSetting, today, type Settings } from "@/app/store.ts";
import { useDailyReference } from "@/app/useDailyReference.ts";
import { go, href } from "@/app/router.ts";
import { NumberField } from "@/ui/kit.tsx";
import { BmiGauge } from "@/pages/Onboarding.tsx";

const select = "h-12 w-full rounded-2xl border border-line bg-surface px-3";

export function DailyTargets({ settings }: { settings: Settings }) {
  const { estimate: plan, weight } = useDailyReference(settings);
  const needs = [
    !settings.birthYear && "doğum yılı", !settings.heightCm && "boy", !settings.sex && "cinsiyet",
    !weight && "kilo ölçümü", !settings.activityLevel && "hareket düzeyi",
  ].filter(Boolean);
  const goal = settings.goal ?? "maintain";
  const range = settings.heightCm && settings.heightCm >= 120 && settings.heightCm <= 250 ? weightRange(settings.heightCm) : null;

  return (
    <>
      <a href={href("/vucut?hedefler=1")} className="flex items-center gap-2 rounded-2xl bg-surface-2 p-3 text-sm font-semibold">
        <Scale className="size-4" aria-hidden />
        <span className="flex-1">{weight ? `${fmtG(weight.weightKg)} kg · ${fmtDayYear(weight.date)}` : "Kilo ölçümü ekle"}</span>
        <ArrowUpRight className="size-4" aria-hidden />
      </a>
      <label htmlFor="habitual" className="text-sm font-semibold">Hareket düzeyi</label>
      <select id="habitual" className={select} value={settings.activityLevel ?? ""}
        onChange={(e) => setSetting("activityLevel", (e.target.value || null) as ActivityLevel | null)}>
        <option value="">Elle belirle</option>
        {(Object.keys(ACTIVITY_LEVELS) as ActivityLevel[]).map((k) => <option key={k} value={k}>{ACTIVITY_LEVELS[k].label} · {ACTIVITY_LEVELS[k].hint}</option>)}
      </select>
      <label htmlFor="goal" className="text-sm font-semibold">Hedef</label>
      <select id="goal" className={select} value={goal}
        onChange={(e) => {
          const g = e.target.value as Goal;
          setSetting("goal", g);
          setSetting("paceKg", g === "maintain" ? null : PACES[g][1]);
          if (g === "maintain") setSetting("targetWeightKg", null);
        }}>
        {(Object.keys(GOALS) as Goal[]).map((k) => <option key={k} value={k}>{GOALS[k]}</option>)}
      </select>
      {goal !== "maintain" && (
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Hedef kilo" unit="kg" value={settings.targetWeightKg} onChange={(v) => setSetting("targetWeightKg", v)} min={30} max={350} clearOnInvalid />
          <div>
            <label htmlFor="pace" className="mb-1.5 block text-[13px] font-semibold text-ink-2">Haftalık hız</label>
            <select id="pace" className={select} value={settings.paceKg ?? PACES[goal][1]} onChange={(e) => setSetting("paceKg", Number(e.target.value))}>
              {PACES[goal].map((p) => <option key={p} value={p}>{String(p).replace(".", ",")} kg / hafta</option>)}
            </select>
          </div>
        </div>
      )}
      {plan ? (
        <div className="rounded-[20px] bg-accent-soft p-4" aria-live="polite">
          <h3 className="text-sm font-semibold text-accent-ink">Günlük kalori hedefi</h3>
          <div className="num py-2 text-3xl font-bold" data-testid="estimated-kcal">{fmtInt(plan.kcal)} <span className="text-sm">kcal/gün</span></div>
          <p className="text-[13px] leading-5">
            Bazal metabolizma {fmtInt(plan.bmr)} kcal, günlük harcama yaklaşık {fmtInt(plan.tdee)} kcal.
            {plan.goal !== "maintain" && ` Günlük ${plan.goal === "lose" ? "açık" : "fazla"} ${fmtInt(Math.abs(plan.delta))} kcal.`}
            {plan.weeks != null && ` Hedefe tahmini varış: ${plan.weeks} hafta (${fmtDayYear(addDays(today(), plan.weeks * 7))}).`}
            {plan.clamped && " Seçilen hız güvenli alt sınırın altına indiği için hedef alt sınırda tutuldu."}
          </p>
          <dl className="mt-3 divide-y divide-ink/10 text-sm">
            {([["Protein", plan.protein], ["Karbonhidrat", plan.carbs], ["Yağ", plan.fat], ["Lif", plan.fiber]] as const).map(([label, g]) => (
              <div key={label} className="flex justify-between py-2"><dt>{label}</dt><dd className="num font-semibold">{g} g</dd></div>
            ))}
            <div className="flex justify-between py-2"><dt>İçme suyu</dt><dd className="num font-semibold">{fmtInt(plan.waterMl)} ml</dd></div>
          </dl>
          <div className="mt-3"><BmiGauge bmi={plan.bmi} /></div>
          <p className="mt-3 text-[13px] leading-5">İdeal kilo ≈ {fmtG(plan.idealKg)} kg · sağlıklı aralık {fmtG(plan.healthyKg[0])}–{fmtG(plan.healthyKg[1])} kg</p>
        </div>
      ) : (
        <p className="rounded-2xl bg-surface-2 p-3 text-sm" role="status">
          {needs.length ? "Hedef için gerekenler · " + needs.join(", ") : "Hesap 18 yaş ve üzeri, 120–250 cm boy ve 30–350 kg için yapılır."}
          {range && ` Boyun için ideal kilo ≈ ${fmtG(range.idealKg)} kg.`}
        </p>
      )}
      <button type="button" onClick={() => go("/baslangic")} className="flex items-center justify-center gap-2 rounded-2xl border border-line p-3 text-sm font-semibold text-accent-ink">
        <RotateCcw className="size-4" aria-hidden /> Soruları baştan yanıtla
      </button>
      <details className="text-[13px] leading-5 text-ink-2">
        <summary className="cursor-pointer font-semibold text-accent-ink">Hesap yöntemi</summary>
        <p className="my-2">Bazal metabolizma Mifflin-St Jeor denklemiyle hesaplanır ve hareket çarpanıyla (1,2 · 1,375 · 1,55 · 1,725) günlük harcamaya çevrilir. Kilo verme ya da alma hızı 1 kg ≈ 7.700 kcal kabulüyle günlük açığa çevrilir. Günlük hedef kadınlarda 1.200, erkeklerde 1.500 kcal’nin altına inmez.</p>
        <p>Protein kilo başına 1,4 g (korumada) ya da 1,8 g’dır; fazla kiloda sağlıklı aralığın üst ucundaki kilo kullanılır. Yağ enerjinin %27–30’u, kalanı karbonhidrattır. Lif 1.000 kcal başına 14 g. İçme suyu EFSA’nın toplam su değerinin yaklaşık %80’idir. İdeal kilo VKİ 22’ye, sağlıklı aralık VKİ 18,5–24,9’a karşılık gelir.</p>
        <a className="mt-2 inline-block font-semibold text-accent-ink underline" href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noreferrer">Mifflin-St Jeor (1990)</a>
      </details>
    </>
  );
}
