import { describe, expect, it } from "vitest";
import { weekdayOf, minutesOfIso, isoFromDayMinute, freeSlotMinutes, freeSlotTimes } from "@/lib/booking";

describe("booking time helpers (Faz mac-71 B4)", () => {
  it("weekdayOf returns UTC weekday (0=Sun..6=Sat)", () => {
    expect(weekdayOf("2026-07-12")).toBe(0); // Sunday
    expect(weekdayOf("2026-07-13")).toBe(1); // Monday
    expect(weekdayOf("2026-07-18")).toBe(6); // Saturday
  });

  it("minutesOfIso ↔ isoFromDayMinute round-trip", () => {
    expect(minutesOfIso("2026-07-13T09:30:00.000Z")).toBe(570);
    expect(isoFromDayMinute("2026-07-13", 570)).toBe("2026-07-13T09:30:00.000Z");
  });
});

describe("freeSlotMinutes — windows + busy overlap (Faz mac-71 B4)", () => {
  const monday = "2026-07-13"; // weekday 1
  const rules = [{ weekday: 1, start_min: 540, end_min: 660 }]; // 09:00–11:00

  it("steps by duration within the weekday window", () => {
    const slots = freeSlotMinutes({ dateYmd: monday, rules, exceptions: [], busy: [], durationMin: 30 });
    expect(slots).toEqual([540, 570, 600, 630]); // 09:00,09:30,10:00,10:30 (last fits 10:30–11:00)
  });

  it("excludes slots overlapping a busy interval", () => {
    const slots = freeSlotMinutes({
      dateYmd: monday,
      rules,
      exceptions: [],
      busy: [{ start_min: 570, end_min: 600 }], // 09:30–10:00 booked
      durationMin: 30,
    });
    // 09:30 removed; 09:00 ends at 09:30 (no overlap) stays; 10:00 stays.
    expect(slots).toEqual([540, 600, 630]);
  });

  it("no rule for the weekday → no slots", () => {
    const slots = freeSlotMinutes({ dateYmd: "2026-07-14", rules, exceptions: [], busy: [], durationMin: 30 });
    expect(slots).toEqual([]); // Tuesday, no rule
  });

  it("a closed exception overrides the weekly rule → no slots", () => {
    const slots = freeSlotMinutes({
      dateYmd: monday,
      rules,
      exceptions: [{ date: monday, closed: true, start_min: 0, end_min: 0 }],
      busy: [],
      durationMin: 30,
    });
    expect(slots).toEqual([]);
  });

  it("an open exception replaces the weekly window", () => {
    const slots = freeSlotMinutes({
      dateYmd: monday,
      rules,
      exceptions: [{ date: monday, closed: false, start_min: 600, end_min: 660 }], // 10:00–11:00
      busy: [],
      durationMin: 30,
    });
    expect(slots).toEqual([600, 630]);
  });

  it("custom stepMin spaces the candidate starts", () => {
    const slots = freeSlotMinutes({ dateYmd: monday, rules, exceptions: [], busy: [], durationMin: 30, stepMin: 60 });
    expect(slots).toEqual([540, 600]); // hourly starts
  });

  it("freeSlotTimes maps minutes → UTC ISO", () => {
    const times = freeSlotTimes({ dateYmd: monday, rules, exceptions: [], busy: [], durationMin: 60 });
    expect(times).toEqual(["2026-07-13T09:00:00.000Z", "2026-07-13T10:00:00.000Z"]);
  });
});
