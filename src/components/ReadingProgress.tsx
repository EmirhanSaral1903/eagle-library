import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { finishBook, setProgress } from '../db/repository';
import type { Book } from '../db/types';
import { progressPct } from '../services/reading';
import { NoteComposer } from './ReadingNotes';

/** "Okuyorum" durumundaki kitap için ilerleme çubuğu + sayfa girişi + Bitirdim. */
export default function ReadingProgress({ book, compact = false }: { book: Book; compact?: boolean }) {
  const [page, setPage] = useState('');
  const [busy, setBusy] = useState(false);
  const [noting, setNoting] = useState(false);
  const [noted, setNoted] = useState(false);
  const navigate = useNavigate();
  // Bitirince kitap sayfasında puan/inceleme penceresi açılır
  const finished = () => navigate(`/book/${book.id}?review=1`);
  const pct = progressPct(book.currentPage, book.pageCount);
  const cur = book.currentPage ?? 0;

  const save = async () => {
    const n = Number(page);
    if (!page || Number.isNaN(n)) return;
    setBusy(true);
    try {
      await setProgress(book.id, n);
      setPage('');
      if (book.pageCount && n >= book.pageCount && confirm(`"${book.title}" bitti mi? "Okudum" olarak işaretlensin mi?`)) {
        await finishBook(book.id);
        finished();
      }
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (confirm(`"${book.title}" bitti olarak işaretlensin mi?`)) {
      await finishBook(book.id);
      finished();
    }
  };

  return (
    <div className={`reading-progress ${compact ? 'compact' : 'card'}`}>
      {!compact && <h3>Okuma ilerlemesi</h3>}
      <div className="progress" role="progressbar" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100}>
        <div className="progress-fill" style={{ width: `${pct ?? 0}%` }} />
      </div>
      <div className="muted small mt-s">
        {book.pageCount
          ? <>Sayfa <strong>{cur}</strong> / {book.pageCount} · %{pct ?? 0}{cur < book.pageCount ? ` · ${book.pageCount - cur} sayfa kaldı` : ''}</>
          : <>Sayfa <strong>{cur}</strong> · toplam sayfa sayısı girilmemiş</>}
      </div>
      <div className="row mt-s">
        <input
          type="number"
          min={0}
          max={book.pageCount}
          inputMode="numeric"
          placeholder="Kaçıncı sayfadasın?"
          value={page}
          onChange={(e) => setPage(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <button className="btn primary" disabled={!page || busy} onClick={save}>Kaydet</button>
        <button className="btn" onClick={finish}>✓ Bitirdim</button>
        {!noting && <button className="btn ghost" onClick={() => { setNoting(true); setNoted(false); }}>✎ Not</button>}
      </div>
      {noted && !noting && <p className="small muted mt-s">✓ Not eklendi — kitabın sayfasında "Okuma notlarım" altında.</p>}
      {noting && (
        <div className="mt-s">
          <NoteComposer bookId={book.id} page={book.currentPage || undefined} onDone={() => { setNoting(false); setNoted(true); }} />
        </div>
      )}
    </div>
  );
}
