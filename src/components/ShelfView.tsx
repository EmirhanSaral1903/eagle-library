import { Link } from 'react-router-dom';
import type { Book } from '../db/types';
import BookCover, { coverColor, hash } from './BookCover';

export type ShelfStyle = 'spine' | 'cover';

export const UNSHELVED = 'Türü girilmemiş';

/** Kitapları ilk türlerine göre raflara ayırır; raflar kitap sayısına göre sıralanır. */
export function groupByGenre(books: Book[]): [string, Book[]][] {
  const m = new Map<string, Book[]>();
  for (const b of books) {
    const g = b.genres[0] ?? UNSHELVED;
    if (!m.has(g)) m.set(g, []);
    m.get(g)!.push(b);
  }
  return [...m.entries()].sort(
    ([a, x], [b, y]) =>
      (a === UNSHELVED ? 1 : 0) - (b === UNSHELVED ? 1 : 0) || y.length - x.length || a.localeCompare(b, 'tr'),
  );
}

/** Sayfa sayısına göre sırt kalınlığı (px) */
function spineWidth(pages?: number) {
  if (!pages) return 30;
  return Math.round(Math.min(56, Math.max(20, 14 + pages / 18)));
}

/** Başlığa göre hafif değişen kitap boyu — raf doğal görünsün */
const spineHeight = (b: Book) => 168 + (hash(b.id) % 5) * 9;

function Spine({ book }: { book: Book }) {
  const color = coverColor(book.title);
  const width = spineWidth(book.pageCount);
  return (
    <Link
      to={`/book/${book.id}`}
      className="spine"
      style={{ width, height: spineHeight(book), background: color }}
      title={`${book.title}${book.authors.length ? ' — ' + book.authors.join(', ') : ''}`}
    >
      <span className="spine-title">{book.title}</span>
      {width >= 30 && book.authors[0] && <span className="spine-author">{book.authors[0].split(' ').slice(-1)[0]}</span>}
      {book.status === 'read' && <span className="spine-mark" aria-label="Okundu" />}
    </Link>
  );
}

function FaceOut({ book }: { book: Book }) {
  return (
    <Link to={`/book/${book.id}`} className="faceout" title={book.title}>
      <BookCover title={book.title} author={book.authors[0]} url={book.coverUrl} />
    </Link>
  );
}

export default function ShelfView({ books, style }: { books: Book[]; style: ShelfStyle }) {
  const shelves = groupByGenre(books);
  return (
    <div className="bookcase">
      {shelves.map(([genre, list]) => (
        <section key={genre} className="shelf">
          <div className="shelf-label">
            {genre === UNSHELVED ? (
              <span>{genre}</span>
            ) : (
              <Link to={`/?genre=${encodeURIComponent(genre)}`}>{genre}</Link>
            )}
            <span className="muted small">{list.length}</span>
          </div>
          <div className={`shelf-row is-${style}`}>
            {list.map((b) => (style === 'spine' ? <Spine key={b.id} book={b} /> : <FaceOut key={b.id} book={b} />))}
          </div>
          <div className="plank" />
        </section>
      ))}
    </div>
  );
}
