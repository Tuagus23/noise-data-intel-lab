# Meja Ukur — Dashboard Filtering Suhu Intel Lab

Web lokal untuk mempelajari satu alur sinyal suhu: pembacaan sensor → preprocessing → noise Gaussian → Moving Average dan Butterworth → evaluasi.

## Menjalankan di komputer lokal

1. Buka terminal di folder `web`.
2. Pasang dependensi dengan `npm install`.
3. Jalankan `npm run dev`.
4. Buka `http://localhost:3000`.

Data dataset sudah disertakan di `public/data/intel-lab.json`, jadi dashboard dapat dibuka tanpa menjalankan skrip Python terlebih dahulu.

## Supabase untuk akun dan riwayat simulasi

Tanpa konfigurasi Supabase, dashboard dan simulasi tetap dapat dipakai; login dan penyimpanan riwayat tidak tersedia.

1. Salin `.env.example` menjadi `.env.local`.
2. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` dari project Supabase.
3. Di pengaturan Auth Supabase, set Site URL ke `http://localhost:3000` dan tambahkan `http://localhost:3000/auth/callback` sebagai Redirect URL.
4. Terapkan semua file `../supabase/migrations/*.sql` melalui SQL Editor Supabase dalam urutan timestamp.
5. Mulai ulang server dengan `npm run dev`.

Gunakan publishable key saja di aplikasi browser. Jangan masukkan `service_role` key ke variabel `NEXT_PUBLIC_*`. Tabel `simulation_runs` memakai Row Level Security: user biasa hanya dapat membaca dan mengubah simpanannya sendiri; super admin dapat melihat dan mengelola semua hasil simulasi.

### Login berbasis username

Form masuk memakai NIM sebagai username untuk mahasiswa. Daftar akun dan akun mana yang menjadi `super_admin` hanya disimpan di `private/login-roster.json`. Role utama tersimpan di tabel `profiles` dan dibatasi dengan Row Level Security; hanya super admin yang dapat melihat semua akun, mengganti role akun lain, dan mengelola semua simulasi.

Untuk membuat akun roster di project Supabase:

1. Simpan `SUPABASE_SECRET_KEY` dari project Supabase ke `web/.env.local`. Kunci ini hanya untuk provisioning server; jangan gunakan awalan `NEXT_PUBLIC_`.
2. Jalankan `npm run provision:logins` dari folder `web` dan masukkan sandi awal saat diminta. Input sandi tidak ditampilkan di terminal.
3. Semua akun yang belum ada dibuat dengan sandi awal yang dimasukkan. Akun yang sudah ada tidak di-reset sandinya saat skrip dijalankan ulang.

Data roster lokal berada di `private/login-roster.json`, masuk `.gitignore`, dan tidak berisi nomor telepon. Auth memakai alamat internal `.invalid` yang dibentuk dari username; alamat itu bukan email pemulihan. Karena semua akun memakai sandi awal bersama, akun perlu memakai sandi pribadi sebelum aplikasi dipakai bersama secara publik.

## Data dan pemrosesan

Dashboard menampilkan semua mote 1–54. Sinyal yang bisa disimulasikan berasal dari segmen suhu valid setelah preprocessing proyek Python. Nilai referensi adalah hasil preprocessing dan interpolasi pada grid waktu, bukan ground truth fisik. Noise Gaussian dengan simpangan baku awal 0,5 °C adalah asumsi simulasi.

Untuk membuat ulang berkas dashboard setelah hasil Python berubah, jalankan `npm run prepare:data` dari folder `web`. Skrip ini membaca `../results_54/` dan `../data/data.txt.gz`, lalu menulis `public/data/intel-lab.json`.

## Pemeriksaan kode

- `npm run lint`
- `npm run build`

## Struktur utama

- `src/components/SignalDashboard.tsx`: dashboard dan kontrol simulasi.
- `src/components/SignalCharts.tsx`: grafik suhu, preprocessing, dan error.
- `src/lib/simulation.ts`: noise deterministik, filter, dan metrik.
- `src/lib/supabase/`: klien browser dan server Supabase.
- `src/app/auth/`: layar login, pendaftaran, dan callback autentikasi.
- `public/data/intel-lab.json`: data ringkas yang digunakan dashboard.
