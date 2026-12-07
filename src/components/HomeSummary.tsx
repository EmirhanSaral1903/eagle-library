import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSetting, goalKey, listReadingLogs, startReading } from '../db/repository';
import type { Book } from '../db/types';
import { currentStreak, pagesThisWeek, progressPct } from '../services/reading';
import BookCover from './BookCover';

/** Kütüphanenin üstündeki özet: okunan kitap(lar), seri, haftalık sayfa, yıllık hedef. */
export default function HomeSummary({ books }: { books: Book[] }) {
  const year = new Date().getFullYear();
  const logs = useLiveQuery(listReadingLogs) ?? [];
  const goal = useLiveQuery(() => getSetting<number>(goalKey(year)), [year]);

  const reading = books.filter((b) => b.status === 'reading').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const next = books.filter((b) => b.queuePos != null).sort((a, b) => a.queuePos! - b.queuePos!)[0];
  const doneThisYear = books.filter((b) => b.status === 'read' && b.finishedAt?.startsWith(String(year))).length;
  const streak = currentStreak(logs);
  const week = pagesThisWeek(logs);

  return (
    <section className="home-summary card">
      <div className="home-now">
        {reading.length > 0 ? (
          reading.slice(0, 2).map((b) => {
            const pct = progressPct(b.currentPage, b.pageCount);
            return (
              <Link key={b.id} to={`/book/${b.id}`} className="home-book">
                <BookCover title={b.title} url={b.coverUrl} size="sm" />
                <div className="grow">
                  <div className="tile-label">Şu an okuyorsun</div>
                  <div className="row-title">{b.title}</div>
                  <div className="progress home-progress"><div className="progress-fill" style={{ width: `${pct ?? 0}%` }} /></div>
                  <div className="muted small">
                    {b.pageCount ? `Sayfa ${b.currentPage ?? 0} / ${b.pageCount} · %${pct ?? 0}` : `Sayfa ${b.currentPage ?? 0}`}
                  </div>
                </div>
              </Link>
            );
          })
        ) : next ? (
          <div className="home-book">
            <BookCover title={next.title} url={next.coverUrl} size="sm" />
            <div className="grow">
              <div className="tile-label">Sıradaki kitabın</div>
              <Link to={`/book/${next.id}`} className="row-title">{next.title}</Link>
              <div className="mt-s"><button className="btn small primary" onClick={() => startReading(next.id)}>📖 Okumaya başla</button></div>
            </div>
          </div>
        ) : (
          <div className="home-empty">
            <div className="tile-label">Şu an okuduğun kitap yok</div>
            <Link to="/reading" className="btn small primary mt-s">🎲 Ne okusam?</Link>
          </div>
        )}
      </div>
      <div className="home-stats">
        <Link to="/reading" className="home-stat">
          <span className="home-stat-value">{streak}{streak >= 3 ? ' 🔥' : ''}</span>
          <span className="tile-label">gün seri</span>
        </Link>
        <Link to="/reading" className="home-stat">
          <span className="home-stat-value">{week.toLocaleString('tr-TR')}</span>
          <span className="tile-label">sayfa bu hafta</span>
        </Link>
        <Link to="/stats" className="home-stat">
          <span className="home-stat-value">{goal ? `${doneThisYear}/${goal}` : doneThisYear}</span>
          <span className="tile-label">{goal ? `${year} hedefi` : `${year}'de bitirilen`}</span>
        </Link>
      </div>
    </section>
  );
}
