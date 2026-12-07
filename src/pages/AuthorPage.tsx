import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { STATUS_LABELS, type ReadingStatus } from '../db/types';
import BookCover from '../components/BookCover';
import Rating from '../components/Rating';

const ORDER: ReadingStatus[] = ['reading', 'unread', 'read'];

/** Bir yazarın kütüphanedeki tüm kitapları ve özet bilgileri. */
export default function AuthorPage() {
  const { name = '' } = useParams();
  const navigate = useNavigate();
  const books = useLiveQuery(() => db.books.where('authors').equals(name).toArray(), [name]);
  if (!books) return null;

  const read = books.filter((b) => b.status === 'read');
  const rated = books.filter((b) => b.rating);
  const avg = rated.length ? rated.reduce((s, b) => s + b.rating!, 0) / rated.length : undefined;
  const pages = books.reduce((s, b) => s + (b.pageCount ?? 0), 0);
  const genres = [...books.flatMap((b) => b.genres).reduce((m, g) => m.set(g, (m.get(g) ?? 0) + 1), new Map<string, number>())]
    .sort((a, b) => b[1] - a[1]);
  const pct = books.length ? Math.round((read.length / books.length) * 100) : 0;
  const sorted = [...books].sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.title.localeCompare(b.title, 'tr'),
  );

  return (
    <div>
      <div className="page-head">
        <button className="btn ghost" onClick={() => navigate(-1)}>← Geri</button>
      </div>
      <h1 className="author-name">{name}</h1>
      {books.length === 0 ? (
        <p className="muted">Kütüphanende bu yazarın kitabı yok.</p>
      ) : (
        <>
          <div className="tiles mt">
            <div className="tile card"><div className="tile-label">Kitap</div><div className="tile-value">{books.length}</div></div>
            <div className="tile card">
              <div className="tile-label">Okunan</div>
              <div className="tile-value">{read.length}</div>
              <div className="tile-sub">%{pct}</div>
            </div>
            <div className="tile card">
              <div className="tile-label">Ortalama puan</div>
              <div className="tile-value">{avg ? `${avg.toFixed(1)} ★` : '—'}</div>
              {rated.length > 0 && <div className="tile-sub">{rated.length} kitap puanlandı</div>}
            </div>
            {pages > 0 && <div className="tile card"><div className="tile-label">Toplam sayfa</div><div className="tile-value">{pages.toLocaleString('tr-TR')}</div></div>}
          </div>
          <div className="progress mb" aria-label={`Okunan %${pct}`}><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
          {genres.length > 0 && (
            <div className="chips mb">
              {genres.map(([g, n]) => (
                <Link key={g} to={`/?author=${encodeURIComponent(name)}&genre=${encodeURIComponent(g)}`} className="chip">{g} · {n}</Link>
              ))}
            </div>
          )}
          <div className="book-list">
            {sorted.map((b) => (
              <Link key={b.id} to={`/book/${b.id}`} className="book-row card">
                <BookCover title={b.title} url={b.coverUrl} size="sm" />
                <div className="grow">
                  <div className="row-title">{b.title}</div>
                  <div className="muted small">{[b.publisher, b.pageCount && `${b.pageCount} s.`].filter(Boolean).join(' · ')}</div>
                  <div className="small">
                    <span className={`badge ${b.status}`}>{STATUS_LABELS[b.status]}</span>
                    {b.rating ? <Rating value={b.rating} /> : null}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
