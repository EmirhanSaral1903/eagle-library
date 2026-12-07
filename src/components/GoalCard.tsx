import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getSetting, goalKey, setSetting } from '../db/repository';
import type { Book } from '../db/types';

const DAY = 86_400_000;

/** Yıllık okuma hedefi: ilerleme, beklenen tempo ve kalan süreye göre aylık gereken kitap. */
export default function GoalCard({ books }: { books: Book[] }) {
  const now = new Date();
  const year = now.getFullYear();
  const goal = useLiveQuery(() => getSetting<number>(goalKey(year)), [year], null);
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState('');

  if (goal === null) return null;

  const done = books.filter((b) => b.status === 'read' && b.finishedAt?.startsWith(String(year))).length;

  const save = async () => {
    const n = Math.round(Number(input));
    await setSetting(goalKey(year), n > 0 ? n : undefined);
    setEditing(false);
  };

  const editor = (
    <div className="row mt-s">
      <input
        type="number"
        min={1}
        inputMode="numeric"
        autoFocus
        placeholder="ör. 24"
        value={input}
        style={{ maxWidth: 120 }}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && save()}
      />
      <span className="muted">kitap</span>
      <button className="btn primary" onClick={save}>Kaydet</button>
      {goal && <button className="btn ghost" onClick={() => setEditing(false)}>Vazgeç</button>}
    </div>
  );

  if (!goal || editing) {
    return (
      <section className="card goal">
        <h3>{year} okuma hedefi</h3>
        {!goal && !editing ? (
          <>
            <p className="muted small">Bu yıl kaç kitap okumak istiyorsun? Bitirdiğin kitaplar ("Okudum" + bitirme tarihi) otomatik sayılır.</p>
            <button className="btn primary" onClick={() => { setInput(''); setEditing(true); }}>Hedef belirle</button>
          </>
        ) : (
          editor
        )}
      </section>
    );
  }

  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  const elapsed = (now.getTime() - start) / (end - start);
  const expected = goal * elapsed;
  const diff = Math.round(done - expected);
  const pct = Math.min(100, (done / goal) * 100);
  const remaining = Math.max(0, goal - done);
  const daysLeft = Math.ceil((end - now.getTime()) / DAY);
  const monthsLeft = daysLeft / 30.4;

  let pace: string;
  if (done >= goal) pace = `Hedefe ulaştın! 🎉 ${done > goal ? `Hedefin ${done - goal} kitap üstündesin.` : ''}`;
  else if (diff > 0) pace = `Hedefin ${diff} kitap önündesin.`;
  else if (diff < 0) pace = `Hedefin ${-diff} kitap gerisindesin.`;
  else pace = 'Tam hedef temposundasın.';

  return (
    <section className="card goal">
      <div className="row">
        <h3 className="grow" style={{ margin: 0 }}>{year} okuma hedefi</h3>
        <button className="btn small ghost" onClick={() => { setInput(String(goal)); setEditing(true); }}>Değiştir</button>
      </div>
      <div className="goal-count">
        <strong>{done}</strong> <span className="muted">/ {goal} kitap</span>
      </div>
      <div className="progress" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={goal}>
        <div className="progress-fill" style={{ width: `${pct}%` }} />
        <div className="progress-marker" style={{ left: `${elapsed * 100}%` }} title={`Bugün itibarıyla beklenen: ${expected.toFixed(1)}`} />
      </div>
      <p className="small" style={{ marginBottom: 0 }}>
        {pace}
        {remaining > 0 && (
          <span className="muted">
            {' '}Kalan {remaining} kitap için {daysLeft} gün var
            {monthsLeft >= 1 ? ` — ayda ~${(remaining / monthsLeft).toFixed(1)} kitap.` : '.'}
          </span>
        )}
      </p>
    </section>
  );
}
