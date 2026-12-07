/**
 * Toplu içe aktarma dosyası üretir.
 *
 * Girdi : import/books.json  ->  [{ "title": "...", "author": "...", "genres": ["Roman"], "note": "..." }]
 * Çıktı : import/kutuphane-import-YYYY-MM-DD.json  (Ayarlar → Yedeği yükle ile içe aktarılır)
 *         import/onay-listesi.md                    (kontrol için okunabilir liste)
 *
 * Her kitap için Google Books (önce Türkçe baskılar), olmazsa Open Library'den
 * sayfa sayısı, yayınevi, basım yılı, ISBN ve kapak bilgisi aranır.
 *
 * Çalıştırma: node scripts/build-import.mjs [girdi.json]
 *
 * Google Books'un anahtarsız ortak kotası sık dolar. Kendi (ücretsiz) anahtarın varsa
 * proje kökündeki .env dosyasına VITE_GOOGLE_BOOKS_API_KEY=... olarak yaz; betik de onu kullanır.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const input = process.argv[2] ?? 'import/books.json';

async function readApiKey() {
  if (process.env.GOOGLE_BOOKS_API_KEY) return process.env.GOOGLE_BOOKS_API_KEY;
  try {
    const env = await readFile('.env', 'utf8');
    return env.match(/^VITE_GOOGLE_BOOKS_API_KEY=(.+)$/m)?.[1].trim();
  } catch {
    return undefined;
  }
}
const API_KEY = await readApiKey();
let googleDisabled = false; // günlük kota dolarsa bu çalıştırmada Google'ı atla
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s = '') =>
  s
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // aksan işaretlerini at (ü -> u)
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Başlıklar birbirini içeriyorsa ya da kelimelerin çoğu ortaksa eşleşmiş say. */
function titleMatches(want, got) {
  const a = norm(want), b = norm(got);
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const wa = new Set(a.split(' ').filter((w) => w.length > 2));
  const wb = new Set(b.split(' '));
  const common = [...wa].filter((w) => wb.has(w)).length;
  return wa.size > 0 && common / wa.size >= 0.6;
}

function authorMatches(want, got = []) {
  if (!want) return true;
  const last = norm(want).split(' ').pop();
  return got.some((g) => norm(g).includes(last));
}

const year = (d) => (d?.match(/\d{4}/) ? Number(d.match(/\d{4}/)[0]) : undefined);

async function getJson(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': 'eagle-library-import/1.0' } });
    if (res.status === 429 && url.includes('googleapis')) {
      const body = await res.text();
      if (/per day/i.test(body)) {
        googleDisabled = true;
        console.log('\n⚠ Google Books günlük kotası dolu — bu çalıştırmada yalnızca Open Library kullanılacak.');
        return null;
      }
    }
    if (res.status === 429 || res.status >= 500) {
      await sleep(2000 * (i + 1));
      continue;
    }
    if (!res.ok) return null;
    return res.json();
  }
  return null;
}

async function google(title, author, lang) {
  if (googleDisabled) return null;
  const q = `intitle:${title}${author ? ` inauthor:${author}` : ''}`;
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=10&printType=books${lang ? `&langRestrict=${lang}` : ''}${API_KEY ? `&key=${API_KEY}` : ''}`;
  const data = await getJson(url);
  for (const v of data?.items ?? []) {
    const i = v.volumeInfo ?? {};
    if (!titleMatches(title, i.title) || !authorMatches(author, i.authors)) continue;
    const ids = i.industryIdentifiers ?? [];
    return {
      source: 'Google Books',
      foundTitle: i.title,
      authors: i.authors,
      publisher: i.publisher,
      publishedYear: year(i.publishedDate),
      pageCount: i.pageCount || undefined,
      isbn: ids.find((x) => x.type === 'ISBN_13')?.identifier ?? ids.find((x) => x.type === 'ISBN_10')?.identifier,
      coverUrl: (i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail)?.replace(/^http:/, 'https:'),
      description: i.description,
    };
  }
  return null;
}

async function openLibrary(title, author) {
  const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}${author ? `&author=${encodeURIComponent(author)}` : ''}&limit=10&fields=title,author_name,publisher,first_publish_year,number_of_pages_median,isbn,cover_i,language`;
  const data = await getJson(url);
  const docs = (data?.docs ?? []).filter((d) => titleMatches(title, d.title) && authorMatches(author, d.author_name));
  const d = docs.find((x) => x.language?.includes('tur')) ?? docs[0];
  if (!d) return null;
  // Open Library sonuçları bir eserin TÜM baskılarını karıştırır: yayınevi/yıl/ISBN
  // başka (çoğu zaman yabancı) bir baskıya ait olabilir. Yalnızca sayfa sayısı ve kapak alınır.
  return {
    source: 'Open Library',
    foundTitle: d.title,
    authors: d.author_name,
    pageCount: d.number_of_pages_median,
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
  };
}

async function lookup(title, author) {
  const g = (await google(title, author, 'tr')) ?? (await google(title, author));
  // Google'da kapak ya da sayfa yoksa Open Library'den tamamla
  const o = !g?.coverUrl || !g?.pageCount ? await openLibrary(title, author) : null;
  if (!g) return o;
  if (!o) return g;
  return { ...g, source: 'Google Books + Open Library', coverUrl: g.coverUrl ?? o.coverUrl, pageCount: g.pageCount ?? o.pageCount };
}

// ---------------------------------------------------------------

const list = JSON.parse(await readFile(input, 'utf8'));
console.log(API_KEY ? 'Google Books: kendi API anahtarın kullanılıyor.' : 'Google Books: anahtarsız (ortak kota).');
const now = new Date().toISOString();
const books = [];
const report = [];

for (const [n, item] of list.entries()) {
  const title = item.title.trim();
  // "authors": [...] (çok yazarlı) ya da "author": "..." kabul edilir
  const authorList = item.authors ?? (item.author ? [item.author] : []);
  const author = authorList[0]?.trim();
  process.stdout.write(`[${n + 1}/${list.length}] ${title} — ${author ?? '?'} … `);
  let found = null;
  try {
    found = await lookup(title, author);
  } catch (e) {
    console.log(`hata: ${e.message}`);
  }
  console.log(found ? `bulundu (${found.source})` : 'bulunamadı');

  books.push({
    id: randomUUID(),
    // Başlık ve yazar fotoğraftan okunan haliyle kalır (Türkçe adlar korunur)
    title,
    authors: authorList.length ? authorList : found?.authors ?? [],
    genres: item.genres ?? [],
    // Yayınevi, basım yılı ve ISBN bilerek alınmaz: arama, elindeki baskıyı değil
    // rastgele bir baskıyı getiriyor. Bunlar barkodla ya da elle girilir.
    pageCount: found?.pageCount,
    coverUrl: found?.coverUrl,
    description: found?.description,
    status: 'unread',
    notes: item.note,
    createdAt: now,
    updatedAt: now,
  });
  report.push({ title, author: authorList.join(', '), genres: item.genres ?? [], found, note: item.note });
  await sleep(700); // servisleri yormamak için
}

// Gereksiz (undefined) alanları at
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ''));

const stamp = now.slice(0, 10);
await mkdir('import', { recursive: true });
const outFile = `import/kutuphane-import-${stamp}.json`;
await writeFile(
  outFile,
  JSON.stringify({ app: 'eagle-library', version: 1, exportedAt: now, books: books.map(clean), genres: [] }, null, 1),
);

const lines = [
  `# İçe aktarma onay listesi (${stamp})`,
  '',
  `Toplam **${books.length}** kitap · bilgisi bulunan: **${report.filter((r) => r.found).length}** · bulunamayan: **${report.filter((r) => !r.found).length}**`,
  '',
  '| # | Başlık | Yazar | Tür | Sayfa | Kapak | Kaynak / not |',
  '|---|---|---|---|---|---|---|',
  ...report.map((r, i) => {
    const f = r.found;
    const notes = [f ? f.source : '❗ internette bulunamadı', f && norm(f.foundTitle) !== norm(r.title) ? `eşleşen: "${f.foundTitle}"` : '', r.note ?? '']
      .filter(Boolean)
      .join(' · ');
    return `| ${i + 1} | ${r.title} | ${r.author ?? ''} | ${r.genres.join(', ')} | ${f?.pageCount ?? ''} | ${f?.coverUrl ? '✓' : ''} | ${notes} |`;
  }),
];
await writeFile('import/onay-listesi.md', lines.join('\n'));

console.log(`\n✓ ${outFile}\n✓ import/onay-listesi.md`);
