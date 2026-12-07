interface Props {
  value?: number;
  onChange?: (v: number | undefined) => void;
}

export default function Rating({ value = 0, onChange }: Props) {
  return (
    <span className={`rating ${onChange ? 'editable' : ''}`} aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button
            key={n}
            type="button"
            className={n <= value ? 'on' : ''}
            onClick={() => onChange(n === value ? undefined : n)}
            aria-label={`${n} yıldız`}
          >
            ★
          </button>
        ) : (
          <span key={n} className={n <= value ? 'on' : ''}>★</span>
        ),
      )}
    </span>
  );
}
