import { useState } from "react";
import { ChevronLeft, Ellipsis, Plus } from "lucide-react";
import { back, go, useRoute } from "@/app/router.ts";
import { useUi } from "@/app/store.ts";
import { fmtDayYear, parseDay, toDay } from "@/core/date.ts";
import { fmtKcal } from "@/core/text.ts";
import { FoodPhoto } from "@/ui/FoodArt.tsx";
import { photoKey } from "@/data/photos.ts";
import type { FoodSnapshot } from "@/data/db.ts";

const keyOf = (f: FoodSnapshot) => photoKey({ dataset: f.source.dataset, ref: f.source.ref, barcode: f.barcode, nameEn: f.nameEn, wikiTitle: f.wikiTitle, photoUrl: f.photoUrl });
import { dayTotals } from "@/data/repo.ts";
import { Button, Sheet, Spinner } from "@/ui/kit.tsx";
import { addPath, groupMeals, known, MacroColumns, mealPath } from "@/ui/MealSummary.tsx";
import { amountText, useDayEntries } from "./Today.tsx";

export function MealDetailPage({ meal }: { meal: string }) {
  const { query } = useRoute();
  const selected = useUi((s) => s.day);
  const date = query.get("gun");
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && toDay(parseDay(date)) === date ? date : selected;
  const entries = useDayEntries(day);
  const [options, setOptions] = useState(false);
  if (!entries) return <Spinner />;
  const groups = groupMeals(entries);
  const slot = Number(query.get("slot") ?? 1);
  const group = groups.find((g) => g.meal === meal && g.slot === slot);
  if (!group?.list.length) return (
    <div className="p-8 pt-20 text-center">
      <h1 className="mb-6 font-bold">Bu öğünde kayıt bulunamadı.</h1>
      <Button onClick={() => back("/")}>Geri dön</Button>
    </div>
  );

  const { list, title } = group;
  const main = list[0].snapshot;
  const totals = dayTotals(list);
  const subtitle = list.slice(1).map((e) => e.snapshot.nameTr).join(", ") || main.brand || amountText(list[0]);
  return (
    <article className="meal-detail">
      <div className="meal-cover">
        <FoodPhoto large name={main.nameTr} photo={keyOf(main)} />
        <header className="cover-bar">
          <button aria-label="Geri dön" onClick={() => back("/")}><ChevronLeft size={24} aria-hidden /></button>
          <h1>Öğün detayı</h1>
          <button aria-label="Öğün seçenekleri" onClick={() => setOptions(true)}><Ellipsis size={22} aria-hidden /></button>
        </header>
        <div className="meal-caption">
          <span className="tag">{title}</span>
          <h2>{main.nameTr}</h2>
          <p className="amount num">{fmtKcal(list[0].nutrients.kcal)}<small>kcal</small></p>
        </div>
      </div>
      <div className="meal-body">
        <div className="meal-summary">
          <h2>{title} toplamı</h2>
          <span className="kcal num">{fmtKcal(known(totals.kcal))} kcal</span>
          <p>{subtitle}</p>
        </div>
        <MacroColumns totals={totals} />
        {!!totals.kcal.missing && <p className="mt-3 text-sm text-warn">{totals.kcal.missing} kayıtta enerji bilgisi eksik.</p>}
        <section className="ingredients" aria-label="İçerikler">
          <h2>İçerikler</h2>
          <ul>
            {list.map((e) => (
              <li key={e.id}>
                <button onClick={() => go("/kayit/" + e.id)}>
                  <FoodPhoto name={e.snapshot.nameTr} className="thumb" photo={keyOf(e.snapshot)} />
                  <span className="min-w-0 flex-1"><strong className="truncate">{e.snapshot.nameTr}</strong><small className="num truncate">{amountText(e)}</small></span>
                  <span className="num text-[14.5px] font-semibold">{fmtKcal(e.nutrients.kcal)} <span className="text-[11.5px] font-medium text-ink-3">kcal</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Sheet open={options} onClose={() => setOptions(false)} title={fmtDayYear(day)}>
        <div className="grid gap-2 pb-4">
          <Button onClick={() => go(addPath(day, group))}><Plus size={18} />{title} için besin ekle</Button>
          {groups.filter((g) => g !== group && g.list.length).map((g) => (
            <Button variant="soft" key={g.meal + g.slot} onClick={() => go(mealPath(day, g), { replace: true })}>{g.title}</Button>
          ))}
        </div>
      </Sheet>
    </article>
  );
}
