export type ReadingStatus = 'unread' | 'reading' | 'read';

export const STATUS_LABELS: Record<ReadingStatus, string> = {
  unread: 'Okunacak',
  reading: 'Okuyorum',
  read: 'Okudum',
};

/**
 * Kimlikler UUID string — ileride buluta (Supabase/Firebase) taşırken
 * çakışma olmadan senkronize edilebilsin diye.
 */
export interface Book {
  id: string;
  title: string;
  authors: string[];
  genres: string[];
  tags?: string[]; // serbest etiketler: imzalı, hediye, favori…
  publisher?: string;
  pageCount?: number;
  publishedYear?: number;
  isbn?: string;
  coverUrl?: string; // URL ya da data: URL (yüklenen fotoğraf)
  description?: string;

  status: ReadingStatus;
  rating?: number; // 1-5
  review?: string; // okuduktan sonra yazılan kısa inceleme
  startedAt?: string; // YYYY-MM-DD
  finishedAt?: string;

  purchaseDate?: string;
  purchasePrice?: number;
  purchasePlace?: string;

  shelf?: string;
  notes?: string;

  seriesId?: string;
  seriesIndex?: number; // serideki sıra (1, 2, 3…)

  currentPage?: number; // okuma takibi: kalınan sayfa
  queuePos?: number; // okuma sırasındaki yeri (yoksa sırada değil)

  createdAt: string; // ISO
  updatedAt: string;
}

/** Okurken alınan kısa not / düşünce (alıntıdan farklı: kullanıcının kendi sözleri). */
export interface ReadingNote {
  id: string;
  bookId: string;
  text: string;
  page?: number;
  createdAt: string;
}

/** Okuma günlüğü: bir günde okunan sayfa (ilerleme kaydedildikçe eklenir). */
export interface ReadingLog {
  id: string;
  bookId: string;
  date: string; // YYYY-MM-DD (yerel gün)
  pages: number; // o kayıtta okunan sayfa sayısı
  toPage?: number; // kaydın ardından kalınan sayfa
  createdAt: string;
}

export type BookDraft = Omit<Book, 'id' | 'createdAt' | 'updatedAt'>;

// ---------- İstek listesi ----------

export type Priority = 'low' | 'medium' | 'high';
export const PRIORITY_LABELS: Record<Priority, string> = { high: 'Yüksek', medium: 'Orta', low: 'Düşük' };
export const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/** Almak istenen kitap. Kütüphaneden ayrı tablo — istatistiklere karışmaz. */
export interface WishItem {
  id: string;
  title: string;
  authors: string[];
  genres: string[];
  publisher?: string;
  pageCount?: number;
  publishedYear?: number;
  isbn?: string;
  coverUrl?: string;
  description?: string;
  priority: Priority;
  seriesId?: string;
  seriesIndex?: number;
  createdAt: string;
}

// ---------- Seriler ----------

export interface Series {
  id: string;
  name: string;
  total?: number; // serideki toplam kitap sayısı (eksikleri bulmak için)
  createdAt: string;
}

// ---------- Alıntılar ----------

export interface Quote {
  id: string;
  bookId: string;
  text?: string;
  imageData?: string; // sayfa fotoğrafı (data URL)
  page?: number;
  comment?: string;
  createdAt: string;
}

export interface Genre {
  id: string;
  name: string;
}

/** Anahtar-değer ayar kaydı. Örn. key "goal:2026" -> value 30 */
export interface Setting {
  key: string;
  value: unknown;
}

export const DEFAULT_GENRES = [
  'Roman',
  'Öykü',
  'Şiir',
  'Deneme',
  'Bilim Kurgu',
  'Fantastik',
  'Polisiye',
  'Gerilim',
  'Korku',
  'Tarih',
  'Tarihi Roman',
  'Biyografi',
  'Anı',
  'Felsefe',
  'Psikoloji',
  'Sosyoloji',
  'Siyaset',
  'Ekonomi',
  'Bilim',
  'Popüler Bilim',
  'Din',
  'Kişisel Gelişim',
  'Sanat',
  'Çocuk',
  'Gençlik',
  'Çizgi Roman',
  'Klasik',
  'Dünya Edebiyatı',
  'Türk Edebiyatı',
  'Ders / Akademik',
];

/** Etiket önerileri (kullanıcının kendi etiketleriyle birlikte gösterilir) */
export const SUGGESTED_TAGS = ['favori', 'imzalı', 'hediye', 'ilk baskı', 'tekrar okunacak', 'ödünç alındı'];

/** Kütüphanedeki tüm etiketler + öneriler, alfabetik */
export function allTags(books: Book[]): string[] {
  return [...new Set([...books.flatMap((b) => b.tags ?? []), ...SUGGESTED_TAGS])].sort((a, b) => a.localeCompare(b, 'tr'));
}

export function emptyDraft(): BookDraft {
  return { title: '', authors: [], genres: [], status: 'unread' };
}
