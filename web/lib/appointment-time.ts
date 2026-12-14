// Moola Event faz-mac-pro-29 — randevu saat gösterimi/girişi (saf; "use client" DEĞİL).
// AppointmentsClient'ın içinden çıkarıldı (modal + liste + takvim aynı kuralı paylaşsın, test edilsin).
//
// Faz mac-160: instant'lar gerçek UTC; gösterim ve `datetime-local` DANIŞMAN saat diliminde
// (tz boşsa eski UTC/tarayıcı davranışı). Sunucu da girdiyi danışman tz'sinde yorumlar → tutarlı.

/** "2026-05-19 15:00" (tr-TR biçimi); tz boşsa ISO'nun ham dilimi. */
export function formatApptTime(iso: string, tz: string): string {
  if (!iso) return "—";
  if (!tz) return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
  try {
    return new Intl.DateTimeFormat("tr-TR", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  } catch {
    return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
  }
}

/** ISO (UTC) → `<input type="datetime-local">` değeri, danışman duvar saatinde (YYYY-MM-DDTHH:mm). */
export function toLocalInput(iso: string, tz: string): string {
  if (!iso) return "";
  if (!tz) {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso))) {
    if (part.type !== "literal") p[part.type] = part.value;
  }
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Danışman saat dilimindeki takvim günü (YYYY-MM-DD). */
export function localYmd(iso: string, tz: string): string {
  if (!iso) return "";
  if (!tz) return iso.slice(0, 10);
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso))) if (part.type !== "literal") p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day}`;
}
