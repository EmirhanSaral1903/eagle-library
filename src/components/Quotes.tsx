import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addQuote, deleteQuote, updateQuote, type QuoteDraft } from '../db/repository';
import type { Book, Quote } from '../db/types';
import { resizeImage } from '../services/image';

/** Alıntı ekleme/düzenleme formu: metin ve/veya sayfa fotoğrafı + sayfa no + yorum. */
export function QuoteEditor({ bookId, quote, onDone }: { bookId: string; quote?: Quote; onDone: () => void }) {
  const [d, setD] = useState<QuoteDraft>(
    quote ? { bookId, text: quote.text, imageData: quote.imageData, page: quote.page, comment: quote.comment } : { bookId },
  );
  const [busy, setBusy] = useState(false);
  const valid = !!(d.text?.trim() || d.imageData);

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      if (quote) await updateQuote(quote.id, d);
      else await addQuote(d);
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="quote-editor">
      <label className="field">
        <span>Alıntı</span>
        <textarea rows={4} autoFocus placeholder="Beğendiğin cümleyi yaz…" value={d.text ?? ''} onChange={(e) => setD({ ...d, text: e.target.value })} />
      </label>
      {d.imageData ? (
        <div className="quote-photo-edit">
          <img src={d.imageData} alt="Sayfa fotoğrafı" />
          <button type="button" className="btn small ghost danger" onClick={() => setD({ ...d, imageData: undefined })}>Fotoğrafı kaldır</button>
        </div>
      ) : (
        <label className="btn small mb">
          📷 Sayfanın fotoğrafını ekle
          <input
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setD({ ...d, imageData: await resizeImage(f, 1200, 0.75) });
            }}
          />
        </label>
      )}
      <div className="grid-2">
        <label className="field">
          <span>Sayfa</span>
          <input type="number" min={1} inputMode="numeric" value={d.page ?? ''} onChange={(e) => setD({ ...d, page: e.target.value ? Number(e.target.value) : undefined })} />
        </label>
        <label className="field">
          <span>Yorumun (isteğe bağlı)</span>
          <input value={d.comment ?? ''} onChange={(e) => setD({ ...d, comment: e.target.value })} />
        </label>
      </div>
      <div className="row">
        <button className="btn primary" disabled={!valid || busy} onClick={save}>{quote ? 'Kaydet' : 'Alıntıyı ekle'}</button>
        <button className="btn ghost" onClick={onDone}>Vazgeç</button>
      </div>
    </div>
  );
}

/** Tek alıntı kartı. `book` verilirse kitap bağlantısı gösterilir. */
export function QuoteCard({ quote, book, editable = true }: { quote: Quote; book?: Book; editable?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [zoom, setZoom] = useState(false);

  if (editing) {
    return (
      <div className="card">
        <QuoteEditor bookId={quote.bookId} quote={quote} onDone={() => setEditing(false)} />
      </div>
    );
  }

  return (
    <figure className="card quote">
      {quote.text && <blockquote>{quote.text}</blockquote>}
      {quote.imageData && (
        <img className={`quote-photo ${zoom ? 'zoom' : ''}`} src={quote.imageData} alt="Alıntı sayfası" onClick={() => setZoom(!zoom)} />
      )}
      {quote.comment && <p className="quote-comment">💭 {quote.comment}</p>}
      <figcaption>
        <span className="grow">
          {book && (
            <>
              — <Link to={`/book/${book.id}`}>{book.title}</Link>
              {book.authors[0] && <span className="muted">, {book.authors[0]}</span>}
            </>
          )}
          {quote.page && <span className="muted">{book ? ' · ' : ''}s. {quote.page}</span>}
        </span>
        {editable && (
          <>
            <button className="btn small ghost" onClick={() => setEditing(true)}>Düzenle</button>
            <button className="btn small ghost danger" onClick={() => confirm('Alıntı silinsin mi?') && deleteQuote(quote.id)}>Sil</button>
          </>
        )}
      </figcaption>
    </figure>
  );
}
