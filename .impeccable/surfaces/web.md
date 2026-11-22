---
version: 1
slug: "web"
primary_target: "web"
related_targets: []
---

# Surface brief

Mode: Experience

Audience: Mahasiswa dan dosen yang ingin melihat pengaruh tiap langkah pada sinyal suhu. Tugas utama: memahami alur eksperimen, lalu mengubah parameter simulasi dan membandingkan hasil. Bukti yang tersedia: data hasil preprocessing Intel Lab, referensi, noisy, Moving Average, Butterworth, dan metrik per sensor. Batasan: noise 0,5 °C adalah asumsi simulasi; nilai referensi adalah hasil preprocessing, bukan ground truth fisik. Login Supabase hanya diperlukan untuk menyimpan dan membuka kembali simulasi milik akun.

Memorable moment: satu titik grid dapat ditelusuri kembali ke pengukuran raw valid terdekat, lalu melewati setiap proses sampai hasil evaluasi, sementara grafik waktu menunjukkan perubahan keseluruhan sinyal.

## Direction contract

THESIS: Jadikan proses filtering dapat ditelusuri lewat satu jalur sampel yang sama, bukan kumpulan angka ringkasan tanpa hubungan.

OWN-WORLD: Meja ukur digital dengan bidang putih terang, tanda skala teal, garis sinyal grafit, dan aksen amber untuk data yang ditolak. Sumbu dan status punya bahasa visual konsisten; komponen terasa seperti alat ukur yang disusun untuk belajar.

STORY: Pengunjung memilih sensor dan parameter, melihat pembacaan raw valid terdekat → referensi bersih pada grid → noisy → Moving Average dan Butterworth → evaluasi, lalu membandingkan ketelitian dengan perubahan suhu yang dipertahankan. Setiap tahap menjelaskan input, operasi, dan keluaran secara ringkas.

FIRST VIEWPORT: Di desktop, navigasi ringkas mengapit judul penjelas dan kontrol sensor; grafik suhu menjadi bidang terbesar. Tepat di bawahnya, jalur raw → referensi bersih → noise → dua filter → evaluasi tersambung dan menampilkan nilai titik yang dipilih. Tombol “Atur simulasi” terlihat di sisi kanan. Di ponsel, jalur tersusun vertikal dan grafik tetap dapat dibaca tanpa gulir horizontal.

QUALITY BAR: Satu titik grid tetap dapat ditelusuri melalui pembacaan raw valid terdekat, nilai jarak waktunya dari titik grid, referensi bersih hasil preprocessing, nilai noisy yang sama untuk kedua filter, kedua keluaran filter, dan evaluasi. Label menjelaskan bahwa pembacaan raw terdekat tidak selalu jatuh tepat pada waktu grid. Desktop menyusun tahapan pada jalur horizontal; ponsel menumpuknya pada satu jalur vertikal.

FORM: Meja ukur / sample rail, kandidat ke-7 dari tujuh arah grounded; dipilih pengguna. Seed key: 98adc90b. Raise — Sticker chronology discipline: setiap simulasi tersimpan mendapat urutan waktu dan ringkasan parameter agar eksperimen dapat ditelusuri kembali.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
