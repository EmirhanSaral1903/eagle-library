import type { Book } from '../db/types';

const norm = (s = '') =>
  s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Alt başlığı at: "Sapiens: Hayvanlardan Tanrılara" -> "sapiens" */
const mainTitle = (t: string) => norm(t.split(/[:\-–(]/)[0]);
const lastName = (a: string) => norm(a).split(' ').pop() ?? '';

/**
 * Kütüphanede aynı kitap var mı? ISBN eşleşmesi kesin; yoksa ana başlık aynı olmalı
 * ve (iki tarafta da yazar varsa) en az bir yazarın soyadı ortak olmalı.
 */
export function findDuplicate(books: Book[], cand: { title: string; authors?: string[]; isbn?: string }, ignoreId?: string): Book | undefined {
  const isbn = cand.isbn?.replace(/[^0-9Xx]/g, '');
  const pool = books.filter((b) => b.id !== ignoreId);
  if (isbn) {
    const hit = pool.find((b) => b.isbn === isbn);
    if (hit) return hit;
  }
  const t = mainTitle(cand.title);
  if (!t) return undefined;
  const names = (cand.authors ?? []).map(lastName).filter(Boolean);
  return pool.find((b) => {
    if (mainTitle(b.title) !== t) return false;
    if (!names.length || !b.authors.length) return true;
    return b.authors.some((a) => names.includes(lastName(a)));
  });
}
