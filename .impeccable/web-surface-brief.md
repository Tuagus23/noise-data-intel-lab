# Surface brief

Mode: Experience

Audience: Mahasiswa dan dosen yang ingin melihat pengaruh tiap langkah pada sinyal suhu. Tugas utama: memahami alur eksperimen, lalu mengubah parameter simulasi dan membandingkan hasil. Bukti yang tersedia: data hasil preprocessing Intel Lab, referensi, noisy, Moving Average, Butterworth, dan metrik per sensor. Batasan: noise 0,5 °C adalah asumsi simulasi; nilai referensi adalah hasil preprocessing, bukan ground truth fisik. Login Supabase hanya diperlukan untuk menyimpan dan membuka kembali simulasi milik akun.

Memorable moment: satu sampel yang sama bergerak dari pembacaan asli melewati setiap proses sampai hasil evaluasi, sementara grafik waktu menunjukkan perubahan keseluruhan sinyal.

## Direction contract

THESIS: Jadikan proses filtering dapat ditelusuri lewat satu jalur sampel yang sama, bukan kumpulan angka ringkasan tanpa hubungan.

OWN-WORLD: Meja ukur digital dengan bidang putih terang, tanda skala teal, garis sinyal grafit, dan aksen amber untuk data yang ditolak. Sumbu dan status punya bahasa visual konsisten; komponen terasa seperti alat ukur yang disusun untuk belajar.

STORY: Pengunjung memilih sensor dan parameter, melihat data → bersih → noisy → kedua filter → evaluasi, lalu membandingkan ketelitian dengan perubahan suhu yang dipertahankan. Setiap tahap menjelaskan input, operasi, dan keluaran secara ringkas.

FIRST VIEWPORT: Di desktop, navigasi ringkas mengapit judul penjelas dan kontrol sensor; grafik suhu menjadi bidang terbesar. Tepat di bawahnya, lima stasiun proses tersambung oleh satu garis waktu dan menampilkan nilai sampel yang dipilih. Tombol “Atur simulasi” terlihat di sisi kanan. Di ponsel, stasiun tersusun vertikal dan grafik tetap dapat dibaca tanpa gulir horizontal.

FORM: Meja ukur / sample rail, kandidat ke-7 dari tujuh arah grounded; dipilih pengguna. Seed key: 98adc90b. Raise — Sticker chronology discipline: setiap simulasi tersimpan mendapat urutan waktu dan ringkasan parameter agar eksperimen dapat ditelusuri kembali.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
