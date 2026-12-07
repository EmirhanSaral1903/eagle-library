import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addToQueue, listBooks, listGenres, listReadingLogs, moveInQueue, removeFromQueue, startReading } from '../db/repository';
import type { Book } from '../db/types';
import BookCover from '../components/BookCover';
import ReadingProgress from '../components/ReadingProgress';
import { currentStreak, pagesThisWeek } from '../services/reading';

type Length = '' | 'short' | 'medium' | 'long';
const LENGTHS: [Length, string][] = [
  ['', 'Fark etmez'],
  ['short', 'Kısa (<200)'],
  ['medium', 'Orta (200-400)'],
  ['long', 'Uzun (400+)'],
];

function fitsLength(b: Book, len: Length) {
  if (!len) return true;
  const p = b.pageCount;
  if (!p) return false;
  return len === 'short' ? p < 200 : len === 'medium' ? p >= 200 && p <= 400 : p > 400;
}

export default function ReadingPage() {
  const books = useLiveQuery(listBooks);
  const logs = useLiveQuery(listReadingLogs) ?? [];
  const genres = useLiveQuery(listGenres, []) ?? [];
  const [genre, setGenre] = useState('');
  const [length, setLength] = useState<Length>('');
  const [pickId, setPickId] = useState<string>();
  const [seen, setSeen] = useState<string[]>([]);

  const queue = useMemo(
    () => (books ?? []).filter((b) => b.queuePos != null).sort((a, b) => a.queuePos! - b.queuePos!),
    [books],
  );

  if (!books) return null;

  const reading = books.filter((b) => b.status === 'reading');
  const pool = books.filter(
    (b) => b.status === 'unread' && b.queuePos == null && (!genre || b.genres.includes(genre)) && fitsLength(b, length),
  );
  const pick = books.find((b) => b.id === pickId);

  const suggest = () => {
    // Daha önce önerilenleri tekrar etmemeye çalış; hepsi görüldüyse baştan başla
    let candidates = pool.filter((b) => !seen.includes(b.id) && b.id !== pickId);
    if (!candidates.length) {
      candidates = pool.filter((b) => b.id !== pickId);
      setSeen([]);
    }
    if (!candidates.length) return setPickId(undefined);
    const b = candidates[Math.floor(Math.random() * candidates.length)];
    setPickId(b.id);
    setSeen((s) => [...s, b.id]);
  };

  const streak = currentStreak(logs);
  const week = pagesThisWeek(logs);

  return (
    <div>
      <div className="page-head"><h1>Okuma</h1></div>

      <div className="tiles">
        <div className="tile card">
          <div className="tile-label">Okuma serisi</div>
          <div className="tile-value">{streak} gün {streak >= 3 ? '🔥' : ''}</div>
          <div className="tile-sub">{streak ? 'Aralıksız okunan gün' : 'Bugün sayfa kaydederek başlat'}</div>
        </div>
        <div className="tile card">
          <div className="tile-label">Bu hafta</div>
          <div className="tile-value">{week.toLocaleString('tr-TR')}</div>
          <div className="tile-sub">sayfa okundu</div>
        </div>
        <div className="tile card">
          <div className="tile-label">Okuma sırası</div>
          <div className="tile-value">{queue.length}</div>
          <div className="tile-sub">kitap bekliyor</div>
        </div>
      </div>

      <h2 className="section-title">Şu an okuduklarım</h2>
      {reading.length === 0 ? (
        <p className="muted small">Şu an okuduğun kitap yok. Aşağıdan bir kitap seç ya da kitabın sayfasında "Okumaya başla"ya bas.</p>
      ) : (
        <div className="book-list">
          {reading.map((b) => (
            <div key={b.id} className="book-row card reading-row">
              <Link to={`/book/${b.id}`}><BookCover title={b.title} url={b.coverUrl} size="sm" /></Link>
              <div className="grow">
                <Link to={`/book/${b.id}`} className="row-title">{b.title}</Link>
                <div className="muted small">{b.authors.join(', ')}</div>
                <ReadingProgress book={b} compact />
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="section-title">Ne okusam?</h2>
      <div className="card">
        <div className="filters">
          <select value={genre} onChange={(e) => { setGenre(e.target.value); setPickId(undefined); }}>
            <option value="">Tüm türler</option>
            {genres.map((g) => <option key={g.id} value={g.name}>{g.name}</option>)}
          </select>
          <select value={length} onChange={(e) => { setLength(e.target.value as Length); setPickId(undefined); }}>
            {LENGTHS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button className="btn primary" disabled={!pool.length} onClick={suggest}>🎲 {pick ? 'Başka öner' : 'Öner'}</button>
        </div>
        <p className="muted small">
          {pool.length ? `${pool.length} okunmamış kitap arasından seçilecek.` : 'Bu filtrelere uyan okunmamış kitap yok.'}
          {length && ' Sayfa sayısı bilinmeyen kitaplar uzunluk filtresinde çıkmaz.'}
        </p>
        {pick && (
          <div className="pick">
            <Link to={`/book/${pick.id}`}><BookCover title={pick.title} author={pick.authors[0]} url={pick.coverUrl} size="lg" /></Link>
            <div className="grow">
              <Link to={`/book/${pick.id}`}><h2 className="pick-title">{pick.title}</h2></Link>
              <p className="muted">{pick.authors.join(', ')}</p>
              <div className="chips mb">{pick.genres.map((g) => <span key={g} className="chip">{g}</span>)}</div>
              {pick.pageCount && <p className="small muted">{pick.pageCount} sayfa</p>}
              <div className="row wrap">
                <button className="btn primary" onClick={async () => { await startReading(pick.id); setPickId(undefined); }}>📖 Okumaya başla</button>
                <button className="btn" onClick={async () => { await addToQueue([pick.id]); setPickId(undefined); }}>＋ Sıraya ekle</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <h2 className="section-title">Okuma sırası</h2>
      {queue.length === 0 ? (
        <p className="muted small">Sıra boş. "Ne okusam?"dan, kitap sayfasından ya da kütüphanede toplu seçimle kitap ekleyebilirsin.</p>
      ) : (
        <ol className="queue">
          {queue.map((b, i) => (
            <li key={b.id} className="card queue-row">
              <span className="queue-num">{i + 1}</span>
              <BookCover title={b.title} url={b.coverUrl} size="sm" />
              <div className="grow">
                <Link to={`/book/${b.id}`} className="row-title">{b.title}</Link>
                <div className="muted small">{b.authors.join(', ')}{b.pageCount ? ` · ${b.pageCount} s.` : ''}</div>
              </div>
              <div className="queue-actions">
                {i === 0 && <button className="btn small primary" onClick={() => startReading(b.id)}>Başla</button>}
                <button className="btn small ghost" disabled={i === 0} onClick={() => moveInQueue(b.id, -1)} aria-label="Yukarı">↑</button>
                <button className="btn small ghost" disabled={i === queue.length - 1} onClick={() => moveInQueue(b.id, 1)} aria-label="Aşağı">↓</button>
                <button className="btn small ghost danger" onClick={() => removeFromQueue(b.id)} aria-label="Sıradan çıkar">✕</button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
