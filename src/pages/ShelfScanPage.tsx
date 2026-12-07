import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addBook, bulkModify, findByIsbn, listBooks, listGenres } from '../db/repository';
import { emptyDraft, type Book } from '../db/types';
import { lookupByIsbn, type LookupResult } from '../services/bookLookup';
import BarcodeScanner from '../components/BarcodeScanner';
import BookCover from '../components/BookCover';

/*
 * Rafı tara: raftaki kitapların barkodunu sırayla okut. Okunan baskının bilgileri
 * (yayınevi, ISBN, yıl, sayfa, kapak) kütüphanedeki kayıtla eşleştirilip onaya sunulur.
 * Başlık, yazar ve tür olduğu gibi kalır.
 */

type Phase =
  | { kind: 'scan' }
  | { kind: 'busy'; isbn: string }
  | { kind: 'already'; book: Book }
  | { kind: 'match'; isbn: string; result: LookupResult | null }
  | { kind: 'confirm'; isbn: string; result: LookupResult | null; book: Book };

type Field = 'isbn' | 'publisher' | 'publishedYear' | 'pageCount' | 'coverUrl';
const FIELD_LABELS: Record<Field, string> = {
  isbn: 'ISBN',
  publisher: 'Yayınevi',
  publishedYear: 'Basım yılı',
  pageCount: 'Sayfa',
  coverUrl: 'Kapak',
};

const norm = (s = '') =>
  s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Barkoddan gelen kitapla kütüphanedeki kaydın benzerliği (0-1). */
function similarity(r: LookupResult, b: Book): number {
  const a = norm(r.title.split(':')[0]);
  const t = norm(b.title);
  let title: number;
  if (a && t && (a.includes(t) || t.includes(a))) title = 1;
  else {
    const wa = new Set(a.split(' ').filter((w) => w.length > 2));
    const wb = new Set(t.split(' ').filter((w) => w.length > 2));
    const common = [...wa].filter((w) => wb.has(w)).length;
    title = wa.size && wb.size ? common / Math.max(wa.size, wb.size) : 0;
  }
  const lastNames = (r.authors ?? []).map((x) => norm(x).split(' ').pop()!).filter(Boolean);
  const author = lastNames.some((l) => b.authors.some((x) => norm(x).includes(l))) ? 1 : 0;
  return title * 0.7 + author * 0.3;
}

/** Open Library'nin ISBN'den tahmin edilen kapağı (gerçekte olmayabilir) */
const isGuessedCover = (url?: string) => !!url?.includes('default=false');

export default function ShelfScanPage() {
  const books = useLiveQuery(listBooks);
  const genres = useLiveQuery(listGenres, []) ?? [];
  const [phase, setPhase] = useState<Phase>({ kind: 'scan' });
  const [isbnInput, setIsbnInput] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string[]>([]); // bu oturumda güncellenen başlıklar
  const known = genres.map((g) => g.name);
  const knownKey = known.join('|');

  const handleIsbn = useCallback(
    async (raw: string) => {
      const isbn = raw.replace(/[^0-9Xx]/g, '');
      if (!isbn) return;
      setError(undefined);
      setSearch('');
      setPhase({ kind: 'busy', isbn });
      const existing = await findByIsbn(isbn);
      if (existing) return setPhase({ kind: 'already', book: existing });
      try {
        setPhase({ kind: 'match', isbn, result: await lookupByIsbn(isbn, known) });
      } catch {
        setError('İnternetten bilgi alınamadı; kitabı yine de eşleştirip yalnızca ISBN\'i kaydedebilirsin.');
        setPhase({ kind: 'match', isbn, result: null });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [knownKey],
  );

  const next = () => { setPhase({ kind: 'scan' }); setIsbnInput(''); setError(undefined); };

  const candidates = useMemo(() => {
    if (phase.kind !== 'match' || !books) return [];
    const pool = books.filter((b) => !b.isbn);
    if (search.trim()) {
      const q = norm(search);
      return pool.filter((b) => norm(b.title).includes(q) || b.authors.some((a) => norm(a).includes(q))).slice(0, 8);
    }
    if (!phase.result) return [];
    return pool
      .map((b) => ({ b, s: similarity(phase.result!, b) }))
      .filter((x) => x.s >= 0.35)
      .sort((x, y) => y.s - x.s)
      .slice(0, 5)
      .map((x) => x.b);
  }, [phase, books, search]);

  if (!books) return null;
  const withIsbn = books.filter((b) => b.isbn).length;

  return (
    <div>
      <div className="page-head">
        <h1>Rafı tara</h1>
        <span className="muted">{withIsbn} / {books.length} kitabın ISBN'i var</span>
      </div>
      <p className="muted small">
        Raftaki kitapların barkodunu sırayla okut. Elindeki baskının yayınevi, ISBN, yılı, sayfa sayısı ve kapağı
        kütüphanendeki kayda eklenir; başlık, yazar ve tür değişmez.
      </p>
      <div className="progress mb">
        <div className="progress-fill" style={{ width: `${books.length ? (withIsbn / books.length) * 100 : 0}%` }} />
      </div>
      {done.length > 0 && <p className="small">✓ Bu oturumda <strong>{done.length}</strong> kitap güncellendi. Son: {done[done.length - 1]}</p>}
      {error && <div className="notice warn">{error}</div>}

      {phase.kind === 'scan' && (
        <>
          <BarcodeScanner onDetected={handleIsbn} />
          <div className="card mt">
            <label className="field">
              <span>ya da ISBN'i yaz</span>
              <div className="row">
                <input inputMode="numeric" placeholder="978…" value={isbnInput} onChange={(e) => setIsbnInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleIsbn(isbnInput)} />
                <button className="btn primary" disabled={!isbnInput} onClick={() => handleIsbn(isbnInput)}>Bul</button>
              </div>
            </label>
          </div>
        </>
      )}

      {phase.kind === 'busy' && <div className="notice">{phase.isbn} aranıyor…</div>}

      {phase.kind === 'already' && (
        <div className="card">
          <p>Bu barkod zaten kayıtlı:</p>
          <div className="row">
            <BookCover title={phase.book.title} url={phase.book.coverUrl} size="sm" />
            <Link to={`/book/${phase.book.id}`} className="row-title grow">{phase.book.title}</Link>
          </div>
          <button className="btn primary mt" onClick={next}>Sonraki kitap</button>
        </div>
      )}

      {phase.kind === 'match' && (
        <div className="card">
          {phase.result ? (
            <div className="row scan-result">
              <BookCover title={phase.result.title} url={phase.result.coverUrl} size="sm" />
              <div className="grow">
                <div className="muted small">Okunan barkod · {phase.isbn}</div>
                <div className="row-title">{phase.result.title}</div>
                <div className="muted small">
                  {[phase.result.authors?.join(', '), phase.result.publisher, phase.result.publishedYear, phase.result.pageCount && `${phase.result.pageCount} s.`].filter(Boolean).join(' · ')}
                </div>
              </div>
            </div>
          ) : (
            <p className="muted">{phase.isbn} için internette bilgi bulunamadı. Kitabı seçersen yalnızca ISBN kaydedilir.</p>
          )}

          <h3 className="mt">Kütüphanendeki hangi kitap?</h3>
          <input type="search" placeholder="Başlık ya da yazar ara…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="book-list mt-s">
            {candidates.map((b) => (
              <button key={b.id} className="book-row card" onClick={() => setPhase({ kind: 'confirm', isbn: phase.isbn, result: phase.result, book: b })}>
                <BookCover title={b.title} url={b.coverUrl} size="sm" />
                <div className="grow left">
                  <div className="row-title">{b.title}</div>
                  <div className="muted small">{b.authors.join(', ')}</div>
                </div>
              </button>
            ))}
            {candidates.length === 0 && (
              <p className="muted small">{search ? 'Aramana uyan (ISBN\'i olmayan) kitap yok.' : 'Benzer kitap bulunamadı; yukarıdan arayabilirsin.'}</p>
            )}
          </div>
          <div className="row wrap mt">
            {phase.result && (
              <button
                className="btn"
                onClick={async () => {
                  const r = phase.result!;
                  await addBook({
                    ...emptyDraft(),
                    title: r.title,
                    authors: r.authors ?? [],
                    genres: r.genres ?? [],
                    publisher: r.publisher,
                    publishedYear: r.publishedYear,
                    pageCount: r.pageCount,
                    isbn: phase.isbn,
                    coverUrl: r.coverUrl,
                    description: r.description,
                  });
                  setDone((d) => [...d, `${r.title} (yeni eklendi)`]);
                  next();
                }}
              >
                ＋ Kütüphanede yok, yeni ekle
              </button>
            )}
            <button className="btn ghost" onClick={next}>Atla</button>
          </div>
        </div>
      )}

      {phase.kind === 'confirm' && (
        <ConfirmUpdate
          book={phase.book}
          isbn={phase.isbn}
          result={phase.result}
          onBack={() => setPhase({ kind: 'match', isbn: phase.isbn, result: phase.result })}
          onSaved={() => { setDone((d) => [...d, phase.book.title]); next(); }}
        />
      )}
    </div>
  );
}

function ConfirmUpdate({ book, isbn, result, onBack, onSaved }: { book: Book; isbn: string; result: LookupResult | null; onBack: () => void; onSaved: () => void }) {
  const incoming: Partial<Record<Field, string | number | undefined>> = {
    isbn,
    publisher: result?.publisher,
    publishedYear: result?.publishedYear,
    pageCount: result?.pageCount,
    coverUrl: result?.coverUrl,
  };
  const fields = (Object.keys(FIELD_LABELS) as Field[]).filter((f) => incoming[f] != null && incoming[f] !== '' && incoming[f] !== book[f]);
  // Varsayılan: hepsi seçili; yalnızca tahmini kapak mevcut kapağın yerine geçmez
  const [chosen, setChosen] = useState<Set<Field>>(
    () => new Set(fields.filter((f) => !(f === 'coverUrl' && book.coverUrl && isGuessedCover(result?.coverUrl)))),
  );
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const patch: Partial<Book> = {};
    for (const f of chosen) (patch as Record<string, unknown>)[f] = incoming[f];
    await bulkModify([book.id], () => patch);
    onSaved();
  };

  const show = (f: Field, v: unknown) =>
    f === 'coverUrl' ? (v ? <BookCover title={book.title} url={String(v)} size="sm" /> : <span className="muted">—</span>) : v != null && v !== '' ? String(v) : <span className="muted">—</span>;

  return (
    <div className="card">
      <div className="row">
        <BookCover title={book.title} url={book.coverUrl} size="sm" />
        <div className="grow">
          <div className="row-title">{book.title}</div>
          <div className="muted small">{book.authors.join(', ')}</div>
        </div>
      </div>
      <h3 className="mt">Güncellenecek bilgiler</h3>
      <table className="diff-table">
        <thead><tr><th /><th>Alan</th><th>Şimdiki</th><th>Yeni</th></tr></thead>
        <tbody>
          {fields.map((f) => (
            <tr key={f}>
              <td>
                <input
                  type="checkbox"
                  checked={chosen.has(f)}
                  disabled={f === 'isbn'}
                  onChange={() => setChosen((s) => { const n = new Set(s); if (n.has(f)) n.delete(f); else n.add(f); return n; })}
                />
              </td>
              <td>{FIELD_LABELS[f]}</td>
              <td>{show(f, book[f])}</td>
              <td>{show(f, incoming[f])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row wrap mt">
        <button className="btn primary" disabled={busy} onClick={save}>Kaydet ve sonraki</button>
        <button className="btn ghost" onClick={onBack}>← Başka kitap seç</button>
      </div>
    </div>
  );
}
