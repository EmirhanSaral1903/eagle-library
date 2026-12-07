import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { ago, backupDue, downloadBackup, lastBackupAt, snoozeBackup } from '../services/backup';

/** Uzun süredir yedek alınmadıysa sayfanın üstünde çıkan uyarı. */
export default function BackupReminder() {
  const count = useLiveQuery(() => db.books.count(), [], 0);
  const [due, setDue] = useState(backupDue);

  useEffect(() => {
    const update = () => setDue(backupDue());
    window.addEventListener('backup-changed', update);
    return () => window.removeEventListener('backup-changed', update);
  }, []);

  if (!due || !count) return null;
  const last = lastBackupAt();

  return (
    <div className="notice warn backup-reminder">
      <span className="grow">
        💾 {last ? `Son yedeğin ${ago(last)} alındı.` : 'Henüz hiç yedek almadın.'} {count} kitabın yalnızca bu tarayıcıda duruyor;
        tarayıcı verileri silinirse kaybolur.
      </span>
      <button className="btn small primary" onClick={downloadBackup}>Yedek al</button>
      <button className="btn small ghost" onClick={snoozeBackup}>Yarın hatırlat</button>
    </div>
  );
}
