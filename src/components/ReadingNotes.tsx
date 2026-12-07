import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addNote, deleteNote, notesForBook, updateNote } from '../db/repository';
import type { ReadingNote } from '../db/types';

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });

/** Kısa not yazma kutusu (sayfa numarası isteğe bağlı). */
export function NoteComposer({ bookId, page, note, onDone }: { bookId: string; page?: number; note?: ReadingNote; onDone: () => void }) {
  const [text, setText] = useState(note?.text ?? '');
  const [p, setP] = useState(note?.page != null ? String(note.page) : page ? String(page) : '');

  const save = async () => {
    if (!text.trim()) return;
    const n = p ? Number(p) : undefined;
    if (note) await updateNote(note.id, text, n);
    else await addNote(bookId, text, n);
    onDone();
  };

  return (
    <div className="note-composer">
      <textarea
        rows={3}
        autoFocus
        placeholder="Aklına gelen düşünce, soru, bağlantı…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === 'Enter' && save()}
      />
      <div className="row">
        <input type="number" min={1} inputMode="numeric" placeholder="Sayfa" value={p} onChange={(e) => setP(e.target.value)} style={{ maxWidth: 100 }} />
        <button className="btn primary" disabled={!text.trim()} onClick={save}>{note ? 'Kaydet' : 'Notu ekle'}</button>
        <button className="btn ghost" onClick={onDone}>Vazgeç</button>
      </div>
    </div>
  );
}

/** Kitap sayfasındaki "Okuma notlarım" bölümü: zaman sırasıyla notlar. */
export default function ReadingNotes({ bookId, currentPage, canAdd }: { bookId: string; currentPage?: number; canAdd: boolean }) {
  const notes = useLiveQuery(() => notesForBook(bookId), [bookId]) ?? [];
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string>();

  if (!notes.length && !canAdd) return null;

  return (
    <section className="notes-section">
      <div className="row">
        <h2 className="section-title grow">Okuma notlarım {notes.length > 0 && <span className="muted small">{notes.length}</span>}</h2>
        {!adding && <button className="btn" onClick={() => setAdding(true)}>✎ Not ekle</button>}
      </div>
      {adding && (
        <div className="card"><NoteComposer bookId={bookId} page={currentPage} onDone={() => setAdding(false)} /></div>
      )}
      {notes.length === 0 && !adding && <p className="muted small">Okurken aklına gelenleri buraya not edebilirsin; sayfa numarasıyla zaman sırasına göre saklanır.</p>}
      <ol className="note-list">
        {notes.map((n) =>
          editingId === n.id ? (
            <li key={n.id} className="card"><NoteComposer bookId={bookId} note={n} onDone={() => setEditingId(undefined)} /></li>
          ) : (
            <li key={n.id} className="note-item">
              <div className="note-meta">
                {n.page != null && <span className="note-page">s. {n.page}</span>}
                <span className="muted small">{fmtDate(n.createdAt)}</span>
              </div>
              <p className="pre note-text">{n.text}</p>
              <div className="note-actions">
                <button className="btn small ghost" onClick={() => setEditingId(n.id)}>Düzenle</button>
                <button className="btn small ghost danger" onClick={() => confirm('Not silinsin mi?') && deleteNote(n.id)}>Sil</button>
              </div>
            </li>
          ),
        )}
      </ol>
    </section>
  );
}
