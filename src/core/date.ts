// Yerel gün (YYYY-MM-DD) yardımcıları. Saat dilimi kaymasını önlemek için gün öğle saatinde kurulur.
export const parseDay = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day, 12);
};

export const toDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const addDays = (d: string, n: number) => {
  const x = parseDay(d);
  x.setDate(x.getDate() + n);
  return toDay(x);
};

export const diffDays = (a: string, b: string) => Math.round((parseDay(a).getTime() - parseDay(b).getTime()) / 86400_000);

const long = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long" });
const longYear = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const short = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
const wd = new Intl.DateTimeFormat("tr-TR", { weekday: "short" });
const monthYear = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const fmtDayLong = (d: string) => long.format(parseDay(d));
export const fmtDayYear = (d: string) => longYear.format(parseDay(d));
export const fmtDayShort = (d: string) => short.format(parseDay(d));
export const fmtWeekday = (d: string) => wd.format(parseDay(d));
export const fmtMonthYear = (d: Date) => monthYear.format(d);
export const fmtDateTime = (iso: string) => dateTime.format(new Date(iso));

/** "Bugün", "Dün", "Yarın" ya da tarih */
export function relDay(d: string, today: string) {
  const n = diffDays(d, today);
  if (n === 0) return "Bugün";
  if (n === -1) return "Dün";
  if (n === 1) return "Yarın";
  return fmtDayLong(d);
}

/** Haftanın pazartesisi */
export function weekStart(d: string) {
  const x = parseDay(d);
  const dow = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dow);
  return toDay(x);
}
