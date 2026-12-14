import { describe, expect, it } from "vitest";
import { buildIcs, icsEscape, icsFold } from "@/lib/ics";

// Faz mac-mini-43 — portal "Takvime ekle" (.ics).
const NOW = new Date("2031-01-02T03:04:05Z");

describe("icsEscape", () => {
  it("ayraçları, ters eğik çizgiyi ve satır sonunu kaçırır; kontrol karakterlerini atar", () => {
    expect(icsEscape("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
    expect(icsEscape("x\u0000y\u001Fz")).toBe("xyz");
  });
});

describe("icsFold", () => {
  it("75 oktetten uzun satırı boşlukla katlar; her parça ≤ 75 bayt; UTF-8 bölünmez", () => {
    const long = "SUMMARY:" + "ğ".repeat(80);
    const folded = icsFold(long);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((p) => p.startsWith(" "))).toBe(true);
    expect(parts.map((p, i) => (i ? p.slice(1) : p)).join("")).toBe(long);
  });
});

describe("buildIcs", () => {
  it("tüm-gün etkinlik: DTEND ertesi gün, CRLF, kaçışlı alanlar", () => {
    const ics = buildIcs({ uid: "u1", title: "Ayşe & Mehmet, Düğün", date: "2031-06-10", location: "Boğaz; saray" }, NOW)!;
    expect(ics).toContain("DTSTART;VALUE=DATE:20310610");
    expect(ics).toContain("DTEND;VALUE=DATE:20310611");
    expect(ics).toContain("SUMMARY:Ayşe & Mehmet\\, Düğün");
    expect(ics).toContain("LOCATION:Boğaz\\; saray");
    expect(ics).toContain("DTSTAMP:20310102T030405Z");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
  });
  it("saatli etkinlik UTC'ye çevrilir", () => {
    const ics = buildIcs({ uid: "u2", title: "Keşif", start: "2031-06-10T10:00:00.000Z", end: "2031-06-10T11:00:00.000Z" }, NOW)!;
    expect(ics).toContain("DTSTART:20310610T100000Z");
    expect(ics).toContain("DTEND:20310610T110000Z");
  });
  it("çözümlenemeyen tarih/saat → null", () => {
    expect(buildIcs({ uid: "u", title: "x", date: "yarın" }, NOW)).toBeNull();
    expect(buildIcs({ uid: "u", title: "x", start: "bozuk" }, NOW)).toBeNull();
    expect(buildIcs({ uid: "u", title: "x" }, NOW)).toBeNull();
  });
});
