# Server donasi BagiBagi → Roblox

Alurnya: donasi BagiBagi → server ini di Vercel → DataStore game → papan Supporters di game.

**Token dan API key jangan pernah ditulis di `server.js`, di repo ini, atau di chat.** Tempatnya hanya di Vercel.

## 1. API key Roblox
1. Buka https://create.roblox.com/dashboard/credentials, lalu buat API key baru.
2. Tambahkan dua izin, keduanya untuk game kamu:
   - **ordered-data-stores**: read dan write
   - **universe-messaging-service**: publish
3. Di bagian IP, izinkan `0.0.0.0/0`, karena alamat IP Vercel berubah-ubah.
4. Kalau key punya tanggal kedaluwarsa, donasi berhenti tercatat setelah tanggal itu.

## 2. Environment Variables di Vercel
Project > Settings > Environment Variables, untuk Production:

| Name | Value |
|---|---|
| `WEBHOOK_SECRET` | Kata sandi acak buatanmu sendiri, hanya huruf dan angka, minimal 32 karakter |
| `ROBLOX_API_KEY` | API key dari langkah 1 |

Setelah mengubah nilai, buka Deployments > menu tiga titik > **Redeploy**.

## 3. Cek
Buka `https://proxybagibagirelapse.vercel.app/webhook/bagibagi` di browser.

| Yang muncul | Artinya |
|---|---|
| `"missing":[]` | Siap |
| `"missing":["..."]` | Nama yang disebut belum diisi di Vercel, atau belum Redeploy |
| `Cannot GET` | Masih kode lama |

## 4. BagiBagi
Custom Webhook URL: `https://proxybagibagirelapse.vercel.app/webhook/bagibagi?secret=ISI_WEBHOOK_SECRET`

Alamat lengkap ini rahasia, karena berisi kata sandinya.

Cara lain tanpa secret di alamat: isi `BAGIBAGI_WEBHOOK_TOKEN` di Vercel dengan Webhook Token BagiBagi. Server menerima salah satunya.

## 5. Tes
Publish game, lalu saat ada orang di game yang live, donasi nominal terkecil dengan **nama = username Roblox kamu**.

| Gejala | Artinya |
|---|---|
| Log Vercel: 401 / Refused | `secret` di alamat webhook BagiBagi tidak sama dengan `WEBHOOK_SECRET` di Vercel |
| Log Vercel: NOT SAVED ... 401 atau 403 | API key salah, kedaluwarsa, atau izinnya kurang |
| "Someone supported us" | Donatur anonim atau namanya bukan username Roblox. Tidak masuk papan |

## Lain-lain
- Menghapus nama dari papan: hapus entri dengan user ID orang itu di data store `SupporterTotals_v1`.
- Mematikan papan: ubah `Enabled` jadi `false` di `ServerScriptService.SupporterConfig`, lalu publish.
- Jangan memasang link, QR code, atau nama situs donasi di dalam game, dan jangan memberi hadiah untuk donatur. Papan ini tetap berisiko menurut aturan Roblox walau keduanya dipatuhi.
- Paket gratis Vercel hanya untuk pemakaian non-komersial.
