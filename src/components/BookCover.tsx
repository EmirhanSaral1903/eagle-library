import { useState } from 'react';

const PALETTE = ['#7c4a1e', '#2f5d62', '#5c3d7a', '#8a3b3b', '#3b5a8a', '#4f6b2f', '#8a6a1e', '#3d3d3d'];

export function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** Başlıktan her seferinde aynı çıkan kapak/sırt rengi */
export const coverColor = (title: string) => PALETTE[hash(title) % PALETTE.length];

interface Props {
  title: string;
  author?: string;
  url?: string;
  size?: 'sm' | 'md' | 'lg';
}

/** Kapak görseli; yoksa/yüklenemezse başlıktan üretilen renkli bir kapak. */
export default function BookCover({ title, author, url, size = 'md' }: Props) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      <img
        className={`cover cover-${size}`}
        src={url}
        alt={title}
        loading="lazy"
        onError={() => setFailed(true)}
        onLoad={(e) => {
          // Open Library bazen 1x1 boş görsel döner
          if ((e.target as HTMLImageElement).naturalWidth < 5) setFailed(true);
        }}
      />
    );
  }
  return (
    <div className={`cover cover-${size} cover-fallback`} style={{ background: coverColor(title) }}>
      <span className="cover-title">{title}</span>
      {author && <span className="cover-author">{author}</span>}
    </div>
  );
}
