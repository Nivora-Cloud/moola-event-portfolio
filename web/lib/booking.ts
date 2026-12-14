// Moola Event web — appointment slot computation (faz mac-71, Modül 2 B4).
//
// PURE: given a consultant's weekly availability rules + date exceptions + the
// already-busy intervals on a date, compute the free appointment start times. No
// DB, no i18n, no side effects → fully unit-testable. The API layer maps DB rows
// to these shapes and converts minutes-from-midnight ↔ ISO datetimes.
//
// Faz mac-160: availability minutes (start_min/end_min) ve panel/portal wall-clock'u artık
// CONSULTANT'IN SAAT DİLİMİNDE (consultants.timezone, vars. Europe/Istanbul) yorumlanır; DB'deki
// tüm ISO instant'lar GERÇEK UTC'dir. Dönüşümler sınırlarda tz ile yapılır. Geriye dönük uyum:
// tz parametresi boş ("") verilirse fonksiyonlar eski saf-UTC davranışına döner (mevcut testler +
// tz bilmeyen çağıranlar bozulmaz). Mevcut kayıtların instant'ı KORUNUR (retroaktif kaydırma yok);
// her yerde tutarlı şekilde consultant tz ile gösterilir.

export interface SlotRule {
  weekday: number; // 0=Sun..6=Sat
  start_min: number; // minutes from midnight
  end_min: number;
}
export interface SlotException {
  date: string; // YYYY-MM-DD
  closed: boolean;
  start_min: number;
  end_min: number;
}
/** A busy window on the target date, in minutes from midnight. */
export interface BusyInterval {
  start_min: number;
  end_min: number;
}

/** Weekday (0=Sun..6=Sat) for a YYYY-MM-DD CALENDAR date. tz-bağımsız (takvim tarihinin
 *  tek bir haftagünü vardır); UTC çapasıyla hesaplanır. */
export function weekdayOf(dateYmd: string): number {
  const [y, m, d] = dateYmd.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

/** Offset (ms, UTC'nin doğusu +) of timezone `tz` at instant `atMs`. Intl ile; DST-doğru. */
export function tzOffsetMs(tz: string, atMs: number): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p: Record<string, string> = {};
  for (const part of dtf.formatToParts(new Date(atMs))) {
    if (part.type !== "literal") p[part.type] = part.value;
  }
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - atMs;
}

/** Minutes-from-midnight of an ISO datetime. tz verilirse o saat dilimindeki duvar-saati
 *  dakikası; boşsa eski UTC davranışı. */
export function minutesOfIso(iso: string, tz: string = ""): number {
  const dt = new Date(iso);
  if (!tz) return dt.getUTCHours() * 60 + dt.getUTCMinutes();
  const local = new Date(dt.getTime() + tzOffsetMs(tz, dt.getTime()));
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}

/** Combine a YYYY-MM-DD date + minutes-from-midnight into a UTC ISO instant. tz verilirse
 *  duvar-saati O SAAT DİLİMİNDE yorumlanıp gerçek UTC'ye çevrilir (DST-doğru, iki-geçiş);
 *  boşsa eski saf-UTC davranışı. */
export function isoFromDayMinute(dateYmd: string, minute: number, tz: string = ""): string {
  const [y, m, d] = dateYmd.split("-").map(Number);
  const wallUtc = Date.UTC(y, (m || 1) - 1, d || 1, 0, minute, 0);
  if (!tz) return new Date(wallUtc).toISOString();
  // İki-geçiş: önce tahmini instant'taki offset, sonra sonucu rafine et (DST sınırı güvenli).
  let real = wallUtc - tzOffsetMs(tz, wallUtc);
  real = wallUtc - tzOffsetMs(tz, real);
  return new Date(real).toISOString();
}

/** Local CALENDAR date (YYYY-MM-DD) of an instant in `tz` (boşsa UTC günü). */
export function ymdInTz(iso: string, tz: string = ""): string {
  const dt = new Date(iso);
  if (!tz) return dt.toISOString().slice(0, 10);
  return new Date(dt.getTime() + tzOffsetMs(tz, dt.getTime())).toISOString().slice(0, 10);
}

/**
 * Free appointment start times (minutes from midnight) for `dateYmd`:
 *  - the day's open window = the date exception (if any) else the weekday rule(s);
 *    a `closed` exception → no slots.
 *  - candidate starts step by `stepMin` (default = durationMin), must fit inside a
 *    window, and must not overlap any busy interval.
 */
export function freeSlotMinutes(opts: {
  dateYmd: string;
  rules: SlotRule[];
  exceptions: SlotException[];
  busy: BusyInterval[];
  durationMin: number;
  stepMin?: number;
}): number[] {
  const { dateYmd, rules, exceptions, busy, durationMin } = opts;
  const step = opts.stepMin && opts.stepMin > 0 ? opts.stepMin : durationMin;
  if (durationMin <= 0) return [];

  const exception = exceptions.find((e) => e.date === dateYmd);
  let windows: Array<{ start: number; end: number }>;
  if (exception) {
    if (exception.closed) return [];
    windows = [{ start: exception.start_min, end: exception.end_min }];
  } else {
    const wd = weekdayOf(dateYmd);
    windows = rules.filter((r) => r.weekday === wd).map((r) => ({ start: r.start_min, end: r.end_min }));
  }

  const free = new Set<number>();
  for (const w of windows) {
    for (let start = w.start; start + durationMin <= w.end; start += step) {
      const overlaps = busy.some((b) => start < b.end_min && start + durationMin > b.start_min);
      if (!overlaps) free.add(start);
    }
  }
  return Array.from(free).sort((a, b) => a - b);
}

/** Free slot START times as UTC ISO instants for a date (convenience wrapper). `tz` verilirse
 *  duvar-saati dakikaları o saat diliminde yorumlanır (Faz mac-160); boşsa eski UTC. */
export function freeSlotTimes(opts: {
  dateYmd: string;
  rules: SlotRule[];
  exceptions: SlotException[];
  busy: BusyInterval[];
  durationMin: number;
  stepMin?: number;
  tz?: string;
}): string[] {
  const tz = opts.tz ?? "";
  return freeSlotMinutes(opts).map((minute) => isoFromDayMinute(opts.dateYmd, minute, tz));
}
