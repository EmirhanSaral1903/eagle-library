import { useCallback, useState, type ReactNode } from 'react';
import BarcodeScanner from './BarcodeScanner';
import BookCover from './BookCover';
import { lookupByIsbn, searchBooks, type LookupResult } from '../services/bookLookup';

type Mode = 'scan' | 'search';

interface Props {
  /** Uygulamadaki tür adları (internetten gelen kategorileri eşlemek için) */
  known: string[];
  defaultMode?: Mode;
  initialQuery?: string;
  /** ISBN araması bitti. Sonuç yoksa `result` null; `failed` ağ hatası demek. */
  onIsbn: (isbn: string, result: LookupResult | null, failed: boolean) => void;
  /** Arama sonucundan bir kitap seçildi */
  onPick: (result: LookupResult) => void;
  /** Arama sonuçları altında "elle ekle" bağlantısı (verilirse) */
  onManual?: (query: string) => void;
  /** Mod düğmelerinin yanına eklenecek ek düğme (ör. "Elle") */
  extraButton?: ReactNode;
}

/** Barkod tarama + ISBN yazma + isimle arama paneli. */
export default function LookupPanel({ known, defaultMode = 'scan', initialQuery = '', onIsbn, onPick, onManual, extraButton }: Props) {
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [isbnInput, setIsbnInput] = useState('');
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<LookupResult[]>();
  const knownKey = known.join('|');

  const handleIsbn = useCallback(
    async (isbn: string) => {
      setBusy(true);
      setMsg(undefined);
      try {
        onIsbn(isbn, await lookupByIsbn(isbn, known), false);
      } catch {
        onIsbn(isbn, null, true);
      } finally {
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [knownKey, onIsbn],
  );

  const doSearch = async () => {
    if (!query.trim()) return;
    setBusy(true);
    setMsg(undefined);
    try {
      const r = await searchBooks(query, known);
      setResults(r);
      if (!r.length) setMsg('Sonuç bulunamadı.');
    } catch {
      setMsg('Arama yapılamadı. İnternet bağlantını kontrol et.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="segmented wide mb">
        <button className={mode === 'scan' ? 'on' : ''} onClick={() => { setMode('scan'); setMsg(undefined); }}>Barkod</button>
        <button className={mode === 'search' ? 'on' : ''} onClick={() => { setMode('search'); setMsg(undefined); }}>Ara</button>
        {extraButton}
      </div>

      {msg && <div className="notice">{msg}</div>}
      {busy && <div className="notice">Aranıyor…</div>}

      {mode === 'scan' && (
        <>
          {!busy && <BarcodeScanner onDetected={handleIsbn} />}
          <div className="card mt">
            <label className="field">
              <span>ya da ISBN'i yaz</span>
              <div className="row">
                <input
                  inputMode="numeric"
                  placeholder="978…"
                  value={isbnInput}
                  onChange={(e) => setIsbnInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && isbnInput && handleIsbn(isbnInput)}
                />
                <button className="btn primary" disabled={!isbnInput || busy} onClick={() => handleIsbn(isbnInput)}>Bul</button>
              </div>
            </label>
          </div>
        </>
      )}

      {mode === 'search' && (
        <>
          <div className="row">
            <input
              type="search"
              autoFocus
              placeholder="Kitap adı veya yazar…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && doSearch()}
            />
            <button className="btn primary" disabled={busy} onClick={doSearch}>Ara</button>
          </div>
          <div className="book-list mt">
            {results?.map((r, i) => (
              <button key={i} className="book-row card" onClick={() => onPick(r)}>
                <BookCover title={r.title} url={r.coverUrl} size="sm" />
                <div className="grow left">
                  <div className="row-title">{r.title}</div>
                  <div className="muted small">{r.authors?.join(', ')}</div>
                  <div className="muted small">
                    {[r.publisher, r.publishedYear, r.pageCount && `${r.pageCount} s.`].filter(Boolean).join(' · ')}
                  </div>
                </div>
              </button>
            ))}
          </div>
          {onManual && results && results.length > 0 && (
            <p className="center mt">
              <button className="btn ghost" onClick={() => onManual(query)}>Aradığım yok, elle ekle</button>
            </p>
          )}
        </>
      )}
    </div>
  );
}
