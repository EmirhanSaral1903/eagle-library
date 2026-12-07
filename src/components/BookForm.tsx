import { useState, type FormEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { STATUS_LABELS, type BookDraft, type ReadingStatus } from '../db/types';
import { ensureSeries, listBooks } from '../db/repository';
import { allTags } from '../db/types';
import { resizeImage } from '../services/image';
import SeriesField, { NEW_SERIES, type SeriesValue } from './SeriesField';
import BookCover from './BookCover';
import GenrePicker from './GenrePicker';
import Rating from './Rating';
import TagInput from './TagInput';

interface Props {
  initial: BookDraft;
  submitLabel: string;
  onSubmit: (d: BookDraft) => Promise<void>;
  onCancel?: () => void;
  /** İkinci kaydetme düğmesi (ör. "İstek listesine ekle") */
  secondary?: { label: string; onSubmit: (d: BookDraft) => Promise<void> };
}

const today = () => new Date().toISOString().slice(0, 10);

const num = (v: string) => (v === '' ? undefined : Number(v));

export default function BookForm({ initial, submitLabel, onSubmit, onCancel, secondary }: Props) {
  const [d, setD] = useState<BookDraft>(initial);
  const [series, setSeries] = useState<SeriesValue>({ seriesId: initial.seriesId, seriesIndex: initial.seriesIndex });
  const [saving, setSaving] = useState(false);
  const books = useLiveQuery(listBooks, []) ?? [];
  const knownAuthors = [...new Set(books.flatMap((b) => b.authors))].sort((a, b) => a.localeCompare(b, 'tr'));
  const knownPublishers = [...new Set(books.map((b) => b.publisher).filter(Boolean))] as string[];
  const knownPlaces = [...new Set(books.map((b) => b.purchasePlace).filter(Boolean))] as string[];
  const knownShelves = [...new Set(books.map((b) => b.shelf).filter(Boolean))] as string[];

  const set = <K extends keyof BookDraft>(k: K, v: BookDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  const setStatus = (s: ReadingStatus) =>
    setD((p) => ({
      ...p,
      status: s,
      startedAt: s !== 'unread' && !p.startedAt ? today() : p.startedAt,
      finishedAt: s === 'read' && !p.finishedAt ? today() : p.finishedAt,
    }));

  /** Yeni seri seçildiyse önce oluşturur, sonra seri alanlarını taslağa yazar. */
  const finalize = async (): Promise<BookDraft> => {
    let seriesId = series.seriesId;
    if (seriesId === NEW_SERIES) seriesId = series.newName?.trim() ? await ensureSeries(series.newName, series.newTotal) : undefined;
    return { ...d, seriesId, seriesIndex: seriesId ? series.seriesIndex : undefined };
  };

  const run = async (fn: (d: BookDraft) => Promise<void>) => {
    if (!d.title.trim()) return;
    setSaving(true);
    try {
      await fn(await finalize());
    } finally {
      setSaving(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(onSubmit);
  };

  return (
    <form className="book-form" onSubmit={submit}>
      <section className="card form-head">
        <div className="cover-edit">
          <BookCover title={d.title || 'Kitap'} author={d.authors[0]} url={d.coverUrl} size="md" />
          <label className="btn small">
            Fotoğraf
            <input
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) set('coverUrl', await resizeImage(f));
              }}
            />
          </label>
          {d.coverUrl && (
            <button type="button" className="btn small ghost" onClick={() => set('coverUrl', undefined)}>Kaldır</button>
          )}
        </div>
        <div className="grow">
          <label className="field">
            <span>Başlık *</span>
            <input required value={d.title} onChange={(e) => set('title', e.target.value)} />
          </label>
          <label className="field">
            <span>Yazar(lar)</span>
            <TagInput values={d.authors} onChange={(v) => set('authors', v)} suggestions={knownAuthors} placeholder="Yazar adı, Enter" />
          </label>
        </div>
      </section>

      <section className="card">
        <h3>Seri</h3>
        <SeriesField value={series} onChange={setSeries} />
      </section>

      <section className="card">
        <h3>Tür</h3>
        <GenrePicker values={d.genres} onChange={(v) => set('genres', v)} />
      </section>

      <section className="card grid-2">
        <h3 className="span-2">Kitap bilgileri</h3>
        <label className="field">
          <span>Yayınevi</span>
          <input list="publishers" value={d.publisher ?? ''} onChange={(e) => set('publisher', e.target.value || undefined)} />
          <datalist id="publishers">{knownPublishers.map((p) => <option key={p} value={p} />)}</datalist>
        </label>
        <label className="field">
          <span>Sayfa sayısı</span>
          <input type="number" min={0} inputMode="numeric" value={d.pageCount ?? ''} onChange={(e) => set('pageCount', num(e.target.value))} />
        </label>
        <label className="field">
          <span>Basım yılı</span>
          <input type="number" inputMode="numeric" value={d.publishedYear ?? ''} onChange={(e) => set('publishedYear', num(e.target.value))} />
        </label>
        <label className="field">
          <span>ISBN</span>
          <input inputMode="numeric" value={d.isbn ?? ''} onChange={(e) => set('isbn', e.target.value || undefined)} />
        </label>
      </section>

      <section className="card grid-2">
        <h3 className="span-2">Okuma</h3>
        <div className="field span-2">
          <span>Durum</span>
          <div className="segmented">
            {(Object.keys(STATUS_LABELS) as ReadingStatus[]).map((s) => (
              <button type="button" key={s} className={d.status === s ? 'on' : ''} onClick={() => setStatus(s)}>
                {STATUS_LABELS[s]}
              </button>
            ))}
          </div>
        </div>
        <div className="field span-2">
          <span>Puan</span>
          <Rating value={d.rating} onChange={(v) => set('rating', v)} />
        </div>
        {d.status !== 'unread' && (
          <label className="field">
            <span>Başlama tarihi</span>
            <input type="date" value={d.startedAt ?? ''} onChange={(e) => set('startedAt', e.target.value || undefined)} />
          </label>
        )}
        {d.status === 'read' && (
          <label className="field">
            <span>Bitirme tarihi</span>
            <input type="date" value={d.finishedAt ?? ''} onChange={(e) => set('finishedAt', e.target.value || undefined)} />
          </label>
        )}
        {d.status === 'read' && (
          <label className="field span-2">
            <span>İnceleme</span>
            <textarea rows={4} placeholder="Neyi sevdin, neyi sevmedin? Kime önerirsin?" value={d.review ?? ''} onChange={(e) => set('review', e.target.value || undefined)} />
          </label>
        )}
      </section>

      <section className="card grid-2">
        <h3 className="span-2">Satın alma</h3>
        <label className="field">
          <span>Tarih</span>
          <input type="date" value={d.purchaseDate ?? ''} onChange={(e) => set('purchaseDate', e.target.value || undefined)} />
        </label>
        <label className="field">
          <span>Fiyat (₺)</span>
          <input type="number" min={0} step="0.01" inputMode="decimal" value={d.purchasePrice ?? ''} onChange={(e) => set('purchasePrice', num(e.target.value))} />
        </label>
        <label className="field span-2">
          <span>Nereden</span>
          <input list="places" value={d.purchasePlace ?? ''} onChange={(e) => set('purchasePlace', e.target.value || undefined)} />
          <datalist id="places">{knownPlaces.map((p) => <option key={p} value={p} />)}</datalist>
        </label>
      </section>

      <section className="card">
        <h3>Raf, etiketler ve notlar</h3>
        <label className="field">
          <span>Raf konumu</span>
          <input list="shelves" placeholder="ör. Salon - 2. raf" value={d.shelf ?? ''} onChange={(e) => set('shelf', e.target.value || undefined)} />
          <datalist id="shelves">{knownShelves.map((p) => <option key={p} value={p} />)}</datalist>
        </label>
        <div className="field">
          <span>Etiketler</span>
          <TagInput values={d.tags ?? []} onChange={(v) => set('tags', v)} suggestions={allTags(books)} placeholder="ör. favori, imzalı, hediye — Enter" />
        </div>
        <label className="field">
          <span>Notlar</span>
          <textarea rows={4} value={d.notes ?? ''} onChange={(e) => set('notes', e.target.value || undefined)} />
        </label>
      </section>

      <div className="form-actions">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Vazgeç</button>}
        {secondary && (
          <button type="button" className="btn" disabled={saving || !d.title.trim()} onClick={() => run(secondary.onSubmit)}>
            {secondary.label}
          </button>
        )}
        <button type="submit" className="btn primary" disabled={saving || !d.title.trim()}>
          {saving ? 'Kaydediliyor…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
