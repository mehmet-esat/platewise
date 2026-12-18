import { useLiveQuery } from "dexie-react-hooks";
import { dailyReference } from "@/core/nutrition/reference.ts";
import { parseDay, toDay } from "@/core/date.ts";
import { db } from "@/data/db.ts";
import { today, type Settings } from "./store.ts";

export function useDailyReference(settings: Settings) {
  const day = today();
  const weight = useLiveQuery(async () => {
    const rows = await db().body.where("date").belowOrEqual(day).toArray();
    return rows.filter((r) => !r.deletedAt && r.weightKg != null && toDay(parseDay(r.date)) === r.date)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  }, [day]);
  return { weight, estimate: dailyReference(settings, weight?.weightKg ?? null, parseDay(day)) };
}
