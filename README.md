# Raport Integrasi — Vercel dan Sites

Versi Vercel kini memakai antarmuka terbaru yang sama dengan Raport Pondok di Sites: navigasi di kiri, satu area kerja, rapor formal ringkas, akun massal dengan PIN otomatis, admin dari data guru, Excel akun, dan Ubah PIN saya.

## Data dan login

Frontend Vercel mengakses API pusat Sites melalui `api/raport.ts`. Siswa, nilai, penugasan, akun, dan PIN memakai database Sites yang sama; perubahan tersimpan langsung untuk kedua alamat aplikasi. Backend tetap memeriksa sesi dan kewenangan pada setiap permintaan.

Guru, wali kelas, dan admin tambahan masuk menggunakan nama dan PIN yang sama dengan Sites. Link pribadi dapat dibagikan dari masing-masing alamat. Sesi browser terpisah untuk setiap domain. Super Admin menggunakan tab **Super admin** di Vercel dengan pendaftaran dan login nama, email, serta password. Google OAuth untuk Super Admin sudah dinonaktifkan. Pendaftaran dibatasi ke dua email pemilik yang telah ditetapkan: `lionxmumtaz@gmail.com` dan `liyazsyarifuddin@gmail.com`. Password di-hash PBKDF2 dan tidak disimpan sebagai teks biasa. Admin tambahan, guru, dan wali kelas tetap menggunakan akun internal dengan PIN yang dibuat atau dikelola Super Admin.

Pendaftaran Super Admin hanya dilakukan sekali per email yang diizinkan. Setelah terdaftar, gunakan email dan password untuk masuk. Batas 10 admin tetap berlaku; akun Super Admin kedua dihitung setelah terdaftar.

## Keamanan koneksi

- API Vercel meneruskan hanya endpoint rapor yang ditentukan dan cookie sesi PIN/Google aplikasi. Header identitas ChatGPT, kredensial Vercel, serta cookie lain tidak diteruskan.
- Perubahan data hanya menerima Origin aplikasi yang sama. Ukuran body dan tipe berkas diperiksa sebelum diteruskan.
- `RAPORT_PROXY_KEY` adalah secret server 64 karakter heksadesimal yang sama pada Vercel dan runtime Sites. Tanda tangan HMAC dengan waktu kedaluwarsa menjaga identitas IP untuk pembatasan percobaan PIN; tanda tangan ini tidak memberikan hak akses akun.
- PIN tetap diperiksa, di-hash, dan disimpan oleh backend Sites. Secret dan database produksi tidak dimasukkan ke repositori atau frontend.
- OAuth Google menggunakan authorization code, PKCE S256, state dan nonce, serta validasi tanda tangan ID token Google (issuer, audience, expiry, email terverifikasi). Flow cookie dienkripsi dan kedaluwarsa 10 menit. ID token Google tidak disimpan atau dikirim ke browser.
- Pendaftaran dan sesi Google disimpan pada tabel D1 tambahan melalui RPC HMAC dengan hash body, batas waktu, dan pencegahan replay. Cookie Google acak 256 bit bersifat HttpOnly, Secure, SameSite=Lax; database menyimpan hash token dan sesi kedaluwarsa 8 jam. Logout dan pergantian metode login mencabut sesi sebelumnya.
- Backend Sites hanya menerima sesi Google melalui permintaan bridge yang ditandatangani. Login ChatGPT dan PIN di Sites tetap tersedia. Migrasi Google hanya menambahkan tabel, tanpa mengubah siswa, nilai, atau akun yang sudah ada.

## Pengembangan dan deployment

Gunakan Node.js 24:

```sh
npm ci --include=dev
npm run typecheck
npm test
npm run build
```

`npm run dev` menjalankan frontend Vite. Build menghasilkan `dist/`. Vercel menggunakan `vercel.json` di root dengan install command eksplisit, output `dist`, dan fungsi `api/raport.ts`.

Set `RAPORT_PROXY_KEY` pada environment Production Vercel dan runtime Sites, lalu deploy kedua layanan. Jangan mengganti key hanya di salah satu sisi. `GET /api/raport?action=bridge-status` memeriksa koneksi bertanda tangan tanpa menampilkan data akun. Browser tidak memerlukan akses langsung lintas domain.

Pengujian memakai data sintetis dan menjalankan alur PIN terhadap API bersama. Pengujian ZIP santri asli bersifat opsional bila fixture privat tidak tersedia. Tidak ada bypass login pengembangan.
