import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { deleteWish, listBooks, listSeries, listWishes, setWishPriority } from '../db/repository';
import { PRIORITY_LABELS, PRIORITY_ORDER, type Priority } from '../db/types';
import BookCover from '../components/BookCover';

const PRIORITIES: Priority[] = ['high', 'medium', 'low'];

export default function WishlistPage() {
  const navigate = useNavigate();
  const wishes = useLiveQuery(listWishes);
  const series = useLiveQuery(listSeries, []) ?? [];
  const books = useLiveQuery(listBooks, []) ?? [];
  if (!wishes) return null;

  const ownedIsbns = new Set(books.map((b) => b.isbn).filter(Boolean));
  const seriesName = (id?: string) => series.find((s) => s.id === id)?.name;
  const sorted = [...wishes].sort(
    (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.createdAt.localeCompare(a.createdAt),
  );

  return (
    <div>
      <div className="page-head">
        <h1>İstek listem</h1>
        <span className="muted">{wishes.length} kitap</span>
        <Link to="/add?to=wish" className="btn primary">＋ Ekle</Link>
      </div>

      {wishes.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">🛒</div>
          <h2>İstek listen boş</h2>
          <p className="muted">
            Almak istediğin kitapları buraya ekle. Aldığında "Aldım" ile tek dokunuşta kütüphanene taşınır.
          </p>
          <Link to="/add?to=wish" className="btn primary">Kitap ekle</Link>
        </div>
      ) : (
        <div className="book-list">
          {PRIORITIES.map((p) => {
            const group = sorted.filter((w) => w.priority === p);
            if (!group.length) return null;
            return (
              <section key={p}>
                <h2 className={`section-title prio-${p}`}>{PRIORITY_LABELS[p]} öncelik <span className="muted small">{group.length}</span></h2>
                <div className="book-list">
                  {group.map((w) => (
                    <div key={w.id} className="book-row card wish-row">
                      <BookCover title={w.title} url={w.coverUrl} size="sm" />
                      <div className="grow">
                        <div className="row-title">{w.title}</div>
                        <div className="muted small">
                          {w.authors.join(', ')}
                          {w.publisher ? ` · ${w.publisher}` : ''}
                        </div>
                        {(w.seriesId || (w.isbn && ownedIsbns.has(w.isbn))) && (
                          <div className="small">
                            {w.seriesId && seriesName(w.seriesId) && (
                              <Link to={`/series/${w.seriesId}`} className="badge">
                                {seriesName(w.seriesId)}{w.seriesIndex ? ` #${w.seriesIndex}` : ''}
                              </Link>
                            )}{' '}
                            {w.isbn && ownedIsbns.has(w.isbn) && <span className="badge reading">Kütüphanende zaten var</span>}
                          </div>
                        )}
                        <div className="segmented mini mt-s" role="group" aria-label="Öncelik">
                          {PRIORITIES.map((x) => (
                            <button key={x} className={w.priority === x ? 'on' : ''} onClick={() => setWishPriority(w.id, x)}>
                              {PRIORITY_LABELS[x]}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="wish-actions">
                        <button className="btn primary small" onClick={() => navigate(`/add?wish=${w.id}`)}>Aldım</button>
                        <button
                          className="btn ghost small danger"
                          onClick={() => confirm(`"${w.title}" istek listesinden çıkarılsın mı?`) && deleteWish(w.id)}
                        >
                          Çıkar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
