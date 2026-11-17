export function credentialFromRecord(value?: string | null): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
    ? date
    : null;
}
export function credentialDate(value: Date | null) {
  if (!value || !Number.isFinite(+value)) return "Not set";
  return [
    String(value.getMonth() + 1).padStart(2, "0"),
    String(value.getDate()).padStart(2, "0"),
    value.getFullYear(),
  ].join("/");
}
export function credentialISO(value: Date | null) {
  return value
    ? new Date(
        Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()),
      ).toISOString()
    : null;
}
