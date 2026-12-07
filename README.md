# Eagle Library — Kütüphanem

Evdeki fiziksel kütüphanenin dijital kataloğu. React + TypeScript + Vite, PWA (telefonda ana ekrana eklenebilir).

## Çalıştırma

```powershell
npm install
npm run dev          # bilgisayarda: http://localhost:5173
npm run dev:phone    # telefonda kamera için HTTPS + ağ erişimi (aynı Wi-Fi)
npm run build        # üretim derlemesi -> dist/
```

Telefonda `dev:phone` çıktısındaki `https://192.168.x.x:5173` adresini aç; sertifika uyarısını "devam et" ile geç
(yerel, kendinden imzalı sertifika). Kamera yalnızca HTTPS'te çalışır.

## Yapı

| Klasör | İçerik |
|---|---|
| `src/db/types.ts` | Veri modeli (Book, Genre), hazır tür listesi |
| `src/db/db.ts` | IndexedDB (Dexie) şeması |
| `src/db/repository.ts` | Tüm veri erişimi — buluta geçişte değişecek tek dosya |
| `src/services/bookLookup.ts` | ISBN / isimle arama (Google Books + Open Library) |
| `src/components/` | Barkod okuyucu, kitap formu, kapak, puan, tür seçici |
| `src/pages/` | Kütüphane, Ekle, Detay/Düzenle, İstatistik, Ayarlar |

## Veriler

Veriler cihazda, tarayıcının IndexedDB'sinde. Telefon ve bilgisayar **ayrı** kütüphaneler tutar;
aktarmak için Ayarlar → Yedeği indir / Yedeği yükle (JSON). Ayarlar'dan Excel için CSV de alınabilir.
