import Dexie, { type EntityTable } from 'dexie';
import { DEFAULT_GENRES, type Book, type Genre, type Quote, type ReadingLog, type ReadingNote, type Series, type Setting, type WishItem } from './types';

class LibraryDB extends Dexie {
  books!: EntityTable<Book, 'id'>;
  genres!: EntityTable<Genre, 'id'>;
  settings!: EntityTable<Setting, 'key'>;
  wishlist!: EntityTable<WishItem, 'id'>;
  series!: EntityTable<Series, 'id'>;
  quotes!: EntityTable<Quote, 'id'>;
  readingLogs!: EntityTable<ReadingLog, 'id'>;
  readingNotes!: EntityTable<ReadingNote, 'id'>;

  constructor() {
    super('eagle-library');
    this.version(1).stores({
      // *authors / *genres -> çoklu indeks (yazar/tür ile filtreleme)
      books: 'id, title, *authors, *genres, status, isbn, createdAt, purchaseDate',
      genres: 'id, &name',
    });
    // v2: uygulama ayarları (okuma hedefi vb.) — yedeğe dahil olsun diye DB'de
    this.version(2).stores({ settings: 'key' });
    // v3: istek listesi, seriler, alıntılar; kitaplarda seri indeksi
    this.version(3).stores({
      books: 'id, title, *authors, *genres, status, isbn, createdAt, purchaseDate, seriesId',
      wishlist: 'id, isbn, priority, createdAt, seriesId',
      series: 'id, name',
      quotes: 'id, bookId, createdAt',
    });
    // v4: okuma günlüğü (sayfa takibi, seri/streak istatistikleri)
    this.version(4).stores({ readingLogs: 'id, bookId, date' });
    // v5: okurken alınan notlar
    this.version(5).stores({ readingNotes: 'id, bookId, createdAt' });
    this.on('populate', (tx) => {
      tx.table('genres').bulkAdd(DEFAULT_GENRES.map((name) => ({ id: crypto.randomUUID(), name })));
    });
  }
}

export const db = new LibraryDB();
