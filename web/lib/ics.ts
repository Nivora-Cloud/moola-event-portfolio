// Moola Event faz mac-mini-43 — iCalendar (.ics) üretimi: müşteri portalından "Takvime ekle".
// Saf modül (test edilebilir). RFC 5545: CRLF satır sonu, metin kaçışı, 75 oktette satır katlama.

export interface IcsEvent {
  uid: string;
  title: string;
  /** Tüm-gün etkinlik: "YYYY-MM-DD". Verilirse start/end yok sayılır. */
  date?: string;
  /** Saatli etkinlik: ISO zaman damgaları (UTC'ye çevrilir). */
  start?: string;
  end?: string;
  location?: string;
  description?: string;
}

/** RFC 5545 §3.3.11 metin kaçışı (\, ; , ve satır sonu) + kontrol karakterlerini at. */
export function icsEscape(text: string): string {
  return String(text ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** 75 oktetten uzun satırı katla (devam satırı bir boşlukla başlar). UTF-8 karakter ortasında bölünmez. */
export function icsFold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  let curBytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) { parts.push(cur); cur = ""; curBytes = 0; limit = 74; }
    cur += ch; curBytes += b;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const pad = (n: number): string => String(n).padStart(2, "0");

/** ISO → "YYYYMMDDTHHMMSSZ" (UTC). Geçersizse null. */
function utcStamp(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** "YYYY-MM-DD" → "YYYYMMDD" (+ gün kaydırma; tüm-gün DTEND sonraki gündür). */
function dateStamp(date: string, addDays = 0): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + addDays);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

/** Tek etkinlikli VCALENDAR. Tarih/saat çözümlenemezse null (çağıran 404 döner). */
export function buildIcs(ev: IcsEvent, now: Date = new Date()): string | null {
  const lines: string[] = [];
  if (ev.date) {
    const s = dateStamp(ev.date);
    const e = dateStamp(ev.date, 1);
    if (!s || !e) return null;
    lines.push(`DTSTART;VALUE=DATE:${s}`, `DTEND;VALUE=DATE:${e}`);
  } else {
    const s = ev.start ? utcStamp(ev.start) : null;
    const e = ev.end ? utcStamp(ev.end) : null;
    if (!s) return null;
    lines.push(`DTSTART:${s}`);
    if (e) lines.push(`DTEND:${e}`);
  }
  const out = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Moola Event//Portal//TR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${icsEscape(ev.uid)}`,
    `DTSTAMP:${utcStamp(now.toISOString())}`,
    ...lines,
    `SUMMARY:${icsEscape(ev.title || "Etkinlik")}`,
    ...(ev.location ? [`LOCATION:${icsEscape(ev.location)}`] : []),
    ...(ev.description ? [`DESCRIPTION:${icsEscape(ev.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return out.map(icsFold).join("\r\n") + "\r\n";
}
