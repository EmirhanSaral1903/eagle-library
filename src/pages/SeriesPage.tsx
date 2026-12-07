import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  addWish,
  booksInSeries,
  deleteSeries,
  ensureSeries,
  getSeries,
  listBooks,
  listSeries,
  listWishes,
  updateSeries,
  wishesInSeries,
} from '../db/repository';
import type { Book, WishItem } from '../db/types';
import BookCover from '../components/BookCover';

const num = (v: string) => (v === '' ? undefined : Math.max(1, Math.round(Number(v))));

/** Serideki sıra numaralarına göre sahip olunan / istek listesindeki / eksik durumu. */
function slots(total: number | undefined, books: Book[], wishes: WishItem[]) {
  const maxIndex = Math.max(0, ...books.map((b) => b.seriesIndex ?? 0), ...wishes.map((w) => w.seriesIndex ?? 0));
  const n = Math.max(total ?? 0, maxIndex);
  return Array.from({ length: n }, (_, i) => {
    const idx = i + 1;
    return {
      idx,
      books: books.filter((b) => b.seriesIndex === idx),
      wish: wishes.find((w) => w.seriesIndex === idx),
    };
  });
}

// ---------------- Liste ----------------

export function SeriesListPage() {
  const series = useLiveQuery(listSeries);
  const books = useLiveQuery(listBooks, []) ?? [];
  const wishes = useLiveQuery(listWishes, []) ?? [];
  const [name, setName] = useState('');
  const [total, setTotal] = useState('');
  const navigate = useNavigate();
  if (!series) return null;

  const create = async () => {
    if (!name.trim()) return;
    const id = await ensureSeries(name, num(total));
    setName('');
    setTotal('');
    navigate(`/series/${id}`);
  };

  const sorted = [...series].sort((a, b) => a.name.localeCompare(b.name, 'tr'));

  return (
    <div>
      <div className="page-head">
        <h1>Seriler</h1>
        <span className="muted">{series.length} seri</span>
      </div>

      <section className="card">
        <h3>Yeni seri</h3>
        <div className="row wrap">
          <input className="grow" placeholder="Seri adı (ör. Vakıf)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} style={{ flex: '2 1 180px' }} />
          <input type="number" min={1} inputMode="numeric" placeholder="Toplam kitap" value={total} onChange={(e) => setTotal(e.target.value)} style={{ flex: '1 1 110px' }} />
          <button className="btn primary" onClick={create} disabled={!name.trim()}>Oluştur</button>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>
          Kitapları seriye bağlamak için kitabı düzenleyip "Seri" bölümünden seç.
        </p>
      </section>

      {sorted.length === 0 ? (
        <p className="muted center mt-l">Henüz seri yok.</p>
      ) : (
        <div className="series-grid">
          {sorted.map((s) => {
            const own = books.filter((b) => b.seriesId === s.id);
            const ws = wishes.filter((w) => w.seriesId === s.id);
            const sl = slots(s.total, own, ws);
            const ownedSlots = sl.filter((x) => x.books.length).length;
            const missing = sl.filter((x) => !x.books.length).length;
            const covers = [...own].sort((a, b) => (a.seriesIndex ?? 99) - (b.seriesIndex ?? 99)).slice(0, 4);
            return (
              <Link key={s.id} to={`/series/${s.id}`} className="card series-card">
                <div className="series-covers">
                  {covers.length ? covers.map((b) => <BookCover key={b.id} title={b.title} url={b.coverUrl} size="sm" />) : <span className="muted small">Kitap yok</span>}
                </div>
                <div className="row-title">{s.name}</div>
                <div className="muted small">
                  {s.total ? `${ownedSlots} / ${s.total} kitap` : `${own.length} kitap`}
                  {missing > 0 && ` · ${missing} eksik`}
                </div>
                {s.total ? (
                  <div className="progress mt-s"><div className="progress-fill" style={{ width: `${Math.min(100, (ownedSlots / s.total) * 100)}%` }} /></div>
                ) : null}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------- Detay ----------------

export function SeriesDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const series = useLiveQuery(() => getSeries(id!), [id], null);
  const books = useLiveQuery(() => booksInSeries(id!), [id]) ?? [];
  const wishes = useLiveQuery(() => wishesInSeries(id!), [id]) ?? [];
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [total, setTotal] = useState('');

  if (series === null) return null;
  if (!series) return <p className="muted center mt-l">Seri bulunamadı. <Link to="/series">Serilere dön</Link></p>;

  const sl = slots(series.total, books, wishes);
  const unindexed = books.filter((b) => !b.seriesIndex);
  const author = books.find((b) => b.authors.length)?.authors[0];
  const ownedSlots = sl.filter((x) => x.books.length).length;

  const addMissingToWishlist = async (idx: number) => {
    await addWish({
      title: `${series.name} #${idx}`,
      authors: author ? [author] : [],
      genres: books[0]?.genres.slice(0, 1) ?? [],
      seriesId: series.id,
      seriesIndex: idx,
      priority: 'medium',
    });
  };

  const save = async () => {
    await updateSeries(series.id, { name: name.trim() || series.name, total: num(total) });
    setEditing(false);
  };

  const remove = async () => {
    if (confirm(`"${series.name}" serisi silinsin mi? Kitaplar silinmez, sadece seri bağlantıları kalkar.`)) {
      await deleteSeries(series.id);
      navigate('/series', { replace: true });
    }
  };

  return (
    <div>
      <div className="page-head">
        <button className="btn ghost" onClick={() => navigate(-1)}>← Geri</button>
      </div>

      {editing ? (
        <section className="card">
          <div className="grid-2">
            <label className="field"><span>Seri adı</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="field"><span>Toplam kitap</span><input type="number" min={1} value={total} onChange={(e) => setTotal(e.target.value)} placeholder="bilinmiyor" /></label>
          </div>
          <div className="row">
            <button className="btn primary" onClick={save}>Kaydet</button>
            <button className="btn ghost" onClick={() => setEditing(false)}>Vazgeç</button>
          </div>
        </section>
      ) : (
        <div className="page-head">
          <div className="grow">
            <h1>{series.name}</h1>
            <div className="muted">
              {author && `${author} · `}
              {series.total ? `${ownedSlots} / ${series.total} kitap sende` : `${books.length} kitap`}
            </div>
          </div>
          <button className="btn" onClick={() => { setName(series.name); setTotal(series.total ? String(series.total) : ''); setEditing(true); }}>Düzenle</button>
          <button className="btn danger" onClick={remove}>Sil</button>
        </div>
      )}

      {series.total ? (
        <div className="progress mb"><div className="progress-fill" style={{ width: `${Math.min(100, (ownedSlots / series.total) * 100)}%` }} /></div>
      ) : (
        <div className="notice small">Serinin toplam kitap sayısını girersen eksik kitapları gösterebilirim. "Düzenle"ye dokun.</div>
      )}

      <div className="series-slots">
        {sl.map(({ idx, books: owned, wish }) =>
          owned.length ? (
            owned.map((b) => (
              <Link key={b.id} to={`/book/${b.id}`} className="slot owned">
                <span className="slot-num">#{idx}</span>
                <BookCover title={b.title} author={b.authors[0]} url={b.coverUrl} />
                <div className="tile-title">{b.title}</div>
              </Link>
            ))
          ) : wish ? (
            <Link key={idx} to="/wishlist" className="slot wished">
              <span className="slot-num">#{idx}</span>
              <div className="slot-empty">
                <span>🛒</span>
                <span className="small">İstek listende</span>
              </div>
              <div className="tile-title">{wish.title}</div>
            </Link>
          ) : (
            <div key={idx} className="slot missing">
              <span className="slot-num">#{idx}</span>
              <div className="slot-empty">
                <span className="small muted">Eksik</span>
                <button className="btn small" onClick={() => addMissingToWishlist(idx)}>İstek listesine</button>
                <Link className="btn small ghost" to={`/add?series=${series.id}&index=${idx}`}>Aldım, ekle</Link>
              </div>
            </div>
          ),
        )}
      </div>

      {unindexed.length > 0 && (
        <>
          <h2 className="section-title">Sırası belirtilmemiş</h2>
          <div className="book-grid">
            {unindexed.map((b) => (
              <Link key={b.id} to={`/book/${b.id}`} className="book-tile">
                <BookCover title={b.title} author={b.authors[0]} url={b.coverUrl} />
                <div className="tile-title">{b.title}</div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
