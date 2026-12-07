/** Okuma günlüğünden hesaplanan istatistikler (seri, günlük/haftalık sayfa). */
import { today } from '../db/repository';
import type { ReadingLog } from '../db/types';

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Gün -> o gün okunan toplam sayfa */
export function pagesPerDay(logs: ReadingLog[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of logs) m.set(l.date, (m.get(l.date) ?? 0) + l.pages);
  return m;
}

/**
 * Okuma serisi: bugünden (bugün henüz okunmadıysa dünden) geriye doğru
 * aralıksız okunan gün sayısı.
 */
export function currentStreak(logs: ReadingLog[]): number {
  const days = pagesPerDay(logs);
  let d = new Date();
  if (!days.has(today(d))) d = addDays(d, -1);
  let n = 0;
  while (days.has(today(d))) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** En uzun seri */
export function longestStreak(logs: ReadingLog[]): number {
  const sorted = [...pagesPerDay(logs).keys()].sort();
  let best = 0;
  let run = 0;
  let prev: string | undefined;
  for (const day of sorted) {
    const [y, m, d] = day.split('-').map(Number);
    run = prev && today(addDays(new Date(y, m - 1, d), -1)) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return best;
}

/** Son n gün için {gün etiketi, sayfa} dizisi (grafik için) */
export function lastDays(logs: ReadingLog[], n = 14) {
  const days = pagesPerDay(logs);
  const out: { key: string; name: string; pages: number }[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = addDays(now, -i);
    const key = today(d);
    out.push({ key, name: d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }), pages: days.get(key) ?? 0 });
  }
  return out;
}

/** Bu hafta (Pazartesi'den bugüne) okunan sayfa */
export function pagesThisWeek(logs: ReadingLog[]): number {
  const now = new Date();
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const from = today(monday);
  return logs.filter((l) => l.date >= from).reduce((s, l) => s + l.pages, 0);
}

/** Kitabın yüzde ilerlemesi (sayfa sayısı biliniyorsa) */
export function progressPct(currentPage?: number, pageCount?: number): number | undefined {
  if (!pageCount || currentPage == null) return undefined;
  return Math.min(100, Math.round((currentPage / pageCount) * 100));
}

const DAY = 86_400_000;

/**
 * Okuma hızı (sayfa/gün): son 90 gündeki kayıtlar, ilk kayıttan bugüne kadar geçen
 * güne bölünür (en az 7 gün sayılır ki tek günlük patlama hızı şişirmesin).
 */
export function readingPace(logs: ReadingLog[]): number | undefined {
  if (!logs.length) return undefined;
  const from = today(addDays(new Date(), -89));
  const recent = logs.filter((l) => l.date >= from);
  if (!recent.length) return undefined;
  const first = recent.map((l) => l.date).sort()[0];
  const [y, m, d] = first.split('-').map(Number);
  const span = Math.max(7, Math.round((Date.now() - new Date(y, m - 1, d).getTime()) / DAY) + 1);
  return recent.reduce((s, l) => s + l.pages, 0) / span;
}

/** Gün sayısını "2 yıl 3 ay" / "5 ay" / "12 gün" biçiminde yazar */
export function fmtDuration(days: number): string {
  if (days < 45) return `${Math.max(1, Math.round(days))} gün`;
  const months = Math.round(days / 30.44);
  const y = Math.floor(months / 12);
  const mo = months % 12;
  if (!y) return `${mo} ay`;
  return mo ? `${y} yıl ${mo} ay` : `${y} yıl`;
}

export function finishDate(days: number): string {
  return new Date(Date.now() + days * DAY).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
}
