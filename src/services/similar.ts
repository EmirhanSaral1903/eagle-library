import type { Book } from '../db/types';

/** Çok geniş türler: eşleşmeleri daha az anlam taşır */
const BROAD = new Set(['Roman', 'Klasik', 'Dünya Edebiyatı', 'Türk Edebiyatı', 'Öykü']);

/**
 * Bir kitaba benzeyen okunmamış kitaplar: aynı yazar en güçlü sinyal,
 * sonra aynı seri, ortak tür ve ortak etiketler.
 */
export function similarBooks(book: Book, all: Book[], limit = 6): { book: Book; reason: string }[] {
  const scored: { book: Book; score: number; reason: string }[] = [];
  for (const b of all) {
    if (b.id === book.id || b.status !== 'unread') continue;
    // Aynı kitabın ikinci kopyası önerilmesin
    if (b.title.toLocaleLowerCase('tr') === book.title.toLocaleLowerCase('tr')) continue;
    let score = 0;
    let reason = '';
    const sameAuthor = b.authors.find((a) => book.authors.includes(a));
    if (sameAuthor) { score += 5; reason = sameAuthor; }
    if (book.seriesId && b.seriesId === book.seriesId) { score += 4; reason ||= 'Aynı seri'; }
    const shared = b.genres.filter((g) => book.genres.includes(g));
    for (const g of shared) score += BROAD.has(g) ? 0.5 : 2;
    const tags = (b.tags ?? []).filter((t) => book.tags?.includes(t));
    score += tags.length;
    if (!reason && shared.length) reason = shared.find((g) => !BROAD.has(g)) ?? shared[0];
    if (score >= 2) scored.push({ book: b, score, reason });
  }
  return scored
    .sort((a, b) => b.score - a.score || (b.book.rating ?? 0) - (a.book.rating ?? 0) || a.book.title.localeCompare(b.book.title, 'tr'))
    .slice(0, limit)
    .map(({ book, reason }) => ({ book, reason }));
}
