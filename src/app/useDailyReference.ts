import { useLiveQuery } from "dexie-react-hooks";
import { dailyPlan } from "@/core/nutrition/goals.ts";
import { parseDay, toDay } from "@/core/date.ts";
import { db } from "@/data/db.ts";
import { today, type Settings } from "./store.ts";

/** Son kilo ölçümü (bugüne kadar) */
export function useLatestWeight() {
  const day = today();
  return useLiveQuery(async () => {
    const rows = await db().body.where("date").belowOrEqual(day).toArray();
    return rows.filter((r) => !r.deletedAt && r.weightKg != null && toDay(parseDay(r.date)) === r.date)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  }, [day]);
}

/** Profil, son kilo ve hedeften günlük plan */
export function useDailyReference(settings: Settings) {
  const weight = useLatestWeight();
  return { weight, estimate: dailyPlan({ ...settings, weightKg: weight?.weightKg ?? null }, parseDay(today())) };
}
