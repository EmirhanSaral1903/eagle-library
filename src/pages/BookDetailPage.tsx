import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ReviewEditor from '../components/ReviewEditor';
import ReadingNotes from '../components/ReadingNotes';
import { similarBooks } from '../services/similar';
import { useLiveQuery } from 'dexie-react-hooks';
import { addToQueue, deleteBook, getBook, listBooks, getSeries, quotesForBook, removeFromQueue, startReading, updateBook } from '../db/repository';
import ReadingProgress from '../components/ReadingProgress';
import { QuoteCard, QuoteEditor } from '../components/Quotes';
import { STATUS_LABELS } from '../db/types';
import BookCover from '../components/BookCover';
import BookForm from '../components/BookForm';
import Rating from '../components/Rating';

const fmtDate = (d?: string) => (d ? new Date(d).toLocaleDateString('tr-TR') : undefined);
const fmtMoney = (n?: number) =>
  n == null ? undefined : n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY' });

export default function BookDetailPage({ edit = false }: { edit?: boolean }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const book = useLiveQuery(() => getBook(id!), [id], null);
  const series = useLiveQuery(async () => (book?.seriesId ? getSeries(book.seriesId) : undefined), [book?.seriesId]);
  const quotes = useLiveQuery(() => quotesForBook(id!), [id]) ?? [];
  const allBooks = useLiveQuery(listBooks) ?? [];
  const [addingQuote, setAddingQuote] = useState(false);
  const [params, setParams] = useSearchParams();
  const justFinished = params.get('review') === '1';
  const [editingReview, setEditingReview] = useState(false);
  const closeReview = () => { setEditingReview(false); if (justFinished) setParams({}, { replace: true }); };

  if (book === null) return null;
  if (!book) return <p className="muted center mt-l">Kitap bulunamadı. <Link to="/">Kütüphaneye dön</Link></p>;

  if (edit) {
    const { id: _i, createdAt: _c, updatedAt: _u, ...draft } = book;
    return (
      <div>
        <div className="page-head">
          <button className="btn ghost" onClick={() => navigate(-1)}>← Geri</button>
          <h1>Düzenle</h1>
        </div>
        <BookForm
          initial={draft}
          submitLabel="Kaydet"
          onSubmit={async (d) => {
            await updateBook(book.id, d);
            navigate(`/book/${book.id}`, { replace: true });
          }}
          onCancel={() => navigate(-1)}
        />
      </div>
    );
  }

  const remove = async () => {
    const extra = quotes.length ? ` ${quotes.length} alıntısı da silinecek.` : '';
    if (confirm(`"${book.title}" kütüphaneden silinsin mi?${extra}`)) {
      await deleteBook(book.id);
      navigate('/', { replace: true });
    }
  };

  const info: [string, React.ReactNode][] = [
    ['Yayınevi', book.publisher],
    ['Sayfa', book.pageCount],
    ['Basım yılı', book.publishedYear],
    ['ISBN', book.isbn],
    ['Başlama', fmtDate(book.startedAt)],
    ['Bitirme', fmtDate(book.finishedAt)],
    ['Alış tarihi', fmtDate(book.purchaseDate)],
    ['Fiyat', fmtMoney(book.purchasePrice)],
    ['Nereden', book.purchasePlace],
    ['Raf', book.shelf],
    ['Eklenme', fmtDate(book.createdAt)],
  ];

  return (
    <div>
      <div className="page-head">
        <button className="btn ghost" onClick={() => navigate(-1)}>← Geri</button>
      </div>
      <div className="detail-head">
        <BookCover title={book.title} author={book.authors[0]} url={book.coverUrl} size="lg" />
        <div>
          <h1>{book.title}</h1>
          <p className="authors">
            {book.authors.map((a, i) => (
              <span key={a}>
                {i > 0 && ', '}
                <Link to={`/author/${encodeURIComponent(a)}`}>{a}</Link>
              </span>
            ))}
          </p>
          {series && (
            <p className="series-link">
              📚 <Link to={`/series/${series.id}`}>{series.name}</Link>
              {book.seriesIndex ? ` #${book.seriesIndex}` : ''}
              {series.total ? <span className="muted"> / {series.total}</span> : null}
            </p>
          )}
          <div className="chips">
            {book.genres.map((g) => (
              <Link key={g} to={`/?genre=${encodeURIComponent(g)}`} className="chip">{g}</Link>
            ))}
          </div>
          {!!book.tags?.length && (
            <div className="chips mb">
              {book.tags.map((t) => <Link key={t} to={`/?tag=${encodeURIComponent(t)}`} className="chip tag">#{t}</Link>)}
            </div>
          )}
          <p>
            <span className={`badge ${book.status}`}>{STATUS_LABELS[book.status]}</span>{' '}
            {book.rating ? <Rating value={book.rating} /> : null}
            {book.queuePos != null && <Link to="/reading" className="badge queue">Okuma sırasında</Link>}
          </p>
          {book.status === 'unread' && (
            <div className="row wrap mb">
              <button className="btn primary" onClick={() => startReading(book.id)}>📖 Okumaya başla</button>
              {book.queuePos == null
                ? <button className="btn" onClick={() => addToQueue([book.id])}>＋ Okuma sırasına ekle</button>
                : <button className="btn ghost" onClick={() => removeFromQueue(book.id)}>Sıradan çıkar</button>}
            </div>
          )}
          <div className="row">
            <Link to={`/book/${book.id}/edit`} className="btn primary">Düzenle</Link>
            <button className="btn danger" onClick={remove}>Sil</button>
          </div>
        </div>
      </div>

      {book.status === 'reading' && <ReadingProgress book={book} />}

      <dl className="card info-list">
        {info.filter(([, v]) => v != null && v !== '').map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>

      {book.status === 'read' && (justFinished || editingReview ? (
        <ReviewEditor book={book} celebrate={justFinished} onDone={closeReview} />
      ) : book.review ? (
        <div className="card review">
          <div className="row">
            <h3 className="grow">İncelemem</h3>
            <button className="btn small ghost" onClick={() => setEditingReview(true)}>Düzenle</button>
          </div>
          <p className="pre">{book.review}</p>
        </div>
      ) : (
        <p><button className="btn" onClick={() => setEditingReview(true)}>✍ İnceleme yaz</button></p>
      ))}

      <ReadingNotes bookId={book.id} currentPage={book.currentPage} canAdd={book.status !== 'unread'} />

      <section className="quotes-section">
        <div className="row">
          <h2 className="section-title grow">Alıntılar {quotes.length > 0 && <span className="muted small">{quotes.length}</span>}</h2>
          {!addingQuote && <button className="btn" onClick={() => setAddingQuote(true)}>＋ Alıntı ekle</button>}
        </div>
        {addingQuote && (
          <div className="card">
            <QuoteEditor bookId={book.id} onDone={() => setAddingQuote(false)} />
          </div>
        )}
        {quotes.length === 0 && !addingQuote && <p className="muted small">Bu kitaptan henüz alıntı yok.</p>}
        <div className="quotes">
          {[...quotes].sort((a, b) => (a.page ?? 1e9) - (b.page ?? 1e9) || a.createdAt.localeCompare(b.createdAt)).map((q) => (
            <QuoteCard key={q.id} quote={q} />
          ))}
        </div>
      </section>

      {(() => {
        const similar = similarBooks(book, allBooks);
        if (!similar.length) return null;
        const loved = book.status === 'read' && (book.rating ?? 0) >= 4;
        return (
          <section className="similar">
            <h2 className="section-title">{loved ? 'Bunu sevdiysen rafında bunlar da var' : 'Rafındaki benzer kitaplar'}</h2>
            <div className="similar-row">
              {similar.map(({ book: b, reason }) => (
                <Link key={b.id} to={`/book/${b.id}`} className="similar-item">
                  <BookCover title={b.title} author={b.authors[0]} url={b.coverUrl} />
                  <div className="tile-title">{b.title}</div>
                  <div className="tile-author muted">{reason}</div>
                </Link>
              ))}
            </div>
          </section>
        );
      })()}

      {book.notes && (
        <div className="card">
          <h3>Notlar</h3>
          <p className="pre">{book.notes}</p>
        </div>
      )}
      {book.description && (
        <details className="card">
          <summary>Kitap açıklaması</summary>
          <p className="pre">{book.description.replace(/<[^>]+>/g, '')}</p>
        </details>
      )}
    </div>
  );
}
