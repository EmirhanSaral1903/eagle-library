import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addGenre, listGenres } from '../db/repository';

interface Props {
  values: string[];
  onChange: (v: string[]) => void;
}

export default function GenrePicker({ values, onChange }: Props) {
  const genres = useLiveQuery(listGenres, []) ?? [];
  const [adding, setAdding] = useState('');
  const toggle = (name: string) =>
    onChange(values.includes(name) ? values.filter((v) => v !== name) : [...values, name]);

  // Listede olmayan ama kitapta olan türleri de göster
  const names = [...new Set([...genres.map((g) => g.name), ...values])].sort((a, b) => a.localeCompare(b, 'tr'));

  const add = async () => {
    const n = adding.trim();
    if (!n) return;
    await addGenre(n);
    if (!values.includes(n)) onChange([...values, n]);
    setAdding('');
  };

  return (
    <div>
      <div className="chips">
        {names.map((n) => (
          <button type="button" key={n} className={`chip ${values.includes(n) ? 'on' : ''}`} onClick={() => toggle(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="row mt-s">
        <input
          value={adding}
          placeholder="Yeni tür ekle…"
          onChange={(e) => setAdding(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <button type="button" className="btn" onClick={add}>Ekle</button>
      </div>
    </div>
  );
}
