import { useState } from 'react';
import { bulkModify } from '../db/repository';
import type { Book } from '../db/types';
import Rating from './Rating';

/** Bitirilen kitap için puan + kısa inceleme. */
export default function ReviewEditor({ book, celebrate = false, onDone }: { book: Book; celebrate?: boolean; onDone: () => void }) {
  const [rating, setRating] = useState(book.rating);
  const [review, setReview] = useState(book.review ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    await bulkModify([book.id], () => ({ rating, review: review.trim() || undefined }));
    onDone();
  };

  return (
    <div className="card review-editor">
      {celebrate ? (
        <>
          <h3>🎉 Tebrikler, bitirdin!</h3>
          <p className="muted small">Nasıldı? Puan ver, aklında kalanları birkaç cümleyle yaz. İstersen sonra da yazabilirsin.</p>
        </>
      ) : (
        <h3>İncelemem</h3>
      )}
      <div className="field">
        <span>Puan</span>
        <Rating value={rating} onChange={setRating} />
      </div>
      <label className="field">
        <span>İnceleme</span>
        <textarea rows={5} autoFocus placeholder="Neyi sevdin, neyi sevmedin? Kime önerirsin?" value={review} onChange={(e) => setReview(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={save}>Kaydet</button>
        <button className="btn ghost" onClick={onDone}>{celebrate ? 'Şimdi değil' : 'Vazgeç'}</button>
      </div>
    </div>
  );
}
