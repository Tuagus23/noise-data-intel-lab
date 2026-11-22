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
4. Terapkan `../supabase/migrations/202611220001_create_simulation_runs.sql` melalui SQL Editor Supabase.
5. Mulai ulang server dengan `npm run dev`.

Gunakan publishable key saja di aplikasi browser. Jangan masukkan `service_role` key ke variabel `NEXT_PUBLIC_*`. Tabel `simulation_runs` memakai Row Level Security; akun hanya dapat membaca atau mengubah simpanannya sendiri.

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
