import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { listBooks, listQuotes } from '../db/repository';
import { QuoteCard } from '../components/Quotes';

const norm = (s?: string) => (s ?? '').toLocaleLowerCase('tr');

export default function QuotesPage() {
  const quotes = useLiveQuery(listQuotes);
  const books = useLiveQuery(listBooks, []) ?? [];
  const [q, setQ] = useState('');
  const [randomId, setRandomId] = useState<string>();

  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  if (!quotes) return null;

  const nq = norm(q);
  const filtered = quotes.filter((x) => {
    if (!nq) return true;
    const b = byId.get(x.bookId);
    return norm(x.text).includes(nq) || norm(x.comment).includes(nq) || norm(b?.title).includes(nq) || b?.authors.some((a) => norm(a).includes(nq));
  });

  const random = quotes.find((x) => x.id === randomId);
  const pickRandom = () => {
    const pool = quotes.filter((x) => x.id !== randomId);
    if (pool.length) setRandomId(pool[Math.floor(Math.random() * pool.length)].id);
  };

  return (
    <div>
      <div className="page-head">
        <h1>Alıntılar</h1>
        <span className="muted">{quotes.length} alıntı</span>
        {quotes.length > 1 && <button className="btn" onClick={pickRandom}>🎲 Rastgele</button>}
      </div>

      {quotes.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">❝</div>
          <h2>Henüz alıntı yok</h2>
          <p className="muted">Bir kitabın detay sayfasında "Alıntı ekle" ile beğendiğin cümleleri yazabilir ya da sayfanın fotoğrafını çekebilirsin.</p>
          <Link to="/" className="btn primary">Kütüphaneye git</Link>
        </div>
      ) : (
        <>
          {random && (
            <div className="random-quote">
              <QuoteCard quote={random} book={byId.get(random.bookId)} editable={false} />
            </div>
          )}
          <input type="search" className="mb" placeholder="Alıntı, kitap ya da yazar ara…" value={q} onChange={(e) => setQ(e.target.value)} />
          {filtered.length === 0 ? (
            <p className="muted center">Aramana uyan alıntı yok.</p>
          ) : (
            <div className="quotes">
              {filtered.map((x) => <QuoteCard key={x.id} quote={x} book={byId.get(x.bookId)} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
