/** İstatistik sayfası için saf hesaplama fonksiyonları (UI'dan bağımsız). */
import type { Book } from '../db/types';

export interface Row { name: string; value: number }

const DAY = 86_400_000;

/** Okuma süresi (gün). Aynı gün bitirilen = 1 gün. Tarih eksik/tutarsızsa undefined. */
export function readingDays(b: Book): number | undefined {
  if (b.status !== 'read' || !b.startedAt || !b.finishedAt) return undefined;
  const d = Math.round((Date.parse(b.finishedAt) - Date.parse(b.startedAt)) / DAY) + 1;
  return d >= 1 ? d : undefined;
}

export interface BookRecord {
  label: string;
  book: Book;
  value: string;
}

const pick = <T,>(list: T[], score: (x: T) => number | undefined, dir: 'max' | 'min'): T | undefined => {
  let best: T | undefined;
  let bestScore = 0;
  for (const x of list) {
    const s = score(x);
    if (s == null) continue;
    if (best === undefined || (dir === 'max' ? s > bestScore : s < bestScore)) {
      best = x;
      bestScore = s;
    }
  }
  return best;
};

const money = (n: number) => n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 });

/** Kitap rekorları. Verisi olmayan rekorlar listede yer almaz. */
export function bookRecords(books: Book[]): BookRecord[] {
  const out: BookRecord[] = [];
  const add = (label: string, book: Book | undefined, value: (b: Book) => string) => {
    if (book) out.push({ label, book, value: value(book) });
  };
  const withPages = books.filter((b) => b.pageCount);

  add('En uzun kitap', pick(withPages, (b) => b.pageCount, 'max'), (b) => `${b.pageCount} sayfa`);
  if (withPages.length > 1) add('En kısa kitap', pick(withPages, (b) => b.pageCount, 'min'), (b) => `${b.pageCount} sayfa`);
  add('En eski baskı', pick(books, (b) => b.publishedYear, 'min'), (b) => String(b.publishedYear));
  if (new Set(books.map((b) => b.publishedYear).filter(Boolean)).size > 1)
    add('En yeni baskı', pick(books, (b) => b.publishedYear, 'max'), (b) => String(b.publishedYear));
  const timed = books.filter((b) => readingDays(b) != null);
  add('En hızlı bitirilen', pick(timed, readingDays, 'min'), (b) => `${readingDays(b)} gün`);
  if (timed.length > 1) add('En uzun sürede bitirilen', pick(timed, readingDays, 'max'), (b) => `${readingDays(b)} gün`);
  add(
    'En hızlı okunan (sayfa/gün)',
    pick(books, (b) => (b.pageCount && readingDays(b) ? b.pageCount / readingDays(b)! : undefined), 'max'),
    (b) => `${Math.round(b.pageCount! / readingDays(b)!)} sayfa/gün`,
  );
  add('En pahalı kitap', pick(books, (b) => b.purchasePrice || undefined, 'max'), (b) => money(b.purchasePrice!));
  add('En son bitirilen', pick(books, (b) => (b.status === 'read' && b.finishedAt ? Date.parse(b.finishedAt) : undefined), 'max'), (b) =>
    new Date(b.finishedAt!).toLocaleDateString('tr-TR'),
  );

  return out;
}

export function avgReadingDays(books: Book[]): number | undefined {
  const d = books.map(readingDays).filter((x): x is number => x != null);
  return d.length ? d.reduce((a, b) => a + b, 0) / d.length : undefined;
}

/** En yüksek puanlı kitaplar (eşitlikte son bitirilen önde) */
export function topRated(books: Book[], n = 5): Book[] {
  return books
    .filter((b) => b.rating)
    .sort((a, b) => b.rating! - a.rating! || (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
    .slice(0, n);
}

/** Bir anahtara göre ortalama puan; en az `minCount` puanlı kitabı olan gruplar. */
export function avgRatingBy(books: Book[], key: (b: Book) => string[], minCount = 1, limit = 10): (Row & { count: number })[] {
  const m = new Map<string, { sum: number; count: number }>();
  for (const b of books) {
    if (!b.rating) continue;
    for (const k of key(b)) {
      const e = m.get(k) ?? { sum: 0, count: 0 };
      e.sum += b.rating;
      e.count++;
      m.set(k, e);
    }
  }
  return [...m.entries()]
    .filter(([, e]) => e.count >= minCount)
    .map(([name, e]) => ({ name, value: Math.round((e.sum / e.count) * 10) / 10, count: e.count }))
    .sort((a, b) => b.value - a.value || b.count - a.count || a.name.localeCompare(b.name, 'tr'))
    .slice(0, limit);
}

/** Bir anahtara göre toplam harcama (₺), büyükten küçüğe. */
export function spendBy(books: Book[], key: (b: Book) => string | string[] | undefined, limit = 10): Row[] {
  const m = new Map<string, number>();
  for (const b of books) {
    if (!b.purchasePrice) continue;
    const k = key(b);
    const keys = Array.isArray(k) ? k.slice(0, 1) : k ? [k] : []; // çok türlü kitabın fiyatı yalnızca ilk türe yazılır
    for (const x of keys) m.set(x, (m.get(x) ?? 0) + b.purchasePrice);
  }
  return [...m.entries()]
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}
