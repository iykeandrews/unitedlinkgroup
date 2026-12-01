// US operating calendar; dates are civil dates, independent of the phone's zone.
export type PaidPayPeriod = { start: string; end: string };
export function nextPaycheck(now = new Date(), paidPeriods: PaidPayPeriod[] = []) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const read = (key: string) =>
    Number(parts.find((p) => p.type === key)?.value);
  const year = read("year"),
    month = read("month") - 1,
    day = read("day");
  const civil = (y: number, m: number, d: number) =>
    new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  let next = day === 1
    ? {
      due: civil(year, month, 1),
      start: civil(year, month - 1, 1),
      end: civil(year, month - 1, 15),
    }
    : day <= 15 ? {
      due: civil(year, month, 15),
      start: civil(year, month - 1, 16),
      end: civil(year, month, 0),
    } : {
    due: civil(year, month + 1, 1),
    start: civil(year, month, 1),
    end: civil(year, month, 15),
  };
  while (paidPeriods.some(period => period.start <= next.start && period.end >= next.end)) {
    const [y, m] = next.start.split('-').map(Number);
    next = next.end.endsWith('-15')
      ? {start:civil(y,m-1,16),end:civil(y,m,0),due:civil(y,m,15)}
      : {start:civil(y,m,1),end:civil(y,m,15),due:civil(y,m+1,1)};
  }
  return next;
}
export const payDateLabel = (value: string) => {
  const [y, m, d] = value.split("-");
  return `${m}/${d}/${y}`;
};
