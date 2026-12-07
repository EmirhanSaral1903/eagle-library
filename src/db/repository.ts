/**
 * Uygulamanın veriye eriştiği TEK yer. Sayfalar Dexie'yi doğrudan değil
 * bu fonksiyonları kullanır; ileride bulut senkronu eklenirken yalnızca
 * bu dosya değişecek.
 */
import { db } from './db';
import type { Book, BookDraft, Genre, Priority, Quote, ReadingLog, ReadingNote, ReadingStatus, Series, Setting, WishItem } from './types';

const now = () => new Date().toISOString();

function clean(draft: BookDraft): BookDraft {
  const trimList = (l: string[]) => [...new Set(l.map((s) => s.trim()).filter(Boolean))];
  return {
    ...draft,
    title: draft.title.trim(),
    authors: trimList(draft.authors),
    genres: trimList(draft.genres),
    tags: draft.tags?.length ? trimList(draft.tags) : undefined,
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

/** Kitabı ve ona ait alıntıları ve okuma kayıtlarını siler. */
export async function deleteBook(id: string): Promise<void> {
  await deleteBooks([id]);
}

/** Birden çok kitabı (alıntı ve okuma kayıtlarıyla birlikte) siler. */
export async function deleteBooks(ids: string[]): Promise<void> {
  await db.transaction('rw', [db.books, db.quotes, db.readingLogs, db.readingNotes], async () => {
    await db.quotes.where('bookId').anyOf(ids).delete();
    await db.readingNotes.where('bookId').anyOf(ids).delete();
    await db.readingLogs.where('bookId').anyOf(ids).delete();
    await db.books.bulkDelete(ids);
  });
}

/** Toplu düzenleme: seçili kitapların her birine aynı değişikliği uygular. */
export async function bulkModify(ids: string[], change: (b: Book) => Partial<Book>): Promise<void> {
  const t = now();
  await db.transaction('rw', db.books, async () => {
    const books = (await db.books.bulkGet(ids)).filter((b): b is Book => !!b);
    await db.books.bulkPut(books.map((b) => ({ ...b, ...change(b), updatedAt: t })));
  });
}

/** Seçili kitapların durumunu değiştirir; tarihleri durumla tutarlı tutar. */
export function bulkSetStatus(ids: string[], status: ReadingStatus) {
  const day = today();
  return bulkModify(ids, (b) => ({
    status,
    startedAt: status !== 'unread' ? b.startedAt ?? day : b.startedAt,
    finishedAt: status === 'read' ? b.finishedAt ?? day : undefined,
    queuePos: status === 'unread' ? b.queuePos : undefined,
  }));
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

// ---- Okuma takibi ----

/** Yerel saat diliminde bugünün tarihi (YYYY-MM-DD). */
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const listReadingLogs = () => db.readingLogs.toArray();
export const logsForBook = (bookId: string) => db.readingLogs.where('bookId').equals(bookId).toArray();

/** Okumaya başla: durum "Okuyorum", başlama tarihi bugün, okuma sırasından çıkar. */
export async function startReading(id: string): Promise<void> {
  const b = await db.books.get(id);
  if (!b) return;
  await db.books.put({ ...b, status: 'reading', startedAt: b.startedAt ?? today(), finishedAt: undefined, queuePos: undefined, updatedAt: now() });
}

/**
 * Kalınan sayfayı kaydeder. İleri gidildiyse aradaki sayfalar bugünün okuması olarak
 * günlüğe yazılır. Kitap "Okunacak" ise "Okuyorum"a geçer.
 */
export async function setProgress(id: string, page: number): Promise<void> {
  const b = await db.books.get(id);
  if (!b) return;
  const p = Math.max(0, Math.round(b.pageCount ? Math.min(page, b.pageCount) : page));
  const delta = p - (b.currentPage ?? 0);
  await db.transaction('rw', db.books, db.readingLogs, async () => {
    if (delta > 0) {
      await db.readingLogs.add({ id: crypto.randomUUID(), bookId: id, date: today(), pages: delta, toPage: p, createdAt: now() });
    }
    await db.books.put({
      ...b,
      currentPage: p,
      status: b.status === 'unread' ? 'reading' : b.status,
      startedAt: b.startedAt ?? today(),
      queuePos: undefined,
      updatedAt: now(),
    });
  });
}

/** Kitabı bitir: kalan sayfalar bugüne yazılır, durum "Okudum". */
export async function finishBook(id: string): Promise<void> {
  const b = await db.books.get(id);
  if (!b) return;
  if (b.pageCount && (b.currentPage ?? 0) < b.pageCount) await setProgress(id, b.pageCount);
  const fresh = (await db.books.get(id))!;
  await db.books.put({ ...fresh, status: 'read', startedAt: fresh.startedAt ?? today(), finishedAt: today(), queuePos: undefined, updatedAt: now() });
}

// ---- Okuma notları ----

export const notesForBook = (bookId: string) => db.readingNotes.where('bookId').equals(bookId).sortBy('createdAt');
export const deleteNote = (id: string) => db.readingNotes.delete(id);

export async function addNote(bookId: string, text: string, page?: number): Promise<void> {
  const t = text.trim();
  if (!t) return;
  await db.readingNotes.add({ id: crypto.randomUUID(), bookId, text: t, page, createdAt: now() });
}

export async function updateNote(id: string, text: string, page?: number): Promise<void> {
  await db.readingNotes.update(id, { text: text.trim(), page });
}

// ---- Okuma sırası ----

/** Okuma sırasındaki kitaplar, sıraya göre. */
export async function listQueue(): Promise<Book[]> {
  const all = await db.books.filter((b) => b.queuePos != null).toArray();
  return all.sort((a, b) => a.queuePos! - b.queuePos!);
}

export async function addToQueue(ids: string[]): Promise<void> {
  const q = await listQueue();
  let pos = q.length ? q[q.length - 1].queuePos! + 1 : 1;
  const inQueue = new Set(q.map((b) => b.id));
  const add = ids.filter((id) => !inQueue.has(id));
  const posById = new Map(add.map((id) => [id, pos++]));
  await bulkModify(add, (b) => ({ queuePos: posById.get(b.id) }));
}

export const removeFromQueue = (id: string) => db.books.update(id, { queuePos: undefined });

/** Sıradaki kitabı bir yukarı (-1) ya da aşağı (+1) taşır. */
export async function moveInQueue(id: string, dir: -1 | 1): Promise<void> {
  const q = await listQueue();
  const i = q.findIndex((b) => b.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= q.length) return;
  [q[i], q[j]] = [q[j], q[i]];
  await db.transaction('rw', db.books, async () => {
    for (const [k, b] of q.entries()) await db.books.update(b.id, { queuePos: k + 1 });
  });
}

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
  readingLogs?: ReadingLog[];
  readingNotes?: ReadingNote[];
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
    readingLogs: await db.readingLogs.toArray(),
    readingNotes: await db.readingNotes.toArray(),
  };
}

/** Yedeği birleştirerek içe aktarır (aynı id'li kayıtların üzerine yazar). */
export async function importAll(data: BackupFile): Promise<number> {
  if (data?.app !== 'eagle-library' || !Array.isArray(data.books)) {
    throw new Error('Geçersiz yedek dosyası');
  }
  await db.transaction('rw', [db.books, db.genres, db.settings, db.wishlist, db.series, db.quotes, db.readingLogs, db.readingNotes], async () => {
    await db.books.bulkPut(data.books);
    for (const g of data.genres ?? []) await addGenre(g.name);
    if (data.settings?.length) await db.settings.bulkPut(data.settings);
    if (data.wishlist?.length) await db.wishlist.bulkPut(data.wishlist);
    if (data.series?.length) await db.series.bulkPut(data.series);
    if (data.quotes?.length) await db.quotes.bulkPut(data.quotes);
    if (data.readingLogs?.length) await db.readingLogs.bulkPut(data.readingLogs);
    if (data.readingNotes?.length) await db.readingNotes.bulkPut(data.readingNotes);
  });
  return data.books.length;
}

export async function clearAll(): Promise<void> {
  await db.books.clear();
}
