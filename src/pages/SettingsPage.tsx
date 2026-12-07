import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTheme, type ThemePref } from '../theme';
import { addGenre, deleteGenre, exportAll, importAll, listBooks, listGenres, renameGenre } from '../db/repository';
import { STATUS_LABELS, type Book } from '../db/types';

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(books: Book[]) {
  const cols: [string, (b: Book) => unknown][] = [
    ['Başlık', (b) => b.title],
    ['Yazar', (b) => b.authors.join('; ')],
    ['Tür', (b) => b.genres.join('; ')],
    ['Yayınevi', (b) => b.publisher],
    ['Sayfa', (b) => b.pageCount],
    ['Basım yılı', (b) => b.publishedYear],
    ['ISBN', (b) => b.isbn],
    ['Durum', (b) => STATUS_LABELS[b.status]],
    ['Puan', (b) => b.rating],
    ['Başlama', (b) => b.startedAt],
    ['Bitirme', (b) => b.finishedAt],
    ['Alış tarihi', (b) => b.purchaseDate],
    ['Fiyat', (b) => b.purchasePrice],
    ['Nereden', (b) => b.purchasePlace],
    ['Raf', (b) => b.shelf],
    ['Notlar', (b) => b.notes],
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [cols.map(([h]) => esc(h)).join(';'), ...books.map((b) => cols.map(([, f]) => esc(f(b))).join(';'))];
  return '﻿' + lines.join('\r\n'); // BOM: Excel Türkçe karakterleri doğru açsın
}

const stamp = () => new Date().toISOString().slice(0, 10);

export default function SettingsPage() {
  const [theme, setTheme] = useTheme();
  const genres = useLiveQuery(listGenres, []) ?? [];
  const books = useLiveQuery(listBooks, []) ?? [];
  const [newGenre, setNewGenre] = useState('');
  const [msg, setMsg] = useState<string>();

  const usage = (name: string) => books.filter((b) => b.genres.includes(name)).length;

  return (
    <div>
      <div className="page-head"><h1>Ayarlar</h1></div>
      {msg && <div className="notice">{msg}</div>}

      <section className="card">
        <h3>Görünüm</h3>
        <div className="segmented">
          {([['system', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']] as [ThemePref, string][]).map(([k, l]) => (
            <button key={k} className={theme === k ? 'on' : ''} onClick={() => setTheme(k)}>{l}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h3>Yedekleme</h3>
        <p className="muted small">
          Veriler yalnızca bu cihazda, bu tarayıcıda saklanıyor. Düzenli olarak yedek almanı öneririm;
          yedeği başka cihazda içe aktarabilirsin.
        </p>
        <div className="row wrap">
          <button className="btn primary" onClick={async () => download(`kutuphanem-${stamp()}.json`, JSON.stringify(await exportAll(), null, 1), 'application/json')}>
            Yedeği indir (JSON)
          </button>
          <label className="btn">
            Yedeği yükle
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const n = await importAll(JSON.parse(await f.text()));
                  setMsg(`${n} kitap içe aktarıldı.`);
                } catch (err) {
                  setMsg(`İçe aktarılamadı: ${(err as Error).message}`);
                }
              }}
            />
          </label>
          <button className="btn" disabled={!books.length} onClick={() => download(`kutuphanem-${stamp()}.csv`, toCsv(books), 'text/csv;charset=utf-8')}>
            Excel'e aktar (CSV)
          </button>
        </div>
      </section>

      <section className="card">
        <h3>Türler</h3>
        <div className="row mb">
          <input
            value={newGenre}
            placeholder="Yeni tür…"
            onChange={(e) => setNewGenre(e.target.value)}
            onKeyDown={async (e) => { if (e.key === 'Enter') { await addGenre(newGenre); setNewGenre(''); } }}
          />
          <button className="btn" onClick={async () => { await addGenre(newGenre); setNewGenre(''); }}>Ekle</button>
        </div>
        <ul className="genre-list">
          {genres.map((g) => {
            const n = usage(g.name);
            return (
              <li key={g.id}>
                <span className="grow">{g.name} <span className="muted small">({n})</span></span>
                <button
                  className="btn small ghost"
                  onClick={async () => {
                    const name = prompt('Yeni ad:', g.name);
                    if (name) await renameGenre(g.id, name);
                  }}
                >
                  Yeniden adlandır
                </button>
                <button
                  className="btn small ghost danger"
                  onClick={async () => {
                    if (confirm(n ? `"${g.name}" ${n} kitapta kullanılıyor. Listeden kaldırılsın mı? (Kitaplardaki tür etiketi kalır)` : `"${g.name}" silinsin mi?`)) {
                      await deleteGenre(g.id);
                    }
                  }}
                >
                  Sil
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
