/**
 * "2026-09-06" → "Sun, Sep 6, 2026" (rendered at noon to avoid TZ day shifts).
 * In English unless a locale is given: the sheets always are.
 */
export function formatEventDate(date: string, locale = "en-US") {
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
