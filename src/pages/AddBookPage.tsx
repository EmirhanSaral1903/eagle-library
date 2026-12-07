import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import BookForm from '../components/BookForm';
import LookupPanel from '../components/LookupPanel';
import { addBook, addWish, deleteWish, findWishByIsbn, getWish, listBooks, listGenres } from '../db/repository';
import { findDuplicate } from '../services/duplicates';
import { emptyDraft, type Book, type BookDraft, type WishItem } from '../db/types';
import type { LookupResult } from '../services/bookLookup';

function toDraft(r: Partial<LookupResult>): BookDraft {
  const { source: _s, ...rest } = r as LookupResult;
  return { ...emptyDraft(), ...rest, authors: rest.authors ?? [], genres: rest.genres ?? [] };
}

const today = () => new Date().toISOString().slice(0, 10);

/**
 * İnternetten gelen bilgileri mevcut taslağa yazar. Kitap bilgileri (başlık, yazar, kapak…)
 * güncellenir; seri, okuma, satın alma ve raf bilgileri korunur. Boş gelen alanlar eskisini silmez.
 */
function mergeLookup(d: BookDraft, r: LookupResult): BookDraft {
  const out = { ...d, title: r.title };
  if (r.authors?.length) out.authors = r.authors;
  if (r.genres?.length) out.genres = [...new Set([...r.genres, ...d.genres])];
  for (const k of ['publisher', 'pageCount', 'publishedYear', 'isbn', 'coverUrl', 'description'] as const) {
    if (r[k] != null && r[k] !== '') (out as Record<string, unknown>)[k] = r[k];
  }
  return out;
}

/** "Vakıf #2" gibi geçici başlıklardan arama metni üretir. */
const searchHint = (d: BookDraft) => [d.title.replace(/\s*#\d+\s*$/, ''), d.authors[0]].filter(Boolean).join(' ');

function wishToDraft(w: WishItem): BookDraft {
  const { id: _i, createdAt: _c, priority: _p, ...rest } = w;
  return { ...emptyDraft(), ...rest, purchaseDate: today() };
}

/**
 * URL parametreleri:
 *  ?wish=<id>               istek listesindeki kitabı "aldım" -> kütüphaneye ekle
 *  ?to=wish                 öncelikli kaydetme hedefi istek listesi
 *  ?series=<id>&index=<n>   seriden eksik kitap ekleme (seri bilgisi önceden dolu)
 */
export default function AddBookPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toWish = params.get('to') === 'wish';
  const presetSeries = params.get('series') ?? undefined;
  const presetIndex = params.get('index') ? Number(params.get('index')) : undefined;
  const [wish, setWish] = useState<WishItem>();
  const genres = useLiveQuery(listGenres, []) ?? [];
  const books = useLiveQuery(listBooks, []) ?? [];
  // Barkod geri çağrısı kitap listesi değişince yeniden kurulmasın (kamera yeniden başlamasın) diye ref
  const booksRef = useRef(books);
  booksRef.current = books;
  const [draft, setDraft] = useState<BookDraft | null>(null);
  const [duplicate, setDuplicate] = useState<Book>();
  const [msg, setMsg] = useState<string>();
  const [scanKey, setScanKey] = useState(0);
  // "Aldım" ekranında bilgileri internetten getirme paneli
  const [fillOpen, setFillOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const known = genres.map((g) => g.name);

  /** Taslağa seri ön ayarını uygular ve istek listesinde eşleşen kitabı bulur. */
  const openDraft = useCallback(
    async (d: BookDraft) => {
      if (presetSeries && !d.seriesId) d = { ...d, seriesId: presetSeries, seriesIndex: presetIndex };
      if (d.isbn) {
        const w = await findWishByIsbn(d.isbn);
        if (w) setWish(w);
      }
      setDraft(d);
    },
    [presetSeries, presetIndex],
  );

  // İstek listesinden "Aldım" ile gelindiyse taslağı doğrudan aç
  useEffect(() => {
    const id = params.get('wish');
    if (!id) return;
    getWish(id).then((w) => {
      if (!w) return;
      setWish(w);
      setDraft(wishToDraft(w));
      setFillOpen(!w.isbn); // ISBN'siz (ör. seriden eklenmiş) kayıtlarda paneli açık başlat
    });
  }, [params]);

  /** Ana ekranda ISBN sonucu -> yeni taslak */
  const handleIsbn = useCallback(
    async (isbn: string, r: LookupResult | null, failed: boolean) => {
      setDuplicate(findDuplicate(booksRef.current, { title: r?.title ?? '', authors: r?.authors, isbn }));
      if (r) {
        setMsg(undefined);
        await openDraft(toDraft(r));
      } else {
        setMsg(failed ? 'İnternet bağlantısı yok ya da servis yanıt vermedi. Elle doldurabilirsin.' : `${isbn} için bilgi bulunamadı. Bilgileri elle doldurabilirsin.`);
        await openDraft({ ...emptyDraft(), isbn });
      }
    },
    [openDraft],
  );

  const pick = async (r: LookupResult) => {
    setDuplicate(findDuplicate(books, r));
    await openDraft(toDraft(r));
  };

  /** "Aldım" ekranında bulunan bilgiyi mevcut taslağa uygula */
  const applyFill = async (r: LookupResult | null, isbn?: string, failed = false) => {
    if (!draft) return;
    const lookupIsbn = r?.isbn ?? isbn;
    setDuplicate(findDuplicate(books, { title: r?.title ?? draft.title, authors: r?.authors ?? draft.authors, isbn: lookupIsbn }));
    if (r) {
      setDraft(mergeLookup(draft, r));
      setMsg('Bilgiler internetten güncellendi. Kontrol edip kaydedebilirsin.');
    } else {
      setDraft({ ...draft, isbn: isbn ?? draft.isbn });
      setMsg(failed ? 'İnternet bağlantısı yok ya da servis yanıt vermedi.' : `${isbn} için bilgi bulunamadı; ISBN forma eklendi.`);
    }
    setFormKey((k) => k + 1); // formu yeni taslakla yeniden kur
    setFillOpen(false);
  };

  const saveToLibrary = async (d: BookDraft) => {
    // Elle girilenler dahil: kaydetmeden önce son bir kontrol
    const dup = findDuplicate(books, d);
    if (dup && !confirm(`"${dup.title}" kütüphanende zaten var. Yine de ikinci kopya olarak eklensin mi?`)) return;
    const id = await addBook(d);
    if (wish) await deleteWish(wish.id); // alındı -> istek listesinden çıkar
    navigate(`/book/${id}`, { replace: true });
  };

  const saveToWishlist = async (d: BookDraft) => {
    const dup = findDuplicate(books, d);
    if (dup && !confirm(`"${dup.title}" zaten kütüphanende var. Yine de istek listesine eklensin mi?`)) return;
    await addWish({
      title: d.title,
      authors: d.authors,
      genres: d.genres,
      publisher: d.publisher,
      pageCount: d.pageCount,
      publishedYear: d.publishedYear,
      isbn: d.isbn,
      coverUrl: d.coverUrl,
      description: d.description,
      seriesId: d.seriesId,
      seriesIndex: d.seriesIndex,
      priority: 'medium',
    });
    navigate('/wishlist', { replace: true });
  };

  const fromWish = !!params.get('wish');
  const primary = toWish && !fromWish
    ? { label: 'İstek listesine ekle', onSubmit: saveToWishlist }
    : { label: 'Kütüphaneye ekle', onSubmit: saveToLibrary };
  const secondary = fromWish || wish
    ? undefined
    : toWish
      ? { label: 'Kütüphaneye ekle', onSubmit: saveToLibrary }
      : { label: 'İstek listesine ekle', onSubmit: saveToWishlist };

  const reset = () => {
    if (fromWish) { navigate(-1); return; }
    setWish(undefined);
    setDraft(null);
    setDuplicate(undefined);
    setMsg(undefined);
    setScanKey((k) => k + 1);
  };

  if (draft) {
    return (
      <div>
        <div className="page-head">
          <button className="btn ghost" onClick={reset}>← Geri</button>
          <h1>Kitabı kaydet</h1>
        </div>
        {fromWish && (
          fillOpen ? (
            <section className="card fill-panel">
              <div className="row mb">
                <h3 className="grow" style={{ margin: 0 }}>Kitabın bilgilerini getir</h3>
                <button className="btn small ghost" onClick={() => setFillOpen(false)}>Kapat</button>
              </div>
              <p className="muted small">
                Elindeki kitabın barkodunu okut ya da adıyla ara; başlık, yazar, kapak ve sayfa bilgileri güncellenir.
                Seri, alış tarihi gibi bilgilerin korunur.
              </p>
              <LookupPanel
                known={known}
                defaultMode={draft.isbn ? 'search' : 'scan'}
                initialQuery={searchHint(draft)}
                onIsbn={(isbn, r, failed) => applyFill(r, isbn, failed)}
                onPick={(r) => applyFill(r)}
              />
            </section>
          ) : (
            <p className="mb">
              <button className="btn" onClick={() => setFillOpen(true)}>🔎 Bilgileri barkod / arama ile güncelle</button>
            </p>
          )
        )}
        {msg && <div className="notice">{msg}</div>}
        {wish && (
          <div className="notice">
            {fromWish ? 'İstek listendeki kitap' : 'Bu kitap istek listende'} — kütüphaneye eklediğinde listeden çıkarılacak.
          </div>
        )}
        {duplicate && (
          <div className="notice warn">
            Bu kitap kütüphanende zaten var: <Link to={`/book/${duplicate.id}`}>{duplicate.title}</Link>. Yine de ekleyebilirsin.
          </div>
        )}
        <BookForm key={formKey} initial={draft} submitLabel={primary.label} onSubmit={primary.onSubmit} secondary={secondary} onCancel={reset} />
      </div>
    );
  }

  return (
    <div>
      <div className="page-head"><h1>{toWish ? 'İstek listesine ekle' : 'Kitap ekle'}</h1></div>
      {msg && <div className="notice">{msg}</div>}
      <LookupPanel
        key={scanKey}
        known={known}
        onIsbn={handleIsbn}
        onPick={pick}
        onManual={(q) => openDraft({ ...emptyDraft(), title: q })}
        extraButton={<button onClick={() => openDraft(emptyDraft())}>Elle</button>}
      />
    </div>
  );
}
