// Moola Event faz-mac-pro-26 — TEKLİF kalemleri (saf; I/O yok, "use client" DEĞİL).
//
// Fişlerin kalemi (`lib/line-items.ts`, `ReceiptLineItem`) BAŞKA bir kavramdır; teklifin grup /
// bölüm / detay / birim fiyat / adet alanları fişe taşınmasın diye ayrı modül. Bu dosya yalnız
// MÜŞTERİYE GÖRÜNEN alanları taşır: iç maliyet ve tedarikçi bilgisi bilerek burada YOK — o veri
// `event_suppliers`'ta yaşar (teklif gönderildikten sonra da güncellenebilsin, portala yapısal
// olarak sızamasın diye). Eski kayıtlar ({description, amount}) aynen okunur.

export const MAX_PROPOSAL_ITEMS = 300;
/** DB'ye yazılacak kalem JSON'unun sert üst sınırı. Alan sınırları aşağıda yapıldığı için en kötü
 *  durum bunun altında kalır (testle sabit); JSON ASLA ortadan kesilmez (kesilen JSON bozuk kayıt). */
export const MAX_PROPOSAL_JSON_CHARS = 600_000;

const LIMITS = { description: 200, detail: 800, group: 120, section: 120, id: 40 } as const;
const MAX_MONEY = 1_000_000_000;
const MAX_QTY = 1_000_000;

export interface ProposalLineItem {
  /** Kararlı satır kimliği — tedarikçi maliyeti bu satıra bağlanır (event_suppliers.line_ref). */
  id: string;
  /** Ürün / hizmet adı (eski kayıtlarda tek metin alanı; geriye uyum için adı korundu). */
  description: string;
  /** Satır toplamı = birim fiyat × adet. Sunucuda YENİDEN hesaplanır (istemciye güvenilmez). */
  amount: number;
  /** Üst başlık (örn. "Dekorasyon") ve bölüm (örn. "Giriş alanı dekorasyonu"). */
  group: string;
  section: string;
  /** Çok satırlı açıklama. */
  detail: string;
  unit_price: number;
  qty: number;
  vat_rate?: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const finite = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const clean = (v: unknown, max: number): string => String(v ?? "").replace(/\u0000/g, "").trim().slice(0, max);

/** Kimlik üretimi: istemci ve sunucu aynı biçimi kullanır (kısa, URL-güvenli). */
export function newLineId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 12);
  return Math.random().toString(36).slice(2, 14).padEnd(12, "0");
}

/** Ham değeri kanonik kaleme çevirir. Negatif/NaN/∞ → 0; tutar yeniden hesaplanır. */
export function normalizeProposalItem(raw: unknown, index = 0): ProposalLineItem | null {
  if (!raw || typeof raw !== "object") return null;
  const x = raw as Record<string, unknown>;
  const description = clean(x.description ?? x.title, LIMITS.description);
  const detail = clean(x.detail, LIMITS.detail);
  const hasUnit = x.unit_price !== undefined && x.unit_price !== null && x.unit_price !== "";
  const hasQty = x.qty !== undefined && x.qty !== null && x.qty !== "";
  // Eski kayıt ({description, amount}): birim fiyat = tutar, adet = 1.
  const legacy = !hasUnit && !hasQty;
  const qty = legacy ? 1 : Math.min(MAX_QTY, Math.max(0, round2(hasQty ? finite(x.qty) : 1)));
  const unit = legacy
    ? Math.min(MAX_MONEY, Math.max(0, round2(finite(x.amount))))
    : Math.min(MAX_MONEY, Math.max(0, round2(finite(x.unit_price))));
  if (!description && !detail) return null;
  const item: ProposalLineItem = {
    id: clean(x.id, LIMITS.id) || `legacy-${index}`,
    description: description || detail.slice(0, LIMITS.description),
    amount: round2(unit * qty),
    group: clean(x.group, LIMITS.group),
    section: clean(x.section, LIMITS.section),
    detail,
    unit_price: unit,
    qty,
  };
  if (x.vat_rate !== undefined && x.vat_rate !== null && x.vat_rate !== "") item.vat_rate = Math.max(0, Math.min(100, finite(x.vat_rate)));
  return item;
}

/** DB'deki JSON'u güvenle parse eder (bozuk/eksik veriye dayanıklı; eski biçimi destekler). */
export function parseProposalItems(json: string | null | undefined): ProposalLineItem[] {
  if (!json) return [];
  try {
    const arr = JSON.parse(json);
    if (!Array.isArray(arr)) return [];
    const out: ProposalLineItem[] = [];
    arr.slice(0, MAX_PROPOSAL_ITEMS).forEach((raw, i) => {
      const it = normalizeProposalItem(raw, i);
      if (it) out.push(it);
    });
    return out;
  } catch {
    return [];
  }
}

/**
 * Kanonik JSON (depolama). Kimliksiz kalem `legacy-<sıra>` alır ve BU KİMLİK KORUNUR (benzersizse):
 * eski teklifin kalemine bağlanmış tedarikçi kaydı (`event_suppliers.line_ref`) düzenleme sonrası
 * kopmasın. Yalnız TEKRAR EDEN kimlik yenilenir.
 */
export function serializeProposalItems(items: readonly unknown[] | undefined | null): string {
  const seen = new Set<string>();
  const out: ProposalLineItem[] = [];
  (items ?? []).slice(0, MAX_PROPOSAL_ITEMS).forEach((raw, i) => {
    const it = normalizeProposalItem(raw, i);
    if (!it) return;
    if (seen.has(it.id)) it.id = newLineId();
    seen.add(it.id);
    out.push(it);
  });
  return JSON.stringify(out);
}

/** Teklif toplamı (kuruşa yuvarlı). */
export function proposalTotal(items: readonly ProposalLineItem[]): number {
  return round2((items ?? []).reduce((s, i) => s + finite(i.amount), 0));
}

/**
 * Müşteriye giden görünüm: yalnız beyaz liste alanlar. `ProposalLineItem` zaten iç veri
 * taşımaz; bu fonksiyon yine de sınırı AÇIKÇA çizer (ileride kalem tipine iç alan eklenirse
 * portala sızmasın).
 */
export type PublicProposalItem = Pick<ProposalLineItem, "description" | "amount" | "group" | "section" | "detail" | "unit_price" | "qty">;
export function toPublicItems(items: readonly ProposalLineItem[]): PublicProposalItem[] {
  return items.map((i) => ({
    description: i.description, amount: i.amount, group: i.group, section: i.section,
    detail: i.detail, unit_price: i.unit_price, qty: i.qty,
  }));
}

export interface ProposalSection<T = ProposalLineItem> { name: string; items: T[]; subtotal: number }
export interface ProposalGroupBlock<T = ProposalLineItem> { name: string; sections: ProposalSection<T>[]; subtotal: number }

/** Görüntüleme için: grup → bölüm → kalem. İlk görülme sırası korunur (kullanıcının sırası).
 *  Jenerik: panel kalemi (id'li) ve müşteri portalı kalemi (id'siz) aynı fonksiyonu kullanır. */
export function groupProposalItems<T extends { group: string; section: string; amount: number }>(items: readonly T[]): ProposalGroupBlock<T>[] {
  const groups: ProposalGroupBlock<T>[] = [];
  for (const it of items) {
    let g = groups.find((x) => x.name === it.group);
    if (!g) { g = { name: it.group, sections: [], subtotal: 0 }; groups.push(g); }
    let sec = g.sections.find((x) => x.name === it.section);
    if (!sec) { sec = { name: it.section, items: [], subtotal: 0 }; g.sections.push(sec); }
    sec.items.push(it);
    sec.subtotal = round2(sec.subtotal + it.amount);
    g.subtotal = round2(g.subtotal + it.amount);
  }
  return groups;
}
