import { useMemo, useState, type ReactNode } from "react";
import { Armchair, Bike, Check, ChevronLeft, Dumbbell, Equal, Footprints, Mars, TrendingDown, TrendingUp, Venus } from "lucide-react";
import { ACTIVITY_LEVELS, GOALS, PACES, bmiClass, bmiOf, dailyPlan, weightRange, type ActivityLevel, type Goal } from "@/core/nutrition/goals.ts";
import { addDays, fmtDayYear, parseDay } from "@/core/date.ts";
import { fmtG, fmtInt } from "@/core/text.ts";
import { db } from "@/data/db.ts";
import { stamp } from "@/data/repo.ts";
import type { BodyLog } from "@/data/db.ts";
import { setOnboarded, setSetting, today, useSettings, type Settings } from "@/app/store.ts";
import { useLatestWeight } from "@/app/useDailyReference.ts";
import { go } from "@/app/router.ts";
import { NumberField } from "@/ui/kit.tsx";
import { LogoMark, Wordmark } from "@/ui/Logo.tsx";

const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const ACTIVITY_ICON: Record<ActivityLevel, ReactNode> = {
  inactive: <Armchair size={22} aria-hidden />,
  low: <Footprints size={22} aria-hidden />,
  active: <Bike size={22} aria-hidden />,
  very: <Dumbbell size={22} aria-hidden />,
};
const GOAL_ICON: Record<Goal, ReactNode> = {
  lose: <TrendingDown size={22} aria-hidden />,
  maintain: <Equal size={22} aria-hidden />,
  gain: <TrendingUp size={22} aria-hidden />,
};

interface Draft {
  sex: "female" | "male" | null;
  birthYear: number | null;
  birthMonth: number | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: ActivityLevel | null;
  goal: Goal | null;
  targetWeightKg: number | null;
  paceKg: number | null;
}

const STEPS = ["welcome", "sex", "birth", "body", "activity", "goal", "result"] as const;

export function OnboardingPage() {
  const settings = useSettings();
  const latest = useLatestWeight();
  // Ayarlar ve son kilo yüklenene kadar bekle: var olan profil taslağa önceden dolar.
  if (latest === undefined) return <div className="onb" />;
  return <Flow settings={settings} weightKg={latest?.weightKg ?? null} />;
}

function Flow({ settings, weightKg }: { settings: Settings; weightKg: number | null }) {
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>({
    sex: settings.sex, birthYear: settings.birthYear, birthMonth: settings.birthMonth, heightCm: settings.heightCm,
    weightKg, activityLevel: settings.activityLevel, goal: settings.goal, targetWeightKg: settings.targetWeightKg, paceKg: settings.paceKg,
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const day = parseDay(today());
  const year = day.getFullYear();
  const age = d.birthYear ? year - d.birthYear + ((day.getMonth() + 1) - (d.birthMonth ?? 7)) / 12 : null;
  const plan = useMemo(() => dailyPlan(d, day), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const range = d.heightCm && d.heightCm >= 120 && d.heightCm <= 250 ? weightRange(d.heightCm) : null;
  const kind = STEPS[step];

  const ok: Record<(typeof STEPS)[number], boolean> = {
    welcome: true,
    sex: !!d.sex,
    birth: age != null && age >= 18 && age < 100,
    body: !!d.heightCm && d.heightCm >= 120 && d.heightCm <= 250 && !!d.weightKg && d.weightKg >= 30 && d.weightKg <= 350,
    activity: !!d.activityLevel,
    goal: !!d.goal && (d.goal === "maintain" || (!!d.targetWeightKg && (d.goal === "lose" ? d.targetWeightKg < d.weightKg! : d.targetWeightKg > d.weightKg!))),
    result: !!plan,
  };

  const finish = async () => {
    if (!plan) return;
    const keys: (keyof Draft & keyof Settings)[] = ["sex", "birthYear", "birthMonth", "heightCm", "activityLevel", "goal", "targetWeightKg", "paceKg"];
    const pace = d.goal === "maintain" ? null : d.paceKg ?? PACES[d.goal!][1];
    for (const k of keys) await setSetting(k, (k === "paceKg" ? pace : k === "targetWeightKg" && d.goal === "maintain" ? null : d[k]) as never);
    if (settings.refWaterMl == null) await setSetting("refWaterMl", plan.waterMl);
    if (d.weightKg !== weightKg) await db().body.add(stamp({ date: today(), weightKg: d.weightKg, waistCm: null }) as BodyLog);
    setOnboarded();
    go("/", { replace: true });
  };
  const skip = () => {
    setOnboarded();
    go("/", { replace: true });
  };
  const next = () => (kind === "result" ? finish() : setStep(step + 1));

  return (
    <div className="onb" data-step={kind}>
      <div className="onb-sky" aria-hidden>
        <div className="ripples"><span /><span /><span /><span /><span /></div>
      </div>
      <header className="onb-bar">
        {step > 0 ? (
          <button type="button" className="hero-icon" aria-label="Geri" onClick={() => setStep(step - 1)}><ChevronLeft size={22} aria-hidden /></button>
        ) : <span className="onb-bar-gap" />}
        {step > 0 && (
          <div className="onb-progress" role="progressbar" aria-label="Giriş adımı" aria-valuemin={1} aria-valuemax={STEPS.length - 1} aria-valuenow={step}>
            {STEPS.slice(1).map((s, i) => <span key={s} data-on={i < step || undefined} />)}
          </div>
        )}
        {kind !== "result" ? <button type="button" className="onb-skip" onClick={skip}>Atla</button> : <span className="onb-bar-gap" />}
      </header>

      <main className="onb-main" key={kind}>
        {kind === "welcome" && (
          <section className="onb-welcome">
            <LogoMark size={88} className="onb-logo" />
            <h1><Wordmark /></h1>
            <p>Ne yediğini kaydet, sana göre hesaplanmış hedefle ilerle. Birkaç soruda günlük kalorini, vücut kitle indeksini ve ideal kilonu çıkaralım.</p>
          </section>
        )}

        {kind === "sex" && (
          <Step title="Cinsiyetin" sub="Bazal metabolizma kadın ve erkekte farklı hesaplanır.">
            <div className="onb-choices two" role="radiogroup" aria-label="Cinsiyet">
              <Choice on={d.sex === "female"} onPick={() => set("sex", "female")} icon={<Venus size={26} aria-hidden />} label="Kadın" />
              <Choice on={d.sex === "male"} onPick={() => set("sex", "male")} icon={<Mars size={26} aria-hidden />} label="Erkek" />
            </div>
          </Step>
        )}

        {kind === "birth" && (
          <Step title="Doğum tarihin" sub="Yaş arttıkça günlük enerji ihtiyacı azalır.">
            <div className="onb-fields">
              <NumberField size="lg" label="Doğum yılı" value={d.birthYear} onChange={(v) => set("birthYear", v)} min={1920} max={year} autoFocus clearOnInvalid />
              <div>
                <label htmlFor="onb-month" className="mb-1.5 block text-[13px] font-semibold text-ink-2">Doğum ayı</label>
                <select id="onb-month" className="h-14 w-full rounded-[var(--radius-inner)] border border-line bg-surface px-3 text-lg" value={d.birthMonth ?? ""} onChange={(e) => set("birthMonth", e.target.value ? Number(e.target.value) : null)}>
                  <option value="">Seç</option>
                  {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
            </div>
            {age != null && (
              <p className="onb-note" role="status">
                {age < 18 ? "Hesap 18 yaş ve üzeri için geçerlidir. Büyüme çağında ihtiyaç bir uzmanla belirlenmeli." : age >= 100 ? "Doğum yılını kontrol et." : `${Math.floor(age)} yaşındasın.`}
              </p>
            )}
          </Step>
        )}

        {kind === "body" && (
          <Step title="Boyun ve kilon" sub="Kilonu bugünün ölçümü olarak kaydederiz; sonra Vücut sayfasından güncelleyebilirsin.">
            <div className="onb-fields">
              <NumberField size="lg" label="Boy" unit="cm" value={d.heightCm} onChange={(v) => set("heightCm", v)} min={120} max={250} autoFocus clearOnInvalid />
              <NumberField size="lg" label="Kilo" unit="kg" value={d.weightKg} onChange={(v) => set("weightKg", v)} min={30} max={350} clearOnInvalid />
            </div>
            {ok.body && <BmiGauge bmi={bmiOf(d.weightKg!, d.heightCm!)} />}
          </Step>
        )}

        {kind === "activity" && (
          <Step title="Ne kadar hareketlisin?" sub="Olağan bir haftanı düşün. Emin değilsen bir alttakini seç.">
            <div className="onb-choices" role="radiogroup" aria-label="Hareket düzeyi">
              {(Object.keys(ACTIVITY_LEVELS) as ActivityLevel[]).map((k) => (
                <Choice key={k} on={d.activityLevel === k} onPick={() => set("activityLevel", k)} icon={ACTIVITY_ICON[k]} label={ACTIVITY_LEVELS[k].label} hint={ACTIVITY_LEVELS[k].hint} />
              ))}
            </div>
          </Step>
        )}

        {kind === "goal" && (
          <Step title="Hedefin ne?" sub={range ? `Boyun için sağlıklı kilo aralığı ${fmtG(range.healthyKg[0])}–${fmtG(range.healthyKg[1])} kg, ideal kilo yaklaşık ${fmtG(range.idealKg)} kg.` : undefined}>
            <div className="onb-choices" role="radiogroup" aria-label="Hedef">
              {(Object.keys(GOALS) as Goal[]).map((k) => (
                <Choice key={k} on={d.goal === k} icon={GOAL_ICON[k]} label={GOALS[k]}
                  onPick={() => setD((x) => ({ ...x, goal: k, paceKg: k === "maintain" ? null : PACES[k].includes(x.paceKg ?? -1) ? x.paceKg : PACES[k][1], targetWeightKg: k === "maintain" ? null : x.targetWeightKg ?? suggestTarget(k, x.weightKg, range) }))} />
              ))}
            </div>
            {d.goal && d.goal !== "maintain" && (
              <div className="onb-goal-extra">
                <NumberField size="lg" label="Hedef kilo" unit="kg" value={d.targetWeightKg} onChange={(v) => set("targetWeightKg", v)} min={30} max={350}
                  error={d.targetWeightKg && !ok.goal ? (d.goal === "lose" ? "Hedef kilo şimdiki kilondan düşük olmalı." : "Hedef kilo şimdiki kilondan yüksek olmalı.") : null} />
                <fieldset>
                  <legend className="mb-1.5 text-[13px] font-semibold text-ink-2">Haftalık hız</legend>
                  <div className="onb-pace" role="radiogroup" aria-label="Haftalık hız">
                    {PACES[d.goal].map((p) => (
                      <button key={p} type="button" role="radio" aria-checked={d.paceKg === p} onClick={() => set("paceKg", p)}>
                        {String(p).replace(".", ",")} kg
                      </button>
                    ))}
                  </div>
                </fieldset>
                {d.goal === "lose" && d.paceKg === 1 && <p className="onb-note">Haftada 1 kg hızlı bir tempodur; uzun sürdürmek zordur.</p>}
              </div>
            )}
          </Step>
        )}

        {kind === "result" && plan && <Result plan={plan} target={d.goal === "maintain" ? null : d.targetWeightKg} weightKg={d.weightKg!} />}
        {kind === "result" && !plan && <Step title="Plan hesaplanamadı" sub="Bilgilerden biri eksik ya da geçersiz. Geri dönüp kontrol et." />}
      </main>

      <footer className="onb-foot">
        <button type="button" className="onb-next" disabled={!ok[kind]} onClick={next}>
          {kind === "welcome" ? "Başlayalım" : kind === "goal" ? "Planımı hesapla" : kind === "result" ? "Planı kaydet ve başla" : "Devam"}
        </button>
      </footer>
    </div>
  );
}

function suggestTarget(goal: Goal, kg: number | null, range: ReturnType<typeof weightRange> | null) {
  if (!kg) return null;
  const ideal = range ? Math.round(range.idealKg) : null;
  if (goal === "lose") {
    const t = Math.max(ideal ?? 0, Math.round(kg - 5));
    return t < kg ? t : Math.round(kg - 2);
  }
  return ideal != null && ideal > kg ? Math.min(ideal, Math.round(kg + 5)) : Math.round(kg + 3);
}

function Step({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <section className="onb-step">
      <h1>{title}</h1>
      {sub && <p className="onb-sub">{sub}</p>}
      {children}
    </section>
  );
}

function Choice({ on, onPick, icon, label, hint }: { on: boolean; onPick: () => void; icon: ReactNode; label: string; hint?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} className="onb-choice" onClick={onPick}>
      <span className="onb-choice-icon">{icon}</span>
      <span className="onb-choice-text">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <span className="onb-tick" aria-hidden>{on && <Check size={16} strokeWidth={3} />}</span>
    </button>
  );
}

/** VKİ 15–40 ölçeğinde işaretçi; bölgeler DSÖ sınırları. */
export function BmiGauge({ bmi }: { bmi: number }) {
  const c = bmiClass(bmi);
  const pos = Math.min(100, Math.max(0, ((bmi - 15) / 25) * 100));
  return (
    <div className="bmi-gauge" data-class={c.key}>
      <div className="bmi-head">
        <span>Vücut kitle indeksi</span>
        <strong className="num">{fmtG(Math.round(bmi * 10) / 10)}</strong>
        <em>{c.label}</em>
      </div>
      <div className="bmi-track" aria-hidden>
        <span style={{ left: `${pos}%` }} />
      </div>
      <div className="bmi-scale" aria-hidden><span>15</span><span>18,5</span><span>25</span><span>30</span><span>40</span></div>
    </div>
  );
}

function Result({ plan, target, weightKg }: { plan: NonNullable<ReturnType<typeof dailyPlan>>; target: number | null; weightKg: number }) {
  const eta = plan.weeks != null ? fmtDayYear(addDays(today(), plan.weeks * 7)) : null;
  return (
    <section className="onb-step onb-result">
      <p className="onb-kicker">Günlük kalori hedefin</p>
      <div className="onb-kcal num" data-testid="plan-kcal">{fmtInt(plan.kcal)}<span>kcal</span></div>
      <p className="onb-sub">
        {plan.goal === "maintain"
          ? `Kilonu korumak için harcadığın kadar: ${fmtInt(plan.tdee)} kcal.`
          : `Günlük harcaman yaklaşık ${fmtInt(plan.tdee)} kcal; ${plan.goal === "lose" ? "açık" : "fazla"} ${fmtInt(Math.abs(plan.delta))} kcal.`}
      </p>
      {plan.clamped && <p className="onb-note">Seçtiğin hız bu kalorinin altına inmeyi gerektiriyordu. Güvenli alt sınır olan {fmtInt(plan.kcal)} kcal kullanıldı; hedefe varış biraz uzar.</p>}

      <ul className="onb-macros" aria-label="Günlük makro hedefleri">
        <li><span>Protein</span><strong className="num">{plan.protein} g</strong></li>
        <li><span>Karbonhidrat</span><strong className="num">{plan.carbs} g</strong></li>
        <li><span>Yağ</span><strong className="num">{plan.fat} g</strong></li>
      </ul>

      <BmiGauge bmi={plan.bmi} />

      <dl className="onb-facts">
        <div><dt>İdeal kilo</dt><dd className="num">≈ {fmtG(plan.idealKg)} kg</dd></div>
        <div><dt>Sağlıklı aralık</dt><dd className="num">{fmtG(plan.healthyKg[0])}–{fmtG(plan.healthyKg[1])} kg</dd></div>
        {target != null && <div><dt>Hedef</dt><dd className="num">{fmtG(weightKg)} → {fmtG(target)} kg</dd></div>}
        {eta && <div><dt>Tahmini varış</dt><dd>{plan.weeks} hafta · {eta}</dd></div>}
        <div><dt>Su</dt><dd className="num">{fmtInt(plan.waterMl)} ml</dd></div>
        <div><dt>Lif</dt><dd className="num">{plan.fiber} g</dd></div>
      </dl>
      <p className="onb-fine">Bazal metabolizma Mifflin-St Jeor denklemiyle ({fmtInt(plan.bmr)} kcal) hesaplanır, hareket düzeyinin çarpanıyla günlük harcamaya çevrilir. 1 kg ≈ 7.700 kcal kabul edilir. İdeal kilo VKİ 22’ye karşılık gelir. Gebelik, emzirme ya da bir hastalık varsa hedefini bir uzmanla belirle.</p>
    </section>
  );
}
