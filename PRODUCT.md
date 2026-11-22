# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js + TypeScript

## Users

Mahasiswa dan dosen yang mempelajari pemrosesan sinyal digital dan ingin memahami eksperimen filtering suhu Intel Lab melalui penjelasan dan visualisasi.

## Product Purpose

Dashboard interaktif untuk menjelaskan dan mendemonstrasikan alur eksperimen suhu Intel Lab: dataset, pembersihan, penambahan noise simulasi, filtering, dan evaluasi. Pengguna dapat mengubah parameter simulasi dan melihat dampaknya.

## Positioning

Menghubungkan data sensor yang sudah dipraproses dengan eksperimen noise dan dua filter, sambil menampilkan ketepatan hasil serta perubahan suhu yang ikut diredam.

## Operating Context

Penggunaan pertama dilakukan secara lokal. Deployment ke Vercel belum termasuk tahap ini. Supabase digunakan untuk autentikasi pengguna dan penyimpanan simulasi milik akun yang masuk.

## Capabilities and Constraints

- Menjelaskan cakupan, format, dan kualitas dataset Intel Lab.
- Memperlihatkan masalah dan tujuan eksperimen, preprocessing, noise Gaussian simulasi, Moving Average, Butterworth, serta evaluasi.
- Menyediakan simulasi interaktif dengan parameter seperti mote, interval sampling, jumlah sampel, simpangan baku noise, jendela Moving Average, cutoff, dan orde Butterworth.
- Memungkinkan pengguna masuk dengan Supabase Auth dan menyimpan hasil simulasinya sendiri.
- Referensi adalah data yang sudah dipraproses, bukan ground truth suhu fisik. Noise Gaussian 0,5 °C adalah asumsi simulasi, bukan karakteristik sensor Intel Lab yang telah diukur.
- Data dan hasil eksperimen yang tersedia berada di `data/` dan `results_54/`.

## Brand Commitments

Dashboard terang dan sederhana, mudah dipahami oleh pembaca pemula, dengan aksen teal dan animasi yang membantu menjelaskan perubahan data.

## Evidence on Hand

- Dataset Intel Lab terkompresi: `data/data.txt.gz`.
- Hasil preprocessing dan sinyal per sampel: `results_54/filtered_all_sensors.csv`.
- Metrik per sensor: `results_54/per_sensor_metrics.csv`.
- Ringkasan metodologi dan keterbatasan: `results_54/laporan_eksperimen.md`.
- Grafik untuk RMSE, SNR, perubahan sinyal, preprocessing, dan respons frekuensi di `results_54/`.

## Product Principles

- Jelaskan arti angka dan grafik dalam bahasa sederhana.
- Bedakan pembacaan mentah, hasil preprocessing, dan asumsi simulasi.
- Bandingkan filter dengan referensi dan noise yang sama.
- Tampilkan trade-off antara meredam noise dan mempertahankan perubahan suhu.
- Simulasi pengguna harus dapat diulang dan parameter yang disimpan tetap terlihat.
