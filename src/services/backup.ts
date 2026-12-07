/** Yedek dosyası indirme + "son yedek" takibi (hatırlatma için). */
import { exportAll } from '../db/repository';

const LAST_KEY = 'lastBackupAt';
const SNOOZE_KEY = 'backupSnoozeUntil';
/** Bu kadar gün yedek alınmazsa hatırlatılır */
export const BACKUP_EVERY_DAYS = 7;
const DAY = 86_400_000;

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export const stamp = () => new Date().toISOString().slice(0, 10);

/** Tüm veriyi JSON yedek olarak indirir ve yedek tarihini kaydeder. */
export async function downloadBackup(): Promise<void> {
  download(`kutuphanem-${stamp()}.json`, JSON.stringify(await exportAll(), null, 1), 'application/json');
  localStorage.setItem(LAST_KEY, new Date().toISOString());
  localStorage.removeItem(SNOOZE_KEY);
  window.dispatchEvent(new Event('backup-changed'));
}

export function lastBackupAt(): Date | undefined {
  const v = localStorage.getItem(LAST_KEY);
  return v ? new Date(v) : undefined;
}

/** Hatırlatmayı bir gün ertele */
export function snoozeBackup() {
  localStorage.setItem(SNOOZE_KEY, String(Date.now() + DAY));
  window.dispatchEvent(new Event('backup-changed'));
}

/** Hatırlatma gösterilmeli mi? (hiç yedek yok ya da son yedek eski, ertelenmemiş) */
export function backupDue(): boolean {
  if (Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now()) return false;
  const last = lastBackupAt();
  return !last || Date.now() - last.getTime() > BACKUP_EVERY_DAYS * DAY;
}

/** "3 gün önce" gibi */
export function ago(d: Date): string {
  const days = Math.floor((Date.now() - d.getTime()) / DAY);
  return days <= 0 ? 'bugün' : days === 1 ? 'dün' : `${days} gün önce`;
}
