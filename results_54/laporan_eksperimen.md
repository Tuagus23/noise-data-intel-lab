# Laporan simulasi filtering suhu untuk semua sensor

## Ringkasan

Program memproses 54 ID mote dalam rentang data: 53 sensor memiliki segmen suhu yang dapat difilter dan 1 sensor tidak memiliki suhu valid (mote 5). Analisis memakai seluruh rentang data. Karena lama dan kelengkapan data berbeda antar sensor, panjang segmen hasil bervariasi. Ringkasan agregat memberi bobot sama untuk setiap sensor yang berhasil diproses.

## Hasil konfigurasi default per sensor

| Kondisi | Sensor diproses | Rata-rata RMSE (°C) | Median RMSE (°C) | Rata-rata SNR (dB) |
|---|---:|---:|---:|---:|
| Sinyal noisy | 53 | 0.4952 | 0.4948 | 3.34 |
| Moving Average | 53 | 0.2221 | 0.2214 | 10.31 |
| Butterworth Low-Pass | 53 | 0.1977 | 0.1962 | 11.33 |

Tabel ini memakai satu deret noise per sensor untuk konfigurasi default. Nilai ini memudahkan pemeriksaan hasil tiap sensor; perbandingan parameter dan variasi noise 30 ulangan ada pada bagian berikutnya.

## Uji parameter dan Monte Carlo

Uji ini membandingkan Moving Average dengan jendela 3, 5, 7, 9, 15, 21, 31, 41, 51, 71, dan 101 sampel serta Butterworth dengan cutoff 0.0001, 0.0002, 0.0003, 0.0004, 0.0005, 0.0007, 0.001, 0.002, 0.003, 0.005, dan 0.01 Hz pada orde 2 dan 4. Simpangan baku noise tetap 0.5 °C. Setiap konfigurasi memakai data sensor dan noise yang sama dalam ulangan yang sama, sehingga perbandingan berpasangan; 30 ulangan memakai noise yang dibuat ulang dengan seed berbeda secara deterministik.

Angka `rata-rata ± SD` di bawah merangkum 30 nilai rata-rata lintas sensor (bobot sama untuk tiap sensor). SD mengukur variasi antarulangan Monte Carlo pada rata-rata lintas sensor. RMSE dan error perubahan lebih kecil umumnya lebih baik. SNR lebih besar umumnya lebih baik. `gain perubahan` mengukur seberapa besar perubahan referensi antarsampel muncul searah pada hasil filter: 100% berarti gain sama, nilai di bawah 100% berarti teredam, dan di atas 100% berarti diperkuat. Korelasi perubahan menunjukkan kesesuaian arah/pola. Baca keduanya bersama RMSE perubahan.

| Konfigurasi | Sensor/ulangan | RMSE (°C), mean ± SD | SNR (dB), mean ± SD | RMSE perubahan (°C/sampel) | Gain perubahan | Korelasi Δ |
|---|---:|---:|---:|---:|---:|---:|
| Noisy_baseline_sigma_0.5C | 53 | 0.5002 ± 0.0020 | 3.25 ± 0.03 | 0.7072 | 91.9% | 0.030 |
| MA_window_3 | 53 | 0.2891 ± 0.0016 | 8.02 ± 0.05 | 0.2362 | 60.5% | 0.058 |
| MA_window_5 | 53 | 0.2247 ± 0.0018 | 10.21 ± 0.07 | 0.1430 | 47.1% | 0.074 |
| MA_window_7 | 53 | 0.1908 ± 0.0018 | 11.64 ± 0.08 | 0.1033 | 38.8% | 0.087 |
| MA_window_9 | 53 | 0.1694 ± 0.0018 | 12.68 ± 0.09 | 0.0816 | 34.2% | 0.097 |
| MA_window_15 | 53 | 0.1358 ± 0.0018 | 14.62 ± 0.11 | 0.0523 | 25.6% | 0.116 |
| MA_window_21 | 53 | 0.1209 ± 0.0019 | 15.67 ± 0.13 | 0.0406 | 21.9% | 0.129 |
| MA_window_31 | 53 | 0.1112 ± 0.0022 | 16.51 ± 0.16 | 0.0319 | 17.9% | 0.146 |
| MA_window_41 | 53 | 0.1098 ± 0.0023 | 16.78 ± 0.17 | 0.0281 | 15.0% | 0.151 |
| MA_window_51 | 53 | 0.1121 ± 0.0024 | 16.79 ± 0.18 | 0.0259 | 13.7% | 0.158 |
| MA_window_71 | 53 | 0.1216 ± 0.0027 | 16.45 ± 0.20 | 0.0238 | 11.7% | 0.166 |
| MA_window_101 | 53 | 0.1416 ± 0.0030 | 15.60 ± 0.22 | 0.0226 | 9.6% | 0.170 |
| Butterworth_order_2_cutoff_0.0001Hz | 53 | 0.2322 ± 0.0085 | 12.10 ± 0.35 | 0.0215 | 6.5% | 0.208 |
| Butterworth_order_2_cutoff_0.0002Hz | 53 | 0.1444 ± 0.0047 | 15.29 ± 0.26 | 0.0211 | 10.7% | 0.255 |
| Butterworth_order_2_cutoff_0.0003Hz | 53 | 0.1207 ± 0.0038 | 16.34 ± 0.24 | 0.0209 | 13.6% | 0.275 |
| Butterworth_order_2_cutoff_0.0004Hz | 53 | 0.1138 ± 0.0035 | 16.58 ± 0.23 | 0.0210 | 15.9% | 0.284 |
| Butterworth_order_2_cutoff_0.0005Hz | 53 | 0.1128 ± 0.0032 | 16.49 ± 0.21 | 0.0212 | 17.9% | 0.287 |
| Butterworth_order_2_cutoff_0.0007Hz | 53 | 0.1173 ± 0.0028 | 16.02 ± 0.17 | 0.0222 | 21.4% | 0.282 |
| Butterworth_order_2_cutoff_0.001Hz | 53 | 0.1283 ± 0.0024 | 15.16 ± 0.14 | 0.0251 | 25.9% | 0.263 |
| Butterworth_order_2_cutoff_0.002Hz | 53 | 0.1663 ± 0.0020 | 12.85 ± 0.10 | 0.0428 | 36.8% | 0.194 |
| Butterworth_order_2_cutoff_0.003Hz | 53 | 0.2000 ± 0.0020 | 11.23 ± 0.09 | 0.0690 | 45.2% | 0.148 |
| Butterworth_order_2_cutoff_0.005Hz | 53 | 0.2563 ± 0.0020 | 9.07 ± 0.07 | 0.1356 | 57.7% | 0.097 |
| Butterworth_order_2_cutoff_0.01Hz | 53 | 0.3687 ± 0.0017 | 5.90 ± 0.04 | 0.3512 | 76.7% | 0.050 |
| Butterworth_order_4_cutoff_0.0001Hz | 53 | 0.3135 ± 0.0137 | 10.14 ± 0.28 | 0.0217 | 5.6% | 0.177 |
| Butterworth_order_4_cutoff_0.0002Hz | 53 | 0.1692 ± 0.0057 | 14.25 ± 0.25 | 0.0213 | 9.8% | 0.233 |
| Butterworth_order_4_cutoff_0.0003Hz | 53 | 0.1283 ± 0.0040 | 15.89 ± 0.22 | 0.0211 | 13.1% | 0.259 |
| Butterworth_order_4_cutoff_0.0004Hz | 53 | 0.1174 ± 0.0033 | 16.33 ± 0.20 | 0.0211 | 15.4% | 0.270 |
| Butterworth_order_4_cutoff_0.0005Hz | 53 | 0.1151 ± 0.0030 | 16.33 ± 0.18 | 0.0213 | 17.2% | 0.275 |
| Butterworth_order_4_cutoff_0.0007Hz | 53 | 0.1198 ± 0.0027 | 15.83 ± 0.16 | 0.0222 | 20.7% | 0.274 |
| Butterworth_order_4_cutoff_0.001Hz | 53 | 0.1329 ± 0.0024 | 14.86 ± 0.14 | 0.0250 | 25.5% | 0.258 |
| Butterworth_order_4_cutoff_0.002Hz | 53 | 0.1725 ± 0.0022 | 12.53 ± 0.11 | 0.0428 | 36.1% | 0.190 |
| Butterworth_order_4_cutoff_0.003Hz | 53 | 0.2078 ± 0.0021 | 10.90 ± 0.09 | 0.0695 | 44.8% | 0.146 |
| Butterworth_order_4_cutoff_0.005Hz | 53 | 0.2667 ± 0.0020 | 8.72 ± 0.06 | 0.1397 | 58.1% | 0.094 |
| Butterworth_order_4_cutoff_0.01Hz | 53 | 0.3817 ± 0.0018 | 5.60 ± 0.04 | 0.3740 | 77.5% | 0.048 |

RMSE terendah pada grid ini berasal dari `MA_window_41` (RMSE 0.1098 °C; SNR 16.78 dB), tetapi gain perubahan hanya 15.0% (korelasi perubahan 0.151). Gain tertinggi adalah `Butterworth_order_4_cutoff_0.01Hz` (77.5%; RMSE 0.3817 °C; korelasi perubahan 0.048). Ini menunjukkan kompromi; gain tinggi sendiri tidak menjamin perubahan mengikuti polanya. Angka ini menguji rentang parameter yang dicantumkan; tidak otomatis membuktikan ada satu konfigurasi terbaik untuk semua sensor. `parameter_sweep_summary.csv` memuat seluruh angka, `parameter_sweep_trials.csv` memuat hasil rata-rata tiap ulangan, dan `parameter_sweep_per_sensor.csv` memuat rincian per sensor.

### Pengaruh ujung sinyal

Di awal dan akhir sinyal, filter tidak punya data di salah satu sisi, sehingga kekurangannya diisi dari sampel tepi yang ber-noise. Untuk melihat pengaruhnya, RMSE dihitung terpisah untuk 60 sampel pertama dan terakhir (sekitar 31 menit di tiap ujung) dan untuk bagian tengahnya. Uji ini memakai 50 sensor yang segmennya minimal 300 sampel, jadi angka seluruh sinyal di sini bisa sedikit berbeda dari tabel sebelumnya. Angka adalah rata-rata lintas sensor dan 30 ulangan.

| Konfigurasi terbaik tiap metode | RMSE seluruh sinyal (°C) | RMSE bagian tengah (°C) | RMSE kedua ujung (°C) |
|---|---:|---:|---:|
| MA_window_41 | 0.1092 | 0.1018 | 0.1320 |
| Butterworth_order_2_cutoff_0.0005Hz | 0.1113 | 0.0982 | 0.1517 |
| Butterworth_order_2_cutoff_0.0004Hz | 0.1122 | 0.0969 | 0.1567 |

Pada seluruh sinyal, `MA_window_41` lebih rendah daripada `Butterworth_order_2_cutoff_0.0005Hz` di 28 dari 30 ulangan. Pada bagian tengah, `Butterworth_order_2_cutoff_0.0004Hz` lebih rendah daripada `MA_window_41` di 30 dari 30 ulangan. Jadi keunggulan Moving Average pada seluruh sinyal berasal dari ujung sinyal; di bagian tengah, Butterworth lebih dekat ke referensi. `parameter_sweep_edge_effect.csv` memuat angka untuk semua konfigurasi.

## Audit kualitas data dan pembersihan

| Pemeriksaan | Hasil |
|---|---:|
| Baris sensor mote 1–54 | 2,303,290 |
| Rentang suhu mentah numerik yang tercatat | -38.4–385.568 °C |
| Suhu di bawah 0.0 °C | 538 |
| Suhu di atas 50.0 °C | 407,595 |
| Total suhu di luar batas | 408,133 (17.72%) |
| Banyak nilai suhu luar-batas yang berbeda | 6,512 |
| Suhu luar-batas yang bersamaan dengan RH di luar 0–100% | 290,069 |
| Nilai suhu luar-batas paling sering | 122.153 °C: 370,196 baris (90.70% dari suhu luar-batas) |
| Nilai luar-batas itu juga memiliki RH di luar 0–100% | 288,215 baris |
| Sensor 30 di luar batas | 14,237/41,129 (34.62%) |
| Sensor dengan segmen lebih pendek dari 754 sampel | 11: mote 8, 12, 13, 14, 15, 16, 17, 30, 39, 50, 53 |

Dataset mendefinisikan suhu dalam °C dan kelembapan relatif dalam 0–100%, tetapi sumbernya juga menyatakan tidak menjamin kualitas atau akurasi rekaman ([dokumentasi Intel Lab](https://db.csail.mit.edu/labdata/labdata.html)). Batas 0–50 °C di proyek ini adalah aturan penyaringan analisis, bukan rentang spesifikasi yang diberikan sumber. Karena itu nilai luar-batas ditandai dan tidak dimasukkan ke sinyal suhu bersih, tetapi hitungannya dan distribusi nilainya tetap disimpan untuk audit.

Dominasi nilai persis 122.153 °C serta banyaknya rekaman dengan RH di luar rentang mendukung dugaan adanya artefak kualitas data, bukan pembacaan suhu ruang yang sebenarnya. Namun dataset tidak menyediakan status kesehatan sensor atau ground truth, jadi penyebabnya belum dapat dipastikan sebagai kerusakan sensor, konversi firmware, atau masalah ingest. Nilai luar-batas lainnya juga tidak otomatis memiliki penyebab yang sama. Khusus mote 30, 14,237/41,129 (34.62%) ditandai oleh aturan saat ini; tabel `data_quality_by_sensor.csv` memuat rinciannya per mote.

## Pemeriksaan resampling dan interpolasi

Grafik `preprocessing_comparison_mote_2.png` menumpangkan pengukuran asli, pengukuran di luar batas, dan deret setelah validasi serta resampling. Mote 2: 605 pengukuran asli valid unik dibanding 754 titik grid; jeda sumber median/maks 31.28/148.36 detik; 66 jeda lebih dari dua interval sampling. Saat deret grid dievaluasi kembali pada timestamp mentah, selisih absolut rata-rata/maks 0.0044/0.2248 °C. Untuk Mote 2, 605 pengukuran sumber dibanding 754 titik grid berarti jumlah observasi hanya 80.2% dari jumlah grid target. Jadi 753 titik interpolasi bukan berarti 753 paket hilang, tetapi memang ada pembacaan yang lebih jarang dan jeda yang diisi. Selisih kecil saat rekonstruksi grid diperiksa kembali pada timestamp mentah, namun interpolasi linear tetap tidak dapat memulihkan perubahan cepat yang mungkin terjadi di dalam jeda.

## Data dan proses

- Dataset berisi 2,313,682 baris fisik. Parser mempertahankan posisi kolom kosong pada format tanpa header: tanggal, waktu, epoch, mote ID, suhu, kelembapan, cahaya, tegangan.
- Cakupan ID sensor yang dianalisis: mote 1 sampai 54 (54 ID). Baris dengan ID di luar cakupan diabaikan sebagai data tidak valid/bergeser.
- Suhu kosong, nonnumerik, tidak finite, atau di luar asumsi 0.0–50.0 °C dikeluarkan. Batas ini asumsi analisis, bukan rentang resmi atau jaminan akurasi sensor.
- Timestamp duplikat digabung memakai mean.
- Untuk tiap sensor, program memilih run terpanjang yang tidak memiliki gap antar-pembacaan lebih dari 150 detik, kemudian menyusunnya pada interval 31 detik. Hanya sampai 754 sampel pertama dipakai; segmen bisa lebih pendek bila run terpanjang sensor tersebut lebih pendek.
- Noise Gaussian memiliki simpangan baku 0.5 °C. Pada tabel konfigurasi default, seed per sensor adalah seed konfigurasi + mote ID. Pada Monte Carlo, seed dibentuk dari seed konfigurasi, mote ID, dan nomor ulangan; semua konfigurasi filter memakai deret noise yang sama dalam pasangan sensor–ulangan.
- Moving Average memakai jendela 5 sampel. Butterworth memakai orde 2 dan cutoff 0.003 Hz. Kedua metode dibandingkan pada sampel acuan dan noise yang sama untuk setiap sensor.
- Referensi adalah data setelah prapemrosesan sebelum noise buatan, bukan ground truth suhu fisik.

## Metrik

RMSE adalah akar rata-rata kuadrat selisih keluaran filter dengan referensi. SNR dihitung dalam dB dengan daya sinyal referensi terpusat `mean((reference - mean(reference))^2)` dibagi daya error `mean((estimate - reference)^2)`. RMSE perubahan membandingkan beda suhu antara sampel berurutan pada hasil filter dan referensi. Gain perubahan adalah kemiringan regresi perubahan hasil filter terhadap perubahan referensi setelah pemusatan; 100% berarti amplitudo perubahan sejajar dengan referensi. Korelasi perubahan menunjukkan kesesuaian polanya. Metrik perubahan memakai unit °C per sampel karena interval sampling 31 detik.

## Respons frekuensi, PSD, dan error

`filter_frequency_response.png` menampilkan respons magnitudo teoretis Moving Average untuk jendela yang diuji dan Butterworth untuk semua pasangan orde/cutoff pada grid eksperimen. CSV-nya berisi respons dalam dB pada 2049 titik frekuensi. Respons Butterworth dihitung dari koefisien biquad dan menampilkan implementasi maju-mundur, sehingga magnitudo efektif adalah `|H(f)|²`: pada cutoff desain, yang merupakan −3 dB untuk satu lintasan, respons dua lintasan sekitar −6 dB. Respons ini berbeda dari PSD hasil data.

`welch_psd_mote_2.png` adalah estimasi PSD dari referensi, noisy, Moving Average, dan Butterworth. Implementasi memakai metode Welch dengan segmen 128 sampel, overlap 64, 10 periodogram rata-rata, jendela Hann periodik, dan pengurangan mean pada setiap segmen. PSD berdimensi °C²/Hz; grafik memakai skala dB. Langkah ini mengikuti definisi rata-rata modified periodogram pada [dokumentasi SciPy Welch](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.welch.html).

`filter_error_mote_2.png` menunjukkan `e[n] = keluaran_filter[n] − referensi[n]`; garis nol berarti cocok dengan referensi simulasi. Karena referensi merupakan data yang sudah dibersihkan dan diinterpolasi, error ini mengukur selisih terhadap referensi analisis, bukan terhadap suhu fisik sebenarnya. Grafik `frequency_domain_mote_2.png` yang sudah ada tetap merupakan spektrum amplitudo FFT; `welch_psd_mote_2.png` adalah PSD.

## Hasil per sensor

| Mote ID | Status | Suhu valid | Sampel dianalisis | RMSE Butterworth (°C) |
|---:|---|---:|---:|---:|
| 1 | processed | 36568 | 754 | 0.1795 |
| 2 | processed | 37962 | 754 | 0.1991 |
| 3 | processed | 41156 | 754 | 0.1991 |
| 4 | processed | 33313 | 754 | 0.1977 |
| 5 | no_valid_temperature | 0 | 0 | - |
| 6 | processed | 31552 | 754 | 0.1958 |
| 7 | processed | 43675 | 754 | 0.1982 |
| 8 | processed | 16762 | 452 | 0.2053 |
| 9 | processed | 40574 | 754 | 0.2010 |
| 10 | processed | 35152 | 754 | 0.1831 |
| 11 | processed | 34487 | 754 | 0.1921 |
| 12 | processed | 20175 | 186 | 0.2047 |
| 13 | processed | 25593 | 343 | 0.2043 |
| 14 | processed | 26814 | 239 | 0.2278 |
| 15 | processed | 1981 | 78 | 0.1958 |
| 16 | processed | 26134 | 715 | 0.1867 |
| 17 | processed | 28159 | 677 | 0.2049 |
| 18 | processed | 25583 | 754 | 0.1896 |
| 19 | processed | 29676 | 754 | 0.2058 |
| 20 | processed | 28811 | 754 | 0.2032 |
| 21 | processed | 49603 | 754 | 0.2091 |
| 22 | processed | 55202 | 754 | 0.1828 |
| 23 | processed | 48457 | 754 | 0.2299 |
| 24 | processed | 41978 | 754 | 0.1973 |
| 25 | processed | 43384 | 754 | 0.1970 |
| 26 | processed | 43697 | 754 | 0.1905 |
| 27 | processed | 28119 | 754 | 0.1813 |
| 28 | processed | 38871 | 754 | 0.1916 |
| 29 | processed | 47556 | 754 | 0.1793 |
| 30 | processed | 26887 | 496 | 0.2004 |
| 31 | processed | 52815 | 754 | 0.2115 |
| 32 | processed | 30217 | 754 | 0.1917 |
| 33 | processed | 26163 | 754 | 0.1849 |
| 34 | processed | 34455 | 754 | 0.1956 |
| 35 | processed | 38266 | 754 | 0.2017 |
| 36 | processed | 46785 | 754 | 0.2049 |
| 37 | processed | 34890 | 754 | 0.1990 |
| 38 | processed | 37631 | 754 | 0.1951 |
| 39 | processed | 26470 | 639 | 0.2239 |
| 40 | processed | 39957 | 754 | 0.1827 |
| 41 | processed | 36994 | 754 | 0.1745 |
| 42 | processed | 39247 | 754 | 0.2096 |
| 43 | processed | 34976 | 754 | 0.1936 |
| 44 | processed | 45544 | 754 | 0.2204 |
| 45 | processed | 53195 | 754 | 0.2011 |
| 46 | processed | 46359 | 754 | 0.1905 |
| 47 | processed | 54906 | 754 | 0.1905 |
| 48 | processed | 55836 | 754 | 0.1962 |
| 49 | processed | 36728 | 754 | 0.1885 |
| 50 | processed | 15741 | 345 | 0.1962 |
| 51 | processed | 36791 | 754 | 0.1936 |
| 52 | processed | 29668 | 754 | 0.1951 |
| 53 | processed | 24581 | 671 | 0.2192 |
| 54 | processed | 28689 | 754 | 0.1829 |

## Batasan

Eksperimen bersifat offline. Tiap sensor memakai run terpanjangnya sendiri, sehingga rentang tanggal dan jumlah sampel antar sensor tidak selalu sama. Noise bersifat buatan; referensi adalah data prapemrosesan, bukan ground truth fisik. Metrik perubahan menangkap perubahan lokal antarsampel, bukan makna kejadian suhu tertentu. Filter Butterworth maju-mundur menggunakan sampel masa depan, jadi bukan untuk operasi real-time.

## Berkas keluaran

- `filtered_all_sensors.csv`: semua titik hasil filter dengan mote ID dan timestamp.
- `per_sensor_metrics.csv`: status, jumlah sampel, RMSE, SNR, dan metrik perubahan untuk setiap mote pada konfigurasi default.
- `metrics.csv`: ringkasan agregat lintas sensor.
- `parameter_sweep_summary.csv`: rata-rata dan simpangan baku antarulangan Monte Carlo untuk setiap konfigurasi.
- `parameter_sweep_trials.csv`: metrik rata-rata lintas sensor pada setiap ulangan.
- `parameter_sweep_per_sensor.csv`: metrik rinci setiap sensor, konfigurasi, dan ulangan.
- `parameter_sweep_edge_effect.csv`: RMSE seluruh sinyal, bagian tengah, dan kedua ujung untuk setiap konfigurasi.
- `data_quality_by_sensor.csv`: jumlah/persentase suhu valid dan luar-batas, rentang nilai mentah, serta cakupan segmen per sensor.
- `temperature_out_of_range_distribution.csv`: frekuensi setiap nilai suhu numerik yang berada di luar batas.
- `preprocessing_comparison_mote_2.png`: perbandingan pengukuran mentah, nilai yang ditandai luar-batas, dan hasil resampling/interpolasi.
- `filter_frequency_response.png` dan `filter_frequency_response.csv`: respons magnitudo teoretis untuk grid parameter filter.
- `welch_psd_mote_2.png` dan `welch_psd_mote_2.csv`: estimasi PSD Welch beserta nilai numeriknya.
- `filter_error_mote_2.png` dan `filter_error_mote_2.csv`: error per sampel untuk sinyal noisy dan kedua filter terhadap referensi.
- `reference_signal_mote_2.png`: grafik khusus sinyal referensi setelah preprocessing.
- `reference_vs_noisy_all_motes.png`: perbandingan suhu sebelum dan setelah noise dalam panel untuk seluruh mote.
- `filter_comparisons/moving_average/mote_XX.png`: satu grafik referensi dan Moving Average per mote.
- `filter_comparisons/butterworth/mote_XX.png`: satu grafik referensi dan Butterworth per mote.
- `all_sensor_rmse.png`: perbandingan RMSE antar sensor.
- `all_sensor_snr.png`: perbandingan SNR (dB) antar sinyal dan sensor; SNR lebih tinggi berarti error relatif lebih kecil menurut definisi proyek.
- `all_sensor_signal_change.png`: RMSE perubahan dan retensi perubahan sinyal untuk setiap sensor.
- `time_domain_mote_2.png` dan `frequency_domain_mote_2.png`: contoh grafik detail untuk mote 2.
- `preprocessing_log.json` dan `experiment_config.json`: log data serta konfigurasi eksperimen.
