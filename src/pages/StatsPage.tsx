import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { listBooks, listReadingLogs } from '../db/repository';
import { currentStreak, finishDate, fmtDuration, lastDays, longestStreak, pagesThisWeek, readingPace } from '../services/reading';
import type { Book } from '../db/types';
import GoalCard from '../components/GoalCard';
import BookCover from '../components/BookCover';
import Rating from '../components/Rating';
import { avgRatingBy, avgReadingDays, bookRecords, spendBy, topRated } from '../services/analytics';

interface Row { name: string; value: number }

function countBy(books: Book[], key: (b: Book) => string[] | string | undefined, limit = 10): Row[] {
  const m = new Map<string, number>();
  for (const b of books) {
    const k = key(b);
    for (const v of Array.isArray(k) ? k : k ? [k] : []) m.set(v, (m.get(v) ?? 0) + 1);
  }
  return [...m.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'tr'))
    .slice(0, limit);
}

function lastMonths(books: Book[], n = 12) {
  const out: { name: string; key: string; count: number; spent: number }[] = [];
  const d = new Date();
  d.setDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    const key = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
    out.push({ key, name: x.toLocaleDateString('tr-TR', { month: 'short', year: '2-digit' }), count: 0, spent: 0 });
  }
  for (const b of books) {
    // Satın alma tarihi yoksa eklenme tarihini kullan
    const key = (b.purchaseDate ?? b.createdAt).slice(0, 7);
    const row = out.find((r) => r.key === key);
    if (row) { row.count++; row.spent += b.purchasePrice ?? 0; }
  }
  return out;
}

const fmtNum = (n: number) => n.toLocaleString('tr-TR');
const fmtMoney = (n: number) => n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 });

const tooltipProps = {
  cursor: { fill: 'var(--hover)' },
  contentStyle: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    color: 'var(--text)',
    fontSize: 13,
  },
  labelStyle: { color: 'var(--text)', fontWeight: 600 },
  itemStyle: { color: 'var(--text-2)' },
};

/** Yatay çubuk: tür / yazar / yayınevi sıralaması. Çubuğa tıklayınca o filtreyle kütüphaneyi açar. */
const defaultFmt = (n: number) => `${n} kitap`;

interface RankProps {
  data: Row[];
  /** Değer biçimi (tooltip + çubuk etiketi). Varsayılan: "N kitap" */
  fmt?: (n: number) => string;
  filterKey?: 'genre' | 'author';
  /** Eksenin üst sınırı (ör. puan için 5) */
  max?: number;
  empty?: string;
}

function RankChart({ data, fmt = defaultFmt, filterKey, max, empty = 'Henüz veri yok.' }: RankProps) {
  const navigate = useNavigate();
  if (!data.length) return <p className="muted small">{empty}</p>;
  return (
    <ResponsiveContainer width="100%" height={data.length * 34 + 16}>
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: fmt === defaultFmt ? 32 : 72, top: 4, bottom: 4 }} barCategoryGap={2}>
        <XAxis type="number" hide allowDecimals={false} domain={[0, max ?? 'auto']} />
        <YAxis
          type="category"
          dataKey="name"
          width={130}
          tickLine={false}
          axisLine={false}
          tick={{ fill: 'var(--text-2)', fontSize: 13 }}
          tickFormatter={(v: string) => (v.length > 18 ? v.slice(0, 17) + '…' : v)}
        />
        <Tooltip {...tooltipProps} formatter={(v) => [fmt(Number(v)), '']} separator="" />
        <Bar
          dataKey="value"
          fill="var(--series-1)"
          radius={[0, 4, 4, 0]}
          maxBarSize={22}
          label={{ position: 'right', fill: 'var(--text-2)', fontSize: 12, formatter: (v: unknown) => (fmt === defaultFmt ? String(v) : fmt(Number(v))) }}
          style={{ cursor: filterKey ? 'pointer' : undefined }}
          onClick={(d) => {
            const name = (d as unknown as { payload?: Row }).payload?.name;
            if (filterKey && name) navigate(filterKey === 'author' ? `/author/${encodeURIComponent(name)}` : `/?${filterKey}=${encodeURIComponent(name)}`);
          }}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

function MonthChart({ data, dataKey, fmt }: { data: ReturnType<typeof lastMonths>; dataKey: 'count' | 'spent'; fmt: (n: number) => string }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'var(--text-2)', fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tickLine={false} axisLine={false} width={dataKey === 'spent' ? 56 : 28} allowDecimals={false} tick={{ fill: 'var(--text-2)', fontSize: 11 }} tickFormatter={(v: number) => (dataKey === 'spent' ? fmtNum(v) : String(v))} />
        <Tooltip {...tooltipProps} formatter={(v) => [fmt(Number(v)), '']} separator="" />
        <Bar dataKey={dataKey} fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function DayChart({ data }: { data: ReturnType<typeof lastDays> }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8, bottom: 0 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: 'var(--text-2)', fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} tick={{ fill: 'var(--text-2)', fontSize: 11 }} />
        <Tooltip {...tooltipProps} formatter={(v) => [`${v} sayfa`, '']} separator="" />
        <Bar dataKey="pages" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** "Okunmamışlar ne zaman biter?" — okuma hızına göre tahmin */
function TbrCard({ books, pace }: { books: Book[]; pace?: number }) {
  const unread = books.filter((b) => b.status !== 'read');
  if (!unread.length) return null;
  const known = books.filter((b) => b.pageCount);
  const avgPages = known.length ? known.reduce((s, b) => s + b.pageCount!, 0) / known.length : 250;
  const missing = unread.filter((b) => !b.pageCount).length;
  // Okunmakta olanların okunmuş kısmını düş
  const pages = Math.round(unread.reduce((s, b) => s + (b.pageCount ?? avgPages) - (b.currentPage ?? 0), 0));
  const p = pace && pace >= 1 ? pace : undefined;
  const example = 20;
  const days = pages / (p ?? example);
  return (
    <>
      <h2 className="section-title">Okunmamışlar ne zaman biter?</h2>
      <div className="charts">
        <section className="card tbr">
          <div className="tile-label">Okunmamış yığının</div>
          <div className="tbr-big">{fmtNum(unread.length)} kitap · ~{fmtNum(pages)} sayfa</div>
          {p ? (
            <p>Son okumalarına göre günde ortalama <strong>{Math.round(p)} sayfa</strong> okuyorsun. Bu tempoyla hepsini <strong>{fmtDuration(days)}</strong> içinde, yaklaşık <strong>{finishDate(days)}</strong>'de bitirirsin.</p>
          ) : (
            <p>Henüz yeterli okuma kaydın yok. Örneğin günde <strong>{example} sayfa</strong> okursan hepsini <strong>{fmtDuration(days)}</strong> içinde bitirirsin. Okudukça senin gerçek hızınla hesaplanır.</p>
          )}
          <div className="tbr-paces">
            {[10, 30, 50].map((n) => (
              <div key={n}><span className="muted small">Günde {n} sayfa</span><strong>{fmtDuration(pages / n)}</strong></div>
            ))}
          </div>
          {missing > 0 && <p className="muted small">{missing} kitabın sayfa sayısı bilinmiyor; onlar için ortalama {Math.round(avgPages)} sayfa varsayıldı.</p>}
        </section>
        <section className="card">
          <h3>Okunmamışlar türlere göre</h3>
          <RankChart data={countBy(unread, (b) => b.genres, 10)} filterKey="genre" />
        </section>
      </div>
    </>
  );
}

export default function StatsPage() {
  const books = useLiveQuery(listBooks);
  const logs = useLiveQuery(listReadingLogs) ?? [];
  if (!books) return null;
  if (!books.length) {
    return (
      <div className="empty">
        <div className="empty-icon">📊</div>
        <h2>İstatistik için kitap ekle</h2>
        <Link to="/add" className="btn primary">Kitap ekle</Link>
      </div>
    );
  }

  const read = books.filter((b) => b.status === 'read');
  const reading = books.filter((b) => b.status === 'reading');
  const rated = books.filter((b) => b.rating);
  const totalPages = books.reduce((s, b) => s + (b.pageCount ?? 0), 0);
  const readPages = read.reduce((s, b) => s + (b.pageCount ?? 0), 0);
  const spent = books.reduce((s, b) => s + (b.purchasePrice ?? 0), 0);
  const authors = new Set(books.flatMap((b) => b.authors));
  const avgRating = rated.length ? rated.reduce((s, b) => s + b.rating!, 0) / rated.length : 0;
  const thisYear = String(new Date().getFullYear());
  const readThisYear = read.filter((b) => b.finishedAt?.startsWith(thisYear)).length;
  const months = lastMonths(books);
  const hasPrices = books.some((b) => b.purchasePrice);
  const noGenre = books.filter((b) => !b.genres.length).length;
  const priced = books.filter((b) => b.purchasePrice);
  const avgPrice = priced.length ? spent / priced.length : 0;
  const avgDays = avgReadingDays(books);
  const records = bookRecords(books);
  const best = topRated(books);
  const fmtRating = (n: number) => `${n.toFixed(1)} ★`;

  const tiles: [string, string, string?][] = [
    ['Toplam kitap', fmtNum(books.length)],
    ['Okunan', fmtNum(read.length), `%${Math.round((read.length / books.length) * 100)}`],
    ['Okunuyor', fmtNum(reading.length)],
    ['Okunacak', fmtNum(books.length - read.length - reading.length)],
    [`${thisYear}'de bitirilen`, fmtNum(readThisYear)],
    ['Farklı yazar', fmtNum(authors.size)],
    ['Toplam sayfa', fmtNum(totalPages), `${fmtNum(readPages)} okundu`],
    ['Ortalama puan', avgRating ? avgRating.toFixed(1) + ' ★' : '—', rated.length ? `${rated.length} kitap` : undefined],
    ...(avgDays ? ([['Ortalama okuma süresi', `${Math.round(avgDays)} gün`]] as [string, string][]) : []),
    ...(hasPrices
      ? ([
          ['Toplam harcama', fmtMoney(spent)],
          ['Ortalama kitap fiyatı', fmtMoney(avgPrice), `${priced.length} kitabın fiyatı girili`],
        ] as [string, string, string?][])
      : []),
  ];

  return (
    <div>
      <div className="page-head"><h1>İstatistikler</h1></div>

      <GoalCard books={books} />

      <div className="tiles">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="tile card">
            <div className="tile-label">{label}</div>
            <div className="tile-value">{value}</div>
            {sub && <div className="tile-sub">{sub}</div>}
          </div>
        ))}
      </div>

      <h2 className="section-title">Okuma günlüğü</h2>
      {logs.length === 0 ? (
        <p className="muted small">Okuduğun kitabın sayfasında kaldığın sayfayı kaydettikçe günlük okuma, seri ve haftalık sayfa burada görünür.</p>
      ) : (
        <div className="charts">
          <section className="card">
            <h3>Son 14 günde okunan sayfa</h3>
            <DayChart data={lastDays(logs, 14)} />
          </section>
          <section className="card">
            <div className="tiles mini-tiles">
              <div><div className="tile-label">Şu anki seri</div><div className="tile-value">{currentStreak(logs)} gün</div></div>
              <div><div className="tile-label">En uzun seri</div><div className="tile-value">{longestStreak(logs)} gün</div></div>
              <div><div className="tile-label">Bu hafta</div><div className="tile-value">{fmtNum(pagesThisWeek(logs))}</div><div className="tile-sub">sayfa</div></div>
              <div><div className="tile-label">Toplam kayıtlı</div><div className="tile-value">{fmtNum(logs.reduce((s, l) => s + l.pages, 0))}</div><div className="tile-sub">sayfa</div></div>
            </div>
          </section>
        </div>
      )}

      <TbrCard books={books} pace={readingPace(logs)} />

      <h2 className="section-title">Koleksiyon</h2>
      <div className="charts">
        <section className="card">
          <h3>Türlere göre</h3>
          <RankChart data={countBy(books, (b) => b.genres, 12)} filterKey="genre" />
          {noGenre > 0 && <p className="muted small">{noGenre} kitabın türü girilmemiş.</p>}
        </section>
        <section className="card">
          <h3>En çok kitabı olan yazarlar</h3>
          <RankChart data={countBy(books, (b) => b.authors)} filterKey="author" />
        </section>
        <section className="card">
          <h3>Son 12 ayda eklenen kitaplar</h3>
          <MonthChart data={months} dataKey="count" fmt={(n) => `${n} kitap`} />
        </section>
        {hasPrices && (
          <section className="card">
            <h3>Son 12 ayda harcama</h3>
            <MonthChart data={months} dataKey="spent" fmt={fmtMoney} />
          </section>
        )}
        <section className="card">
          <h3>Yayınevleri</h3>
          <RankChart data={countBy(books, (b) => b.publisher)} />
        </section>
        <section className="card">
          <h3>Raflar</h3>
          <RankChart data={countBy(books, (b) => b.shelf)} empty="Raf konumu girilmiş kitap yok." />
        </section>
      </div>

      {records.length > 0 && (
        <>
          <h2 className="section-title">Rekorlar</h2>
          <div className="records">
            {records.map((r) => (
              <Link key={r.label} to={`/book/${r.book.id}`} className="record card">
                <BookCover title={r.book.title} url={r.book.coverUrl} size="sm" />
                <div className="grow">
                  <div className="tile-label">{r.label}</div>
                  <div className="row-title">{r.book.title}</div>
                  <div className="record-value">{r.value}</div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}

      <h2 className="section-title">Puanlar</h2>
      {rated.length === 0 ? (
        <p className="muted small">Henüz puan verilmiş kitap yok. Kitap detayında "Düzenle" ile 1-5 yıldız verebilirsin.</p>
      ) : (
        <div className="charts">
          <section className="card">
            <h3>En yüksek puanlılar</h3>
            <ol className="top-list">
              {best.map((b) => (
                <li key={b.id}>
                  <Link to={`/book/${b.id}`} className="grow">{b.title}</Link>
                  <Rating value={b.rating} />
                </li>
              ))}
            </ol>
          </section>
          <section className="card">
            <h3>Türlere göre ortalama puan</h3>
            <RankChart data={avgRatingBy(books, (b) => b.genres)} fmt={fmtRating} max={5} filterKey="genre" />
          </section>
          <section className="card">
            <h3>Yazarlara göre ortalama puan</h3>
            <RankChart data={avgRatingBy(books, (b) => b.authors)} fmt={fmtRating} max={5} filterKey="author" />
          </section>
        </div>
      )}

      <h2 className="section-title">Harcama</h2>
      {!hasPrices ? (
        <p className="muted small">Henüz fiyatı girilmiş kitap yok. Kitap eklerken ya da düzenlerken "Satın alma" bölümünden fiyatı girebilirsin.</p>
      ) : (
        <div className="charts">
          <section className="card">
            <h3>Nereden alındı (₺)</h3>
            <RankChart data={spendBy(books, (b) => b.purchasePlace)} fmt={fmtMoney} empty="Alış yeri girilmiş kitap yok." />
          </section>
          <section className="card">
            <h3>Türlere göre harcama (₺)</h3>
            <RankChart data={spendBy(books, (b) => b.genres)} fmt={fmtMoney} filterKey="genre" />
          </section>
          <section className="card">
            <h3>Yayınevlerine göre harcama (₺)</h3>
            <RankChart data={spendBy(books, (b) => b.publisher)} fmt={fmtMoney} empty="Hem yayınevi hem fiyatı girili kitap yok." />
          </section>
        </div>
      )}
    </div>
  );
}
