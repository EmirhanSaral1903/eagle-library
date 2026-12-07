import { useId, useState } from 'react';

interface Props {
  values: string[];
  onChange: (v: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
}

/** Yazar gibi çoklu serbest metin değerleri için etiket girişi (Enter veya virgül ile ekle). */
export default function TagInput({ values, onChange, suggestions = [], placeholder }: Props) {
  const [text, setText] = useState('');
  const listId = useId();

  const commit = (raw = text) => {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) onChange([...new Set([...values, ...parts])]);
    setText('');
  };

  return (
    <div className="tag-input">
      {values.map((v) => (
        <span key={v} className="chip on">
          {v}
          <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`${v} kaldır`}>
            ×
          </button>
        </span>
      ))}
      <input
        list={listId}
        value={text}
        placeholder={values.length ? '' : placeholder}
        onChange={(e) => (e.target.value.includes(',') ? commit(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); commit(); }
          if (e.key === 'Backspace' && !text && values.length) onChange(values.slice(0, -1));
        }}
        onBlur={() => commit()}
      />
      <datalist id={listId}>
        {suggestions.filter((s) => !values.includes(s)).map((s) => <option key={s} value={s} />)}
      </datalist>
    </div>
  );
}
