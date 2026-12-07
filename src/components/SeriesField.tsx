import { useLiveQuery } from 'dexie-react-hooks';
import { listSeries } from '../db/repository';

export const NEW_SERIES = '__new__';

export interface SeriesValue {
  /** mevcut seri id'si, NEW_SERIES ya da boş */
  seriesId?: string;
  newName?: string;
  newTotal?: number;
  seriesIndex?: number;
}

interface Props {
  value: SeriesValue;
  onChange: (v: SeriesValue) => void;
}

const num = (v: string) => (v === '' ? undefined : Math.max(1, Math.round(Number(v))));

/** Kitap formundaki seri seçimi: mevcut seri / yeni seri + serideki sıra. */
export default function SeriesField({ value, onChange }: Props) {
  const series = (useLiveQuery(listSeries, []) ?? []).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const set = (p: Partial<SeriesValue>) => onChange({ ...value, ...p });
  const isNew = value.seriesId === NEW_SERIES;

  return (
    <div className="grid-2">
      <label className="field">
        <span>Seri</span>
        <select value={value.seriesId ?? ''} onChange={(e) => set({ seriesId: e.target.value || undefined })} style={{ width: '100%' }}>
          <option value="">— Seri yok —</option>
          {series.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          <option value={NEW_SERIES}>＋ Yeni seri…</option>
        </select>
      </label>
      {value.seriesId && (
        <label className="field">
          <span>Serideki sırası</span>
          <input type="number" min={1} inputMode="numeric" placeholder="ör. 1" value={value.seriesIndex ?? ''} onChange={(e) => set({ seriesIndex: num(e.target.value) })} />
        </label>
      )}
      {isNew && (
        <>
          <label className="field">
            <span>Yeni seri adı</span>
            <input autoFocus value={value.newName ?? ''} placeholder="ör. Vakıf" onChange={(e) => set({ newName: e.target.value })} />
          </label>
          <label className="field">
            <span>Seride toplam kaç kitap var?</span>
            <input type="number" min={1} inputMode="numeric" placeholder="bilmiyorsan boş bırak" value={value.newTotal ?? ''} onChange={(e) => set({ newTotal: num(e.target.value) })} />
          </label>
        </>
      )}
    </div>
  );
}
