/**
 * Kitap bilgisi arama: Google Books (Türkçe kitaplarda daha iyi) + Open Library (yedek).
 * İkisi de API anahtarı gerektirmez.
 */
import type { BookDraft } from '../db/types';

export type LookupResult = Partial<BookDraft> & { title: string; source: 'google' | 'openlibrary' };

// İngilizce kategori -> uygulamadaki Türkçe tür önerisi
const CATEGORY_MAP: [RegExp, string][] = [
  [/(?:juvenile|children)/i, 'Çocuk'],
  [/(?:young adult)/i, 'Gençlik'],
  [/(?:comics?|graphic novels?)/i, 'Çizgi Roman'],
  [/(?:science fiction)/i, 'Bilim Kurgu'],
  [/(?:fantasy)/i, 'Fantastik'],
  [/(?:mystery|detective|crime)/i, 'Polisiye'],
  [/(?:thriller|suspense)/i, 'Gerilim'],
  [/(?:horror)/i, 'Korku'],
  [/(?:historical fiction)/i, 'Tarihi Roman'],
  [/(?:fiction|novels?)/i, 'Roman'],
  [/(?:short stor(?:y|ies))/i, 'Öykü'],
  [/(?:poetry)/i, 'Şiir'],
  [/(?:essays?)/i, 'Deneme'],
  [/(?:biography|autobiography)/i, 'Biyografi'],
  [/(?:memoir)/i, 'Anı'],
  [/(?:history)/i, 'Tarih'],
  [/(?:philosophy)/i, 'Felsefe'],
  [/(?:psychology)/i, 'Psikoloji'],
  [/(?:social science|sociology)/i, 'Sosyoloji'],
  [/(?:political)/i, 'Siyaset'],
  [/(?:business|economics)/i, 'Ekonomi'],
  [/(?:religion)/i, 'Din'],
  [/(?:self-help)/i, 'Kişisel Gelişim'],
  [/(?:art|music|photography)/i, 'Sanat'],
  [/(?:science|mathematics|nature)/i, 'Bilim'],
];

export function mapCategories(categories: string[] | undefined, known: string[]): string[] {
  if (!categories?.length) return [];
  const out = new Set<string>();
  for (const c of categories) {
    const direct = known.find((k) => k.toLocaleLowerCase('tr') === c.toLocaleLowerCase('tr'));
    if (direct) { out.add(direct); continue; }
    // Kelime başında eşleşsin: "art" -> "party"/"martial" ile eşleşmesin
    const hit = CATEGORY_MAP.find(([re]) => new RegExp(`\\b${re.source}\\b`, 'i').test(c));
    if (hit && known.includes(hit[1])) out.add(hit[1]);
    if (out.size >= 3) break;
  }
  return [...out];
}

const year = (d?: string) => {
  const m = d?.match(/\d{4}/);
  return m ? Number(m[0]) : undefined;
};
const https = (u?: string) => u?.replace(/^http:/, 'https:');

// ---------- Google Books ----------

interface GVolume {
  volumeInfo: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    pageCount?: number;
    categories?: string[];
    description?: string;
    industryIdentifiers?: { type: string; identifier: string }[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  };
}

function fromGoogle(v: GVolume, known: string[]): LookupResult | null {
  const i = v.volumeInfo;
  if (!i?.title) return null;
  const ids = i.industryIdentifiers ?? [];
  const isbn = ids.find((x) => x.type === 'ISBN_13')?.identifier ?? ids.find((x) => x.type === 'ISBN_10')?.identifier;
  return {
    source: 'google',
    title: i.subtitle ? `${i.title}: ${i.subtitle}` : i.title,
    authors: i.authors ?? [],
    publisher: i.publisher,
    publishedYear: year(i.publishedDate),
    pageCount: i.pageCount || undefined,
    genres: mapCategories(i.categories, known),
    description: i.description,
    isbn,
    coverUrl: https(i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail),
  };
}

async function googleSearch(q: string, known: string[], max = 15): Promise<LookupResult[]> {
  // Kendi anahtarın varsa .env -> VITE_GOOGLE_BOOKS_API_KEY (anahtarsız ortak kota sık doluyor)
  const key = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY as string | undefined;
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${max}&printType=books${key ? `&key=${key}` : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google Books ${res.status}`);
  const data = (await res.json()) as { items?: GVolume[] };
  return (data.items ?? []).map((v) => fromGoogle(v, known)).filter((x): x is LookupResult => !!x);
}

// ---------- Open Library ----------

async function openLibraryByIsbn(isbn: string, known: string[]): Promise<LookupResult | null> {
  const res = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
  if (!res.ok) return null;
  const data = await res.json();
  const b = data[`ISBN:${isbn}`];
  if (!b?.title) return null;
  return {
    source: 'openlibrary',
    title: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title,
    authors: (b.authors ?? []).map((a: { name: string }) => a.name),
    publisher: b.publishers?.[0]?.name,
    publishedYear: year(b.publish_date),
    pageCount: b.number_of_pages,
    genres: mapCategories((b.subjects ?? []).slice(0, 4).map((s: { name: string }) => s.name), known),
    isbn,
    coverUrl: b.cover?.medium ?? b.cover?.large,
  };
}

interface OLDoc {
  title: string;
  author_name?: string[];
  publisher?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  isbn?: string[];
  cover_i?: number;
  subject?: string[];
}

async function openLibrarySearch(q: string, known: string[]): Promise<LookupResult[]> {
  const res = await fetch(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=15&fields=title,author_name,publisher,first_publish_year,number_of_pages_median,isbn,cover_i,subject`,
  );
  if (!res.ok) return [];
  const data = (await res.json()) as { docs: OLDoc[] };
  return data.docs.map((d) => ({
    source: 'openlibrary' as const,
    title: d.title,
    authors: d.author_name ?? [],
    publisher: d.publisher?.[0],
    publishedYear: d.first_publish_year,
    pageCount: d.number_of_pages_median,
    isbn: d.isbn?.find((x) => x.length === 13) ?? d.isbn?.[0],
    genres: mapCategories(d.subject?.slice(0, 4), known),
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
  }));
}

// ---------- Dışa açık fonksiyonlar ----------

/** ISBN ile tek kitap bul. İki kaynağı birleştirir (boş alanları tamamlar). */
export async function lookupByIsbn(rawIsbn: string, known: string[]): Promise<LookupResult | null> {
  const isbn = rawIsbn.replace(/[^0-9Xx]/g, '');
  if (!isbn) return null;
  const [g, o] = await Promise.allSettled([
    googleSearch(`isbn:${isbn}`, known, 1).then((r) => r[0] ?? null),
    openLibraryByIsbn(isbn, known),
  ]);
  const gr = g.status === 'fulfilled' ? g.value : null;
  const or = o.status === 'fulfilled' ? o.value : null;
  if (!gr && !or) return null;
  const base = (gr ?? or)!;
  const other = gr && or ? or : null;
  const merged: LookupResult = { ...base, isbn };
  if (other) {
    for (const k of ['publisher', 'publishedYear', 'pageCount', 'coverUrl'] as const) {
      if (!merged[k]) (merged as Record<string, unknown>)[k] = other[k];
    }
    if (!merged.authors?.length) merged.authors = other.authors;
    if (!merged.genres?.length) merged.genres = other.genres;
  }
  if (!merged.coverUrl) merged.coverUrl = `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
  return merged;
}

/** Başlık / yazar ile arama. */
export async function searchBooks(query: string, known: string[]): Promise<LookupResult[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const g = await googleSearch(q, known);
    if (g.length) return g;
  } catch {
    /* Google başarısızsa Open Library'ye düş */
  }
  return openLibrarySearch(q, known);
}
