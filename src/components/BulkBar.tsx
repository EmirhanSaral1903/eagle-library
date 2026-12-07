import { addToQueue, bulkModify, bulkSetStatus, deleteBooks } from '../db/repository';
import { STATUS_LABELS, type Book, type ReadingStatus } from '../db/types';

interface Props {
  selected: Book[];
  allGenres: string[];
  allTags: string[];
  visibleCount: number;
  onSelectAll: () => void;
  onClear: () => void;
  onDone: () => void;
}

/** Kütüphanede çoklu seçim yapıldığında altta görünen işlem çubuğu. */
export default function BulkBar({ selected, allGenres, allTags, visibleCount, onSelectAll, onClear, onDone }: Props) {
  const ids = selected.map((b) => b.id);
  const n = ids.length;
  const genresInSelection = [...new Set(selected.flatMap((b) => b.genres))].sort((a, b) => a.localeCompare(b, 'tr'));

  const addGenre = (g: string) => g && bulkModify(ids, (b) => ({ genres: b.genres.includes(g) ? b.genres : [...b.genres, g] }));
  const removeGenre = (g: string) => g && bulkModify(ids, (b) => ({ genres: b.genres.filter((x) => x !== g) }));
  const tagsInSelection = [...new Set(selected.flatMap((b) => b.tags ?? []))].sort((a, b) => a.localeCompare(b, 'tr'));
  const addTag = (t: string) => {
    const v = t.trim();
    if (v) bulkModify(ids, (b) => ({ tags: (b.tags ?? []).includes(v) ? b.tags : [...(b.tags ?? []), v] }));
  };
  const removeTag = (t: string) => t && bulkModify(ids, (b) => ({ tags: (b.tags ?? []).filter((x) => x !== t) }));
  const setStatus = (s: string) => s && bulkSetStatus(ids, s as ReadingStatus);
  const remove = async () => {
    if (confirm(`${n} kitap kütüphaneden silinsin mi? Alıntıları ve okuma kayıtları da silinir. Bu geri alınamaz.`)) {
      await deleteBooks(ids);
      onClear();
    }
  };

  return (
    <div className="bulk-bar">
      <div className="bulk-head">
        <strong>{n} seçili</strong>
        {n < visibleCount
          ? <button className="btn small ghost" onClick={onSelectAll}>Tümünü seç ({visibleCount})</button>
          : <button className="btn small ghost" onClick={onClear}>Seçimi temizle</button>}
        <button className="btn small" onClick={onDone}>Bitti</button>
      </div>
      <div className="bulk-actions">
        {/* value="" -> her seçimden sonra açılır menü başa döner */}
        <select value="" disabled={!n} onChange={(e) => addGenre(e.target.value)}>
          <option value="">＋ Tür ekle…</option>
          {allGenres.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select value="" disabled={!n || !genresInSelection.length} onChange={(e) => removeGenre(e.target.value)}>
          <option value="">− Tür çıkar…</option>
          {genresInSelection.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select value="" disabled={!n} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Durum…</option>
          {(Object.keys(STATUS_LABELS) as ReadingStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
        </select>
        <select value="" disabled={!n} onChange={(e) => {
          const v = e.target.value === '__new__' ? prompt('Yeni etiket adı:') ?? '' : e.target.value;
          addTag(v);
        }}>
          <option value="">＋ Etiket ekle…</option>
          {allTags.map((t) => <option key={t} value={t}>#{t}</option>)}
          <option value="__new__">Yeni etiket…</option>
        </select>
        {tagsInSelection.length > 0 && (
          <select value="" disabled={!n} onChange={(e) => removeTag(e.target.value)}>
            <option value="">− Etiket çıkar…</option>
            {tagsInSelection.map((t) => <option key={t} value={t}>#{t}</option>)}
          </select>
        )}
        <button className="btn small" disabled={!n} onClick={() => addToQueue(ids)}>Sıraya ekle</button>
        <button className="btn small danger" disabled={!n} onClick={remove}>Sil</button>
      </div>
    </div>
  );
}
