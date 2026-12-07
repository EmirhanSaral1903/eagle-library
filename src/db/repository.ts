/**
 * Uygulamanın veriye eriştiği TEK yer. Sayfalar Dexie'yi doğrudan değil
 * bu fonksiyonları kullanır; ileride bulut senkronu eklenirken yalnızca
 * bu dosya değişecek.
 */
import { db } from './db';
import type { Book, BookDraft, Genre, Priority, Quote, Series, Setting, WishItem } from './types';

const now = () => new Date().toISOString();

function clean(draft: BookDraft): BookDraft {
  const trimList = (l: string[]) => [...new Set(l.map((s) => s.trim()).filter(Boolean))];
  return {
    ...draft,
    title: draft.title.trim(),
    authors: trimList(draft.authors),
    genres: trimList(draft.genres),
    isbn: draft.isbn?.replace(/[^0-9Xx]/g, '') || undefined,
  };
}

export async function addBook(draft: BookDraft): Promise<string> {
  const id = crypto.randomUUID();
  const t = now();
  await db.books.add({ ...clean(draft), id, createdAt: t, updatedAt: t });
  return id;
}

export async function updateBook(id: string, draft: BookDraft): Promise<void> {
  const existing = await db.books.get(id);
  if (!existing) throw new Error('Kitap bulunamadı');
  await db.books.put({ ...clean(draft), id, createdAt: existing.createdAt, updatedAt: now() });
}

/** Kitabı ve ona ait alıntıları siler. */
export async function deleteBook(id: string): Promise<void> {
  await db.transaction('rw', db.books, db.quotes, async () => {
    await db.quotes.where('bookId').equals(id).delete();
    await db.books.delete(id);
  });
}
export const getBook = (id: string) => db.books.get(id);
export const listBooks = () => db.books.toArray();

export async function findByIsbn(isbn: string): Promise<Book | undefined> {
  const clean = isbn.replace(/[^0-9Xx]/g, '');
  return clean ? db.books.where('isbn').equals(clean).first() : undefined;
}

export const listGenres = () => db.genres.orderBy('name').toArray();

export async function addGenre(name: string): Promise<void> {
  const n = name.trim();
  if (!n) return;
  const exists = await db.genres.where('name').equalsIgnoreCase(n).first();
  if (!exists) await db.genres.add({ id: crypto.randomUUID(), name: n });
}

export async function deleteGenre(id: string): Promise<void> {
  await db.genres.delete(id);
}

export async function renameGenre(id: string, newName: string): Promise<void> {
  const g = await db.genres.get(id);
  const n = newName.trim();
  if (!g || !n || g.name === n) return;
  await db.transaction('rw', db.books, db.genres, async () => {
    await db.genres.update(id, { name: n });
    const books = await db.books.where('genres').equals(g.name).toArray();
    for (const b of books) {
      await db.books.update(b.id, { genres: b.genres.map((x) => (x === g.name ? n : x)) });
    }
  });
}

// ---- İstek listesi ----

export type WishDraft = Omit<WishItem, 'id' | 'createdAt'>;

export const listWishes = () => db.wishlist.toArray();
export const getWish = (id: string) => db.wishlist.get(id);
export const deleteWish = (id: string) => db.wishlist.delete(id);
export const setWishPriority = (id: string, priority: Priority) => db.wishlist.update(id, { priority });

export async function addWish(d: WishDraft): Promise<string> {
  const id = crypto.randomUUID();
  await db.wishlist.add({
    ...d,
    title: d.title.trim(),
    authors: d.authors.map((a) => a.trim()).filter(Boolean),
    isbn: d.isbn?.replace(/[^0-9Xx]/g, '') || undefined,
    id,
    createdAt: now(),
  });
  return id;
}

export async function findWishByIsbn(isbn: string): Promise<WishItem | undefined> {
  const c = isbn.replace(/[^0-9Xx]/g, '');
  return c ? db.wishlist.where('isbn').equals(c).first() : undefined;
}

// ---- Seriler ----

export const listSeries = () => db.series.toArray();
export const getSeries = (id: string) => db.series.get(id);
export const booksInSeries = (id: string) => db.books.where('seriesId').equals(id).toArray();
export const wishesInSeries = (id: string) => db.wishlist.where('seriesId').equals(id).toArray();

/** Aynı adda seri varsa onu döndürür, yoksa oluşturur. */
export async function ensureSeries(name: string, total?: number): Promise<string> {
  const n = name.trim();
  const existing = (await db.series.toArray()).find((s) => s.name.toLocaleLowerCase('tr') === n.toLocaleLowerCase('tr'));
  if (existing) return existing.id;
  const id = crypto.randomUUID();
  await db.series.add({ id, name: n, total, createdAt: now() });
  return id;
}

export async function updateSeries(id: string, patch: Partial<Pick<Series, 'name' | 'total'>>): Promise<void> {
  await db.series.update(id, patch);
}

/** Seriyi siler; kitaplar ve istekler kalır, yalnızca seri bağlantıları kaldırılır. */
export async function deleteSeries(id: string): Promise<void> {
  await db.transaction('rw', db.series, db.books, db.wishlist, async () => {
    await db.books.where('seriesId').equals(id).modify((b) => { delete b.seriesId; delete b.seriesIndex; });
    await db.wishlist.where('seriesId').equals(id).modify((w) => { delete w.seriesId; delete w.seriesIndex; });
    await db.series.delete(id);
  });
}

// ---- Alıntılar ----

export type QuoteDraft = Omit<Quote, 'id' | 'createdAt'>;

export const listQuotes = () => db.quotes.orderBy('createdAt').reverse().toArray();
export const quotesForBook = (bookId: string) => db.quotes.where('bookId').equals(bookId).toArray();
export const deleteQuote = (id: string) => db.quotes.delete(id);

export async function addQuote(d: QuoteDraft): Promise<string> {
  const id = crypto.randomUUID();
  await db.quotes.add({ ...d, text: d.text?.trim() || undefined, comment: d.comment?.trim() || undefined, id, createdAt: now() });
  return id;
}

export async function updateQuote(id: string, d: QuoteDraft): Promise<void> {
  await db.quotes.update(id, { ...d, text: d.text?.trim() || undefined, comment: d.comment?.trim() || undefined });
}

// ---- Ayarlar ----

export async function getSetting<T>(key: string): Promise<T | undefined> {
  return (await db.settings.get(key))?.value as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  if (value === undefined || value === null || value === '') await db.settings.delete(key);
  else await db.settings.put({ key, value });
}

export const goalKey = (year: number | string) => `goal:${year}`;

// ---- Yedekleme ----

export interface BackupFile {
  app: 'eagle-library';
  version: 1;
  exportedAt: string;
  books: Book[];
  genres: Genre[];
  settings?: Setting[];
  wishlist?: WishItem[];
  series?: Series[];
  quotes?: Quote[];
}

export async function exportAll(): Promise<BackupFile> {
  return {
    app: 'eagle-library',
    version: 1,
    exportedAt: now(),
    books: await db.books.toArray(),
    genres: await db.genres.toArray(),
    settings: await db.settings.toArray(),
    wishlist: await db.wishlist.toArray(),
    series: await db.series.toArray(),
    quotes: await db.quotes.toArray(),
  };
}

/** Yedeği birleştirerek içe aktarır (aynı id'li kayıtların üzerine yazar). */
export async function importAll(data: BackupFile): Promise<number> {
  if (data?.app !== 'eagle-library' || !Array.isArray(data.books)) {
    throw new Error('Geçersiz yedek dosyası');
  }
  await db.transaction('rw', [db.books, db.genres, db.settings, db.wishlist, db.series, db.quotes], async () => {
    await db.books.bulkPut(data.books);
    for (const g of data.genres ?? []) await addGenre(g.name);
    if (data.settings?.length) await db.settings.bulkPut(data.settings);
    if (data.wishlist?.length) await db.wishlist.bulkPut(data.wishlist);
    if (data.series?.length) await db.series.bulkPut(data.series);
    if (data.quotes?.length) await db.quotes.bulkPut(data.quotes);
  });
  return data.books.length;
}

export async function clearAll(): Promise<void> {
  await db.books.clear();
}
