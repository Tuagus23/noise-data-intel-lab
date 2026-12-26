# projek pemrosesan sinya digital

Proyek ini membandingkan Moving Average dan Butterworth Low-Pass pada data suhu dari **semua mote 1–54** sesuai spesifikasi dataset. Program memproses rentang tanggal lengkap per sensor, memilih run kontigu terpanjang, lalu membandingkan filter pada segmen sensor tersebut. Dataset ini memiliki sensor yang tidak mengirim suhu valid; status mereka tetap dicatat pada hasil.

## Menjalankan

Python 3.10 atau lebih baru diperlukan.

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python run_simulation.py
```

Pada macOS/Linux gunakan `source .venv/bin/activate`. Dataset sudah disertakan di `data/data.txt.gz`; setelah dependensi tersedia, proses berjalan offline.

Hasil terbaru disimpan ke `results_54/`. Folder `results/` adalah keluaran lama dari konfigurasi rentang mote yang keliru; gunakan `results_54/` untuk hasil yang benar. Untuk membatasi proses ke satu sensor atau rentang tanggal tertentu:

```powershell
python run_simulation.py --mote-id 2 --start 2004-03-14T00:00:00 --end 2004-03-15T00:00:00
```

Proses dengan `--mote-id` disimpan ke folder terpisah, yaitu `results_54_mote_2/` untuk perintah di atas, sehingga hasil lengkap di `results_54/` tidak tertimpa. Gunakan `--output-dir` untuk memilih folder lain. Jika hanya memakai `--start` dan `--end` tanpa `--mote-id`, semua sensor tetap diproses dan hasilnya ditulis ke `results_54/`; tambahkan `--output-dir` bila hasil lengkap ingin dipertahankan.

Tanpa argumen tersebut, skrip memakai seluruh rentang data untuk semua sensor. Parameter bisa diubah di `config.json`: batas suhu, interval sampling, batas interpolasi, panjang maksimum segmen, noise, dan pengaturan filter.

## Berkas proyek

- `run_simulation.py`: titik masuk program; kode utama berada di paket `simulasi_filtering/`.
- `simulasi_filtering/`: modul program yang dikelompokkan berdasarkan tugasnya.
- `config.json`: konfigurasi eksperimen; default mencakup semua mote 1–54.
- `data/data.txt.gz`: dataset yang disertakan.
- `results_54/filtered_all_sensors.csv`: deret suhu acuan, noisy, dan keluaran filter untuk seluruh sensor yang dapat diproses.
- `results_54/per_sensor_metrics.csv`: status, panjang segmen, RMSE, SNR, dan metrik perubahan setiap sensor.
- `results_54/per_sensor_metrics_terformat.xlsx`: workbook per sensor dengan kolom metrik penting ditandai agar mudah dibaca.
- `results_54/metrics.csv`: ringkasan rata-rata dan median lintas sensor yang berhasil diproses.
- `results_54/parameter_sweep_summary.csv`: ringkasan 30 ulangan untuk setiap konfigurasi filter.
- `results_54/parameter_sweep_trials.csv`: rata-rata lintas sensor pada setiap ulangan Monte Carlo.
- `results_54/parameter_sweep_per_sensor.csv`: rincian per sensor, konfigurasi, dan ulangan.
- `results_54/data_quality_by_sensor.csv`: pembersihan dan kelengkapan data per mote.
- `results_54/temperature_out_of_range_distribution.csv`: frekuensi nilai suhu di luar batas.
- `results_54/preprocessing_comparison_mote_2.png`: data mentah, data yang ditandai luar-batas, dan sinyal setelah resampling/interpolasi.
- `results_54/filter_frequency_response.png` / `.csv`: respons magnitudo teoretis semua konfigurasi filter yang diuji.
- `results_54/welch_psd_mote_2.png` / `.csv`: PSD Welch dari referensi, noisy, Moving Average, dan Butterworth.
- `results_54/filter_error_mote_2.png` / `.csv`: selisih tiap keluaran filter terhadap referensi simulasi.
- `results_54/reference_signal_mote_2.png`: grafik khusus sinyal referensi setelah preprocessing, tanpa noisy atau hasil filter.
- `results_54/reference_vs_noisy_all_motes.png`: panel perbandingan suhu sebelum dan setelah noise untuk semua mote 1–54.
- `results_54/filter_comparisons/moving_average/`: satu gambar referensi dan Moving Average per mote.
- `results_54/filter_comparisons/butterworth/`: satu gambar referensi dan Butterworth per mote.
- `results_54/all_sensor_rmse.png`: perbandingan RMSE filter antar sensor.
- `results_54/all_sensor_snr.png`: perbandingan SNR (dB) sinyal noisy dan kedua filter pada tiap sensor.
- `results_54/all_sensor_signal_change.png`: perbandingan RMSE perubahan dan retensi perubahan sinyal antar sensor.
- `results_54/time_domain_mote_2.png` dan `results_54/frequency_domain_mote_2.png`: contoh grafik detail mote 2.
- `results_54/preprocessing_log.json`: hitungan data dan status seluruh sensor.
- `results_54/laporan_eksperimen.md`: metodologi, ringkasan hasil, dan keterbatasan.

## Struktur kode

```text
run_simulation.py                 titik masuk yang ringkas
simulasi_filtering/
├── cli.py                        argumen command line dan konfigurasi
├── data/
│   ├── dataset.py                pembacaan dan pembersihan dataset
│   └── preprocessing.py          resampling, interpolasi, dan segmen
├── filters/
│   ├── moving_average.py         Moving Average
│   └── butterworth.py            Butterworth dan koefisien SOS
├── analysis/metrics.py           RMSE, SNR, metrik perubahan, dan PSD
├── visualization/
│   ├── plotting.py               grafik domain waktu dan preprocessing
│   └── spectral.py               respons filter, error, dan PSD
├── reports/                      laporan satu sensor dan semua sensor
└── simulation/
    ├── single_sensor.py          alur satu sensor
    ├── all_sensors.py            alur semua sensor
    ├── parameter_sweep.py        uji parameter dan Monte Carlo
    └── runner.py                 pemilih alur simulasi
```

Kelas `IntelLabDataset` mengelola akses data. `SensorDataProcessor` menyiapkan grid dan segmen. `MovingAverageFilter` dan `ButterworthLowPassFilter` menyimpan parameter masing-masing filter, sedangkan `SignalMetrics` mengelompokkan perhitungan evaluasi. `SimulationRunner` menghubungkan komponen-komponen tersebut. Jadi alur bacanya adalah: CLI → runner → dataset/preprocessing → filter → metrik → visualisasi dan laporan.

## Data dan asumsi

Format dataset tidak memiliki header. Urutannya tanggal, waktu, epoch, mote ID, suhu, kelembapan, cahaya, tegangan. Parser mempertahankan kolom kosong agar posisi suhu tidak bergeser. Rentang ID yang dianalisis adalah 1–54; baris dengan ID di luar rentang, termasuk ID 55 ke atas, ditandai sebagai data bermasalah sesuai spesifikasi sumber dataset. Suhu di luar batas analisis 0–50 °C, kosong, atau tidak numerik tidak masuk ke sinyal bersih; jumlah, rentang nilai mentah, dan distribusi nilai luar-batas tetap dilaporkan. Batas 0–50 °C adalah aturan analisis proyek, bukan rentang spesifikasi resmi dataset. Nilai luar-batas menunjukkan masalah kualitas atau nilai ekstrem, tetapi tidak membuktikan penyebabnya adalah kerusakan sensor.

Timestamp duplikat digabung dengan metode pada `duplicate_timestamp_method`. Pembacaan dipisahkan menjadi run kontigu jika jarak waktu antarbaris melebihi `max_interpolation_gap_seconds` (default 150 detik). Run terpanjang tiap sensor disusun ulang pada interval 31 detik; nilai grid di antara timestamp valid diinterpolasi linear. `interpolated_samples` menghitung waktu grid yang tidak persis sama dengan timestamp mentah, bukan jumlah paket sensor yang hilang. Karena itu laporan juga mencatat jumlah timestamp mentah valid dan jeda sumber untuk segmen. Program memakai paling banyak 754 sampel per sensor dan memakai run lebih pendek jika hanya itu data kontigu yang tersedia. Sensor tanpa suhu valid atau segmen yang terlalu pendek dicatat dengan status dan tidak diberi metrik filter.

Audit dataset yang disertakan menemukan 408.133 dari 2.303.290 baris sensor (17,72%) di luar batas analisis 0–50 °C; 370.196 nilai (90,70% dari nilai luar-batas) tepat bernilai 122,153 °C. Sebanyak 290.069 baris luar-batas juga memiliki kelembapan di luar 0–100%. Ini mendukung dugaan artefak kualitas data, tetapi sumber tidak dapat memastikan apakah penyebabnya sensor, firmware, atau pencatatan. Dokumentasi sumber menyebut suhu dalam °C dan kelembapan 0–100%, sekaligus menyatakan tidak menjamin akurasi kualitas data: [Intel Lab Data](https://db.csail.mit.edu/labdata/labdata.html).

Pada segmen Mote 2 yang dianalisis, terdapat 605 timestamp pengukuran valid unik untuk 754 titik grid (80,2% dari jumlah target grid). Sebanyak 753 titik grid dihitung sebagai interpolasi karena waktunya tidak tepat sama dengan timestamp pengukuran; ini bukan berarti 753 paket hilang, meski jumlah pengukuran sumber memang lebih rendah daripada jumlah target grid. Jeda antarpengukuran median 31,28 detik dan maksimum 148,36 detik, sedangkan batas interpolasi adalah 150 detik. Saat deret grid dievaluasi kembali pada timestamp asli, selisih absolut rata-rata 0,0044 °C dan maksimum 0,2248 °C. Grafik perbandingan memperlihatkan pengukuran mentah dan hasil resampling pada skala suhu yang diperbesar.

Noise Gaussian memiliki simpangan baku 0,5 °C sebagai asumsi simulasi. Untuk hasil default, seed per mote adalah seed konfigurasi + ID mote. Uji sensitivitas melakukan 30 ulangan memakai seed turunan dari seed konfigurasi, ID mote, dan nomor ulangan; semua konfigurasi filter menerima deret noisy yang sama pada setiap pasangan sensor–ulangan.

RMSE adalah akar rata-rata kuadrat error dari referensi. SNR dalam dB memakai daya sinyal referensi terpusat `mean((reference - mean(reference))²)` dan daya error `mean((estimate - reference)²)`. Nilai agregat memberi bobot yang sama kepada setiap sensor, walaupun panjang segmennya berbeda. Karena periode tiap sensor dapat berbeda, gunakan hasil per sensor saat menafsirkan perbandingan.

## Uji parameter dan cara membaca hasilnya

Grid di `config.json` menguji Moving Average dengan jendela 3, 5, 7, 9, 15, 21, 31, 41, 51, 71, dan 101 sampel; Butterworth dengan cutoff 0,0001; 0,0002; 0,0003; 0,0004; 0,0005; 0,0007; 0,001; 0,002; 0,003; 0,005; dan 0,01 Hz pada orde 2 dan 4. Hasil yang tersimpan di `results_54/` masih memakai grid lama (jendela 3–9 sampel, cutoff 0,001–0,01 Hz) sampai simulasi dijalankan ulang. Nilai ini adalah rentang uji sensitivitas, bukan parameter yang sebelumnya telah terbukti paling cocok. Cutoff 0,003 Hz setara skala periode sekitar 333 detik; hasil eksperimen membantu mengukur dampaknya pada data yang tersedia.

Selain RMSE dan SNR, laporan mencatat RMSE perubahan suhu antar-sampel, gain perubahan, dan korelasi perubahan. Gain 100% berarti perubahan referensi muncul dengan amplitudo yang sama pada keluaran; nilai lebih rendah berarti teredam, dan nilai lebih tinggi berarti diperkuat. Korelasi menunjukkan apakah polanya searah. Baca ketiganya bersama-sama. Simpangan baku pada `parameter_sweep_summary.csv` adalah variasi antar 30 nilai rata-rata lintas sensor, sehingga menunjukkan konsistensi hasil agregat terhadap realisasi noise.

Analisis frekuensi memisahkan tiga hal. `filter_frequency_response.png` adalah respons teoretis koefisien filter pada frekuensi; untuk Butterworth, kurva menampilkan magnitudo efektif dua lintasan `filtfilt` (`|H|²`). `welch_psd_mote_2.png` adalah PSD empiris dari data memakai Hann periodik, segmen 128 sampel, overlap 64 sampel, mean per segmen dikurangi, lalu periodogram dirata-ratakan. Nilainya bersatuan °C²/Hz (ditampilkan dalam dB). `filter_error_mote_2.png` menunjukkan keluaran dikurangi referensi untuk melihat distorsi pada domain waktu. `frequency_domain_mote_2.png` yang lama tetap berupa spektrum amplitudo FFT, bukan PSD.

Untuk bagian Butterworth orde 2, koefisien biquad memakai `k = tan(π fc / fs)`, `Q = 1/√2`, `D = 1 + k/Q + k²`, dan `a2 = (1 - k/Q + k²)/D`. Penyaringan maju-mundur mempertahankan fase nol.

## Uji kesamaan filter Python dan web

Moving Average dan Butterworth diimplementasikan dua kali: di `simulasi_filtering/filters/` dan di `web/src/lib/simulation.ts`. Uji berikut memberi sinyal tetap yang sama ke keduanya, tanpa pembangkit noise masing-masing, lalu membandingkan keluarannya sampel demi sampel. Jalankan dari folder utama proyek:

```powershell
python -m unittest discover -s tests -t . -v
```

Diperlukan NumPy dari `requirements.txt` dan Node.js 22.18 atau lebih baru di PATH; `npm install` tidak diperlukan. Toleransinya adalah selisih absolut 1e-9 °C per sampel (`TOLERANCE_C` di `tests/test_filter_parity.py`), cukup untuk pembulatan float64 tetapi jauh di bawah ketelitian data suhu.

## Dashboard web lokal

Versi web untuk mempelajari alur dan menjalankan simulasi interaktif tersedia di [web/README.md](web/README.md). Jalankan `npm install` dan `npm run dev` dari folder `web`, lalu buka `http://localhost:3000`. Dashboard memakai data preprocessing proyek ini; Supabase digunakan untuk login dan menyimpan riwayat simulasi.

