const maldivesDateFormatter = new Intl.DateTimeFormat("en", {
  timeZone: "Indian/Maldives", year: "numeric", month: "2-digit", day: "2-digit",
});

export function maldivesDate(now = new Date()): string {
  const parts = Object.fromEntries(maldivesDateFormatter.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function isValidDuneDeparture(value: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < maldivesDate(now)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
