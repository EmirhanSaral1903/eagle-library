import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks, listGenres } from '../db/repository';
import { STATUS_LABELS, allTags, type Book, type ReadingStatus } from '../db/types';
import BookCover from '../components/BookCover';
import Rating from '../components/Rating';
import ShelfView, { type ShelfStyle } from '../components/ShelfView';
import BulkBar from '../components/BulkBar';
import HomeSummary from '../components/HomeSummary';

type ViewMode = 'shelf' | 'grid' | 'list';
const VIEWS: [ViewMode, string, string][] = [
  ['shelf', '▥', 'Raf'],
  ['grid', '▦', 'Izgara'],
  ['list', '☰', 'Liste'],
];

type SortKey = 'added' | 'title' | 'author' | 'rating' | 'year';
const SORTS: Record<SortKey, string> = {
  added: 'Son eklenen',
  title: 'Başlık (A-Z)',
  author: 'Yazar (A-Z)',
  rating: 'Puan',
  year: 'Basım yılı',
};

const norm = (s: string) => s.toLocaleLowerCase('tr');

type Missing = '' | 'cover' | 'pages' | 'publisher' | 'isbn' | 'note';
const MISSING: Record<Missing, [string, (b: Book) => boolean]> = {
  '': ['Eksik bilgi filtresi', () => true],
  cover: ['Kapağı yok', (b) => !b.coverUrl],
  pages: ['Sayfa sayısı yok', (b) => !b.pageCount],
  publisher: ['Yayınevi yok', (b) => !b.publisher],
  isbn: ['ISBN yok', (b) => !b.isbn],
  note: ['Notu olan', (b) => !!b.notes],
};

function sortBooks(books: Book[], key: SortKey) {
  const cmp = (a: string, b: string) => a.localeCompare(b, 'tr');
  return [...books].sort((a, b) => {
    switch (key) {
      case 'title': return cmp(a.title, b.title);
      case 'author': return cmp(a.authors[0] ?? '', b.authors[0] ?? '');
      case 'rating': return (b.rating ?? 0) - (a.rating ?? 0);
      case 'year': return (b.publishedYear ?? 0) - (a.publishedYear ?? 0);
      default: return b.createdAt.localeCompare(a.createdAt);
    }
  });
}

export default function LibraryPage() {
  const books = useLiveQuery(listBooks);
  const genres = useLiveQuery(listGenres, []) ?? [];
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<ViewMode>(() => (localStorage.getItem('view') as ViewMode) ?? 'shelf');
  const [shelfStyle, setShelfStyle] = useState<ShelfStyle>(() => (localStorage.getItem('shelfStyle') as ShelfStyle) ?? 'spine');
  const changeView = (v: ViewMode) => { setView(v); localStorage.setItem('view', v); };
  const changeShelfStyle = (v: ShelfStyle) => { setShelfStyle(v); localStorage.setItem('shelfStyle', v); };

  const q = params.get('q') ?? '';
  const genre = params.get('genre') ?? '';
  const author = params.get('author') ?? '';
  const status = (params.get('status') ?? '') as ReadingStatus | '';
  const sort = (params.get('sort') ?? 'added') as SortKey;
  const missing = (params.get('missing') ?? '') as Missing;
  const tag = params.get('tag') ?? '';
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const stopSelecting = () => { setSelecting(false); setSelected(new Set()); };

  const setParam = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v); else p.delete(k);
    setParams(p, { replace: true });
  };

  const filtered = useMemo(() => {
    if (!books) return [];
    const nq = norm(q);
    return sortBooks(
      books.filter(
        (b) =>
          (!nq ||
            norm(b.title).includes(nq) ||
            b.authors.some((a) => norm(a).includes(nq)) ||
            (b.tags ?? []).some((t) => norm(t).includes(nq)) ||
            norm(b.publisher ?? '').includes(nq) ||
            (b.isbn ?? '').includes(nq)) &&
          (!genre || b.genres.includes(genre)) &&
          (!author || b.authors.includes(author)) &&
          (!status || b.status === status) &&
          (!tag || (b.tags ?? []).includes(tag)) &&
          (MISSING[missing] ?? MISSING[''])[1](b),
      ),
      sort,
    );
  }, [books, q, genre, author, status, sort, missing, tag]);

  if (!books) return null;

  if (books.length === 0) {
    return (
      <div className="empty">
        <div className="empty-icon">📚</div>
        <h2>Kütüphanen henüz boş</h2>
        <p className="muted">İlk kitabını barkodunu okutarak, adıyla arayarak ya da elle ekleyebilirsin.</p>
        <Link to="/add" className="btn primary">Kitap ekle</Link>
      </div>
    );
  }

  const hasFilter = q || genre || author || status || missing || tag;
  const usedTags = [...new Set(books.flatMap((b) => b.tags ?? []))].sort((a, b) => a.localeCompare(b, 'tr'));

  return (
    <div>
      <div className="quick-links">
        <Link to="/series" className="chip">📚 Seriler</Link>
        <Link to="/quotes" className="chip">❝ Alıntılar</Link>
      </div>
      {!selecting && !hasFilter && <HomeSummary books={books} />}
      <div className="page-head">
        <h1>Kütüphanem</h1>
        <span className="muted">
          {hasFilter ? `${filtered.length} / ${books.length} kitap` : `${books.length} kitap`}
        </span>
        <Link to="/scan" className="btn small">📷 Rafı tara</Link>
      </div>

      <div className="toolbar">
        <input
          type="search"
          className="search"
          placeholder="Başlık, yazar, yayınevi, ISBN ara…"
          value={q}
          onChange={(e) => setParam('q', e.target.value)}
        />
        <div className="filters">
          <select value={status} onChange={(e) => setParam('status', e.target.value)}>
            <option value="">Tüm durumlar</option>
            {(Object.keys(STATUS_LABELS) as ReadingStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
          <select value={genre} onChange={(e) => setParam('genre', e.target.value)}>
            <option value="">Tüm türler</option>
            {genres.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
          </select>
          <select value={sort} onChange={(e) => setParam('sort', e.target.value === 'added' ? '' : e.target.value)}>
            {(Object.keys(SORTS) as SortKey[]).map((s) => <option key={s} value={s}>{SORTS[s]}</option>)}
          </select>
          {(usedTags.length > 0 || tag) && (
            <select value={tag} onChange={(e) => setParam('tag', e.target.value)}>
              <option value="">Tüm etiketler</option>
              {usedTags.map((t) => <option key={t} value={t}>#{t}</option>)}
            </select>
          )}
          <select value={missing} onChange={(e) => setParam('missing', e.target.value)}>
            {(Object.keys(MISSING) as Missing[]).map((m) => <option key={m} value={m}>{MISSING[m][0]}</option>)}
          </select>
        </div>
        <div className="row wrap">
          <div className="segmented" role="group" aria-label="Görünüm">
            {VIEWS.map(([v, icon, label]) => (
              <button key={v} className={view === v ? 'on' : ''} onClick={() => changeView(v)} title={label}>
                {icon} <span className="hide-xs">{label}</span>
              </button>
            ))}
          </div>
          <button className={`btn small ${selecting ? 'primary' : ''}`} onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
            {selecting ? 'Seçimi bitir' : '☑ Seç'}
          </button>
          {view === 'shelf' && !selecting && (
            <div className="segmented" role="group" aria-label="Raf stili">
              <button className={shelfStyle === 'spine' ? 'on' : ''} onClick={() => changeShelfStyle('spine')}>Sırt</button>
              <button className={shelfStyle === 'cover' ? 'on' : ''} onClick={() => changeShelfStyle('cover')}>Kapak</button>
            </div>
          )}
        </div>
        {tag && (
          <div className="chips">
            <button className="chip on tag" onClick={() => setParam('tag', '')}>#{tag} ×</button>
          </div>
        )}
        {author && (
          <div className="chips">
            <button className="chip on" onClick={() => setParam('author', '')}>Yazar: {author} ×</button>
            <Link to={`/author/${encodeURIComponent(author)}`} className="chip">Yazar sayfası →</Link>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="muted center mt-l">Bu filtrelere uyan kitap yok.</p>
      ) : selecting ? (
        <div className="book-list">
          {filtered.map((b) => (
            <label key={b.id} className={`book-row card select-row ${selected.has(b.id) ? 'on' : ''}`}>
              <input type="checkbox" checked={selected.has(b.id)} onChange={() => toggle(b.id)} />
              <BookCover title={b.title} url={b.coverUrl} size="sm" />
              <div className="grow">
                <div className="row-title">{b.title}</div>
                <div className="muted small">{b.authors.join(', ')}</div>
                <div className="small"><span className={`badge ${b.status}`}>{STATUS_LABELS[b.status]}</span> <span className="muted">{b.genres.join(', ')}</span></div>
              </div>
            </label>
          ))}
        </div>
      ) : view === 'shelf' ? (
        <ShelfView books={filtered} style={shelfStyle} />
      ) : view === 'grid' ? (
        <div className="book-grid">
          {filtered.map((b) => (
            <Link key={b.id} to={`/book/${b.id}`} className="book-tile">
              <BookCover title={b.title} author={b.authors[0]} url={b.coverUrl} />
              <div className="tile-title">{b.title}</div>
              <div className="tile-author muted">{b.authors.join(', ')}</div>
              {b.status !== 'unread' && <span className={`badge ${b.status}`}>{STATUS_LABELS[b.status]}</span>}
            </Link>
          ))}
        </div>
      ) : (
        <div className="book-list">
          {filtered.map((b) => (
            <Link key={b.id} to={`/book/${b.id}`} className="book-row card">
              <BookCover title={b.title} url={b.coverUrl} size="sm" />
              <div className="grow">
                <div className="row-title">{b.title}</div>
                <div className="muted small">{b.authors.join(', ')}{b.publisher ? ` · ${b.publisher}` : ''}</div>
                <div className="small">
                  <span className={`badge ${b.status}`}>{STATUS_LABELS[b.status]}</span>
                  {b.rating ? <Rating value={b.rating} /> : null}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {selecting && (
        <BulkBar
          selected={filtered.filter((b) => selected.has(b.id))}
          allGenres={genres.map((g) => g.name)}
          allTags={allTags(books)}
          visibleCount={filtered.length}
          onSelectAll={() => setSelected(new Set(filtered.map((b) => b.id)))}
          onClear={() => setSelected(new Set())}
          onDone={stopSelecting}
        />
      )}
    </div>
  );
}
