/** Formatting in the clinic's timezone, regardless of where the visitor's browser is. */
export function formatDate(date: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(date));
}

export function formatTime(date: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(date));
}

export function formatDateTime(date: Date | string, timeZone: string) {
  return `${formatDate(date, timeZone)}, ${formatTime(date, timeZone)}`;
}
