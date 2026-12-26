"""Laporan agregat dan audit kualitas untuk seluruh sensor."""

from __future__ import annotations

from typing import Any


def _join_values(values: list[Any]) -> str:
    items = [f"{value:g}" for value in values]
    if len(items) < 2:
        return "".join(items)
    if len(items) == 2:
        return " dan ".join(items)
    return ", ".join(items[:-1]) + f", dan {items[-1]}"


def _edge_effect_section(config: dict[str, Any], edge_summary: list[dict[str, Any]]) -> str:
    """Tunjukkan apakah metode terbaik berubah bila ujung sinyal dinilai terpisah."""
    by_method = [[row for row in edge_summary if row["method"] == method] for method in ("Moving Average", "Butterworth")]
    if not all(by_method):
        return ""

    def compare(region: int, column: str) -> tuple[dict[str, Any], dict[str, Any], int]:
        best_per_method = [min(rows, key=lambda row: row[column]) for rows in by_method]
        lower, higher = sorted(best_per_method, key=lambda row: row[column])
        wins = sum(a[region] < b[region] for a, b in zip(lower["rmse_by_trial_c"], higher["rmse_by_trial_c"], strict=True))
        return lower, higher, wins

    whole, whole_other, whole_wins = compare(0, "mean_rmse_whole_c")
    middle, middle_other, middle_wins = compare(1, "mean_rmse_middle_c")
    shown = {row["configuration"]: row for row in (whole, whole_other, middle, middle_other)}
    table = "\n".join(
        f"| {name} | {row['mean_rmse_whole_c']:.4f} | {row['mean_rmse_middle_c']:.4f} | {row['mean_rmse_ends_c']:.4f} |"
        for name, row in shown.items()
    )
    if whole["method"] == middle["method"]:
        conclusion = f"{whole['method']} lebih rendah pada keduanya, jadi urutan ini bukan akibat ujung sinyal."
    else:
        conclusion = (
            f"Jadi keunggulan {whole['method']} pada seluruh sinyal berasal dari ujung sinyal; "
            f"di bagian tengah, {middle['method']} lebih dekat ke referensi."
        )
    repetitions, samples_per_end = whole["repetitions"], whole["samples_per_end"]
    minutes = samples_per_end * int(config["resample_interval_seconds"]) / 60
    return f"""

### Pengaruh ujung sinyal

Di awal dan akhir sinyal, filter tidak punya data di salah satu sisi, sehingga kekurangannya diisi dari sampel tepi yang ber-noise. Untuk melihat pengaruhnya, RMSE dihitung terpisah untuk {samples_per_end} sampel pertama dan terakhir (sekitar {minutes:.0f} menit di tiap ujung) dan untuk bagian tengahnya. Uji ini memakai {whole['sensors_per_trial']} sensor yang segmennya minimal {whole['min_segment_samples']} sampel, jadi angka seluruh sinyal di sini bisa sedikit berbeda dari tabel sebelumnya. Angka adalah rata-rata lintas sensor dan {repetitions} ulangan.

| Konfigurasi terbaik tiap metode | RMSE seluruh sinyal (°C) | RMSE bagian tengah (°C) | RMSE kedua ujung (°C) |
|---|---:|---:|---:|
{table}

Pada seluruh sinyal, `{whole['configuration']}` lebih rendah daripada `{whole_other['configuration']}` di {whole_wins} dari {repetitions} ulangan. Pada bagian tengah, `{middle['configuration']}` lebih rendah daripada `{middle_other['configuration']}` di {middle_wins} dari {repetitions} ulangan. {conclusion} `parameter_sweep_edge_effect.csv` memuat angka untuk semua konfigurasi."""


def make_all_sensor_report(
    config: dict[str, Any], log: dict[str, Any], summary: list[dict[str, Any]],
    sensors: list[dict[str, Any]], sweep_summary: list[dict[str, Any]], edge_summary: list[dict[str, Any]],
) -> str:
    processed = [row for row in sensors if row["status"] == "processed"]
    no_data = [row["mote_id"] for row in sensors if row["status"] == "no_valid_temperature"]
    summary_table = "\n".join(
        f"| {row['condition']} | {row['sensors_processed']} | {row['mean_rmse_c']:.4f} | {row['median_rmse_c']:.4f} | {row['mean_snr_db']:.2f} |"
        for row in summary
    )
    sensor_table = "\n".join(
        f"| {row['mote_id']} | {row['status']} | {row['valid_temperature_rows']} | {row['segment_samples']} | "
        f"{float(row['rmse_Butterworth Low-Pass']):.4f} |" if row["status"] == "processed"
        else f"| {row['mote_id']} | {row['status']} | {row['valid_temperature_rows']} | {row['segment_samples']} | - |"
        for row in sensors
    )
    sweep_table = "\n".join(
        f"| {row['configuration']} | {row['sensors_per_trial']} | {row['mean_rmse_c']:.4f} ± {row['std_between_trials_rmse_c']:.4f} | "
        f"{row['mean_snr_db']:.2f} ± {row['std_between_trials_snr_db']:.2f} | "
        f"{row['mean_change_rmse_c_per_sample']:.4f} | {row['mean_change_retention_pct']:.1f}% | {row['mean_change_correlation']:.3f} |"
        for row in sweep_summary
    )
    filter_sweep = [row for row in sweep_summary if row["method"] != "Noisy baseline"]
    best_rmse = min(filter_sweep, key=lambda row: row["mean_rmse_c"]) if filter_sweep else None
    highest_gain = max(filter_sweep, key=lambda row: row["mean_change_retention_pct"]) if filter_sweep else None
    if best_rmse and highest_gain:
        tradeoff_summary = (
            f"RMSE terendah pada grid ini berasal dari `{best_rmse['configuration']}` "
            f"(RMSE {best_rmse['mean_rmse_c']:.4f} °C; SNR {best_rmse['mean_snr_db']:.2f} dB), "
            f"tetapi gain perubahan hanya {best_rmse['mean_change_retention_pct']:.1f}% "
            f"(korelasi perubahan {best_rmse['mean_change_correlation']:.3f}). "
            f"Gain tertinggi adalah `{highest_gain['configuration']}` "
            f"({highest_gain['mean_change_retention_pct']:.1f}%; RMSE {highest_gain['mean_rmse_c']:.4f} °C; "
            f"korelasi perubahan {highest_gain['mean_change_correlation']:.3f}). Ini menunjukkan kompromi; "
            "gain tinggi sendiri tidak menjamin perubahan mengikuti polanya."
        )
    else:
        tradeoff_summary = "Aktifkan parameter_sweep untuk menghasilkan perbandingan Monte Carlo."
    windows_text = _join_values(sorted({row["window_samples"] for row in filter_sweep if row["method"] == "Moving Average"}))
    cutoffs_text = _join_values(sorted({row["cutoff_hz"] for row in filter_sweep if row["method"] == "Butterworth"}))
    orders_text = _join_values(sorted({row["order"] for row in filter_sweep if row["method"] == "Butterworth"}))
    short_segments = [row for row in processed if row["segment_samples"] < int(config["segment_samples"])]
    short_segment_ids = ", ".join(str(row["mote_id"]) for row in short_segments) or "tidak ada"
    mote30 = next((row for row in sensors if row["mote_id"] == 30), None)
    if mote30 and int(mote30["raw_sensor_rows"]):
        mote30_outlier_rate = 100.0 * int(mote30["out_of_range_temperature_rows"]) / int(mote30["raw_sensor_rows"])
        mote30_quality = (
            f"{int(mote30['out_of_range_temperature_rows']):,}/{int(mote30['raw_sensor_rows']):,} "
            f"({mote30_outlier_rate:.2f}%)"
        )
    else:
        mote30_quality = "tidak tersedia pada cakupan pilihan"
    comparison = log.get("preprocessing_comparison", {})
    comparison_text = (
        f"Mote {comparison.get('mote_id', config.get('preprocessing_comparison_mote_id', 2))}: "
        f"{comparison.get('raw_in_range_unique_timestamps_in_segment', 0)} pengukuran asli valid unik dibanding "
        f"{comparison.get('interpolated_grid_points', 0) + comparison.get('exact_raw_timestamp_grid_points', 0)} titik grid; "
        f"jeda sumber median/maks {comparison.get('source_gap_median_seconds', float('nan')):.2f}/"
        f"{comparison.get('source_gap_max_seconds', float('nan')):.2f} detik; "
        f"{comparison.get('source_gaps_over_two_intervals', 0)} jeda lebih dari dua interval sampling. "
        f"Saat deret grid dievaluasi kembali pada timestamp mentah, selisih absolut rata-rata/maks "
        f"{comparison.get('grid_reconstruction_mean_absolute_error_c', float('nan')):.4f}/"
        f"{comparison.get('grid_reconstruction_max_absolute_error_c', float('nan')):.4f} °C."
    )
    period = "seluruh rentang data" if not config.get("period_start") else f"{config['period_start']} sampai sebelum {config['period_end']}"
    return f"""# Laporan simulasi filtering suhu untuk semua sensor

## Ringkasan

Program memproses {len(sensors)} ID mote dalam rentang data: {len(processed)} sensor memiliki segmen suhu yang dapat difilter dan {len(no_data)} sensor tidak memiliki suhu valid{(' (mote ' + ', '.join(map(str, no_data)) + ')') if no_data else ''}. Analisis memakai {period}. Karena lama dan kelengkapan data berbeda antar sensor, panjang segmen hasil bervariasi. Ringkasan agregat memberi bobot sama untuk setiap sensor yang berhasil diproses.

## Hasil konfigurasi default per sensor

| Kondisi | Sensor diproses | Rata-rata RMSE (°C) | Median RMSE (°C) | Rata-rata SNR (dB) |
|---|---:|---:|---:|---:|
{summary_table}

Tabel ini memakai satu deret noise per sensor untuk konfigurasi default. Nilai ini memudahkan pemeriksaan hasil tiap sensor; perbandingan parameter dan variasi noise 30 ulangan ada pada bagian berikutnya.

## Uji parameter dan Monte Carlo

Uji ini membandingkan Moving Average dengan jendela {windows_text} sampel serta Butterworth dengan cutoff {cutoffs_text} Hz pada orde {orders_text}. Simpangan baku noise tetap {config['noise']['std_dev_c']} °C. Setiap konfigurasi memakai data sensor dan noise yang sama dalam ulangan yang sama, sehingga perbandingan berpasangan; 30 ulangan memakai noise yang dibuat ulang dengan seed berbeda secara deterministik.

Angka `rata-rata ± SD` di bawah merangkum 30 nilai rata-rata lintas sensor (bobot sama untuk tiap sensor). SD mengukur variasi antarulangan Monte Carlo pada rata-rata lintas sensor. RMSE dan error perubahan lebih kecil umumnya lebih baik. SNR lebih besar umumnya lebih baik. `gain perubahan` mengukur seberapa besar perubahan referensi antarsampel muncul searah pada hasil filter: 100% berarti gain sama, nilai di bawah 100% berarti teredam, dan di atas 100% berarti diperkuat. Korelasi perubahan menunjukkan kesesuaian arah/pola. Baca keduanya bersama RMSE perubahan.

| Konfigurasi | Sensor/ulangan | RMSE (°C), mean ± SD | SNR (dB), mean ± SD | RMSE perubahan (°C/sampel) | Gain perubahan | Korelasi Δ |
|---|---:|---:|---:|---:|---:|---:|
{sweep_table}

{tradeoff_summary} Angka ini menguji rentang parameter yang dicantumkan; tidak otomatis membuktikan ada satu konfigurasi terbaik untuk semua sensor. `parameter_sweep_summary.csv` memuat seluruh angka, `parameter_sweep_trials.csv` memuat hasil rata-rata tiap ulangan, dan `parameter_sweep_per_sensor.csv` memuat rincian per sensor.{_edge_effect_section(config, edge_summary)}

## Audit kualitas data dan pembersihan

| Pemeriksaan | Hasil |
|---|---:|
| Baris sensor mote 1–54 | {log.get('sensor_rows_in_scope', 0):,} |
| Rentang suhu mentah numerik yang tercatat | {log.get('min_observed_temperature_c', '')}–{log.get('max_observed_temperature_c', '')} °C |
| Suhu di bawah {config['temperature_min_c']} °C | {log.get('below_range_temperature_rows', 0):,} |
| Suhu di atas {config['temperature_max_c']} °C | {log.get('above_range_temperature_rows', 0):,} |
| Total suhu di luar batas | {log.get('out_of_range_temperature_rows', 0):,} ({log.get('out_of_range_temperature_pct_of_sensor_rows', 0.0):.2f}%) |
| Banyak nilai suhu luar-batas yang berbeda | {log.get('distinct_out_of_range_temperature_values', 0):,} |
| Suhu luar-batas yang bersamaan dengan RH di luar 0–100% | {log.get('out_of_range_temperature_rows_with_out_of_range_humidity', 0):,} |
| Nilai suhu luar-batas paling sering | {log.get('most_common_out_of_range_temperature_c', '')} °C: {log.get('most_common_out_of_range_temperature_rows', 0):,} baris ({log.get('most_common_out_of_range_temperature_pct', 0.0):.2f}% dari suhu luar-batas) |
| Nilai luar-batas itu juga memiliki RH di luar 0–100% | {log.get('most_common_out_of_range_temperature_with_out_of_range_humidity_rows', 0):,} baris |
| Sensor 30 di luar batas | {mote30_quality} |
| Sensor dengan segmen lebih pendek dari {config['segment_samples']} sampel | {len(short_segments)}: mote {short_segment_ids} |

Dataset mendefinisikan suhu dalam °C dan kelembapan relatif dalam 0–100%, tetapi sumbernya juga menyatakan tidak menjamin kualitas atau akurasi rekaman ([dokumentasi Intel Lab](https://db.csail.mit.edu/labdata/labdata.html)). Batas 0–50 °C di proyek ini adalah aturan penyaringan analisis, bukan rentang spesifikasi yang diberikan sumber. Karena itu nilai luar-batas ditandai dan tidak dimasukkan ke sinyal suhu bersih, tetapi hitungannya dan distribusi nilainya tetap disimpan untuk audit.

Dominasi nilai persis {log.get('most_common_out_of_range_temperature_c', '')} °C serta banyaknya rekaman dengan RH di luar rentang mendukung dugaan adanya artefak kualitas data, bukan pembacaan suhu ruang yang sebenarnya. Namun dataset tidak menyediakan status kesehatan sensor atau ground truth, jadi penyebabnya belum dapat dipastikan sebagai kerusakan sensor, konversi firmware, atau masalah ingest. Nilai luar-batas lainnya juga tidak otomatis memiliki penyebab yang sama. Khusus mote 30, {mote30_quality} ditandai oleh aturan saat ini; tabel `data_quality_by_sensor.csv` memuat rinciannya per mote.

## Pemeriksaan resampling dan interpolasi

Grafik `preprocessing_comparison_mote_{config.get('preprocessing_comparison_mote_id', 2)}.png` menumpangkan pengukuran asli, pengukuran di luar batas, dan deret setelah validasi serta resampling. {comparison_text} Untuk Mote 2, 605 pengukuran sumber dibanding 754 titik grid berarti jumlah observasi hanya 80.2% dari jumlah grid target. Jadi 753 titik interpolasi bukan berarti 753 paket hilang, tetapi memang ada pembacaan yang lebih jarang dan jeda yang diisi. Selisih kecil saat rekonstruksi grid diperiksa kembali pada timestamp mentah, namun interpolasi linear tetap tidak dapat memulihkan perubahan cepat yang mungkin terjadi di dalam jeda.

## Data dan proses

- Dataset berisi {log['raw_lines']:,} baris fisik. Parser mempertahankan posisi kolom kosong pada format tanpa header: tanggal, waktu, epoch, mote ID, suhu, kelembapan, cahaya, tegangan.
- Cakupan ID sensor yang dianalisis: mote {min(log['sensor_ids'])} sampai {max(log['sensor_ids'])} ({len(log['sensor_ids'])} ID). Baris dengan ID di luar cakupan diabaikan sebagai data tidak valid/bergeser.
- Suhu kosong, nonnumerik, tidak finite, atau di luar asumsi {config['temperature_min_c']}–{config['temperature_max_c']} °C dikeluarkan. Batas ini asumsi analisis, bukan rentang resmi atau jaminan akurasi sensor.
- Timestamp duplikat digabung memakai {config.get('duplicate_timestamp_method', 'mean')}.
- Untuk tiap sensor, program memilih run terpanjang yang tidak memiliki gap antar-pembacaan lebih dari {config['max_interpolation_gap_seconds']} detik, kemudian menyusunnya pada interval {config['resample_interval_seconds']} detik. Hanya sampai {config['segment_samples']} sampel pertama dipakai; segmen bisa lebih pendek bila run terpanjang sensor tersebut lebih pendek.
- Noise Gaussian memiliki simpangan baku {config['noise']['std_dev_c']} °C. Pada tabel konfigurasi default, seed per sensor adalah seed konfigurasi + mote ID. Pada Monte Carlo, seed dibentuk dari seed konfigurasi, mote ID, dan nomor ulangan; semua konfigurasi filter memakai deret noise yang sama dalam pasangan sensor–ulangan.
- Moving Average memakai jendela {config['moving_average']['window_samples']} sampel. Butterworth memakai orde {config['butterworth']['order']} dan cutoff {config['butterworth']['cutoff_hz']} Hz. Kedua metode dibandingkan pada sampel acuan dan noise yang sama untuk setiap sensor.
- Referensi adalah data setelah prapemrosesan sebelum noise buatan, bukan ground truth suhu fisik.

## Metrik

RMSE adalah akar rata-rata kuadrat selisih keluaran filter dengan referensi. SNR dihitung dalam dB dengan daya sinyal referensi terpusat `mean((reference - mean(reference))^2)` dibagi daya error `mean((estimate - reference)^2)`. RMSE perubahan membandingkan beda suhu antara sampel berurutan pada hasil filter dan referensi. Gain perubahan adalah kemiringan regresi perubahan hasil filter terhadap perubahan referensi setelah pemusatan; 100% berarti amplitudo perubahan sejajar dengan referensi. Korelasi perubahan menunjukkan kesesuaian polanya. Metrik perubahan memakai unit °C per sampel karena interval sampling 31 detik.

## Respons frekuensi, PSD, dan error

`filter_frequency_response.png` menampilkan respons magnitudo teoretis Moving Average untuk jendela yang diuji dan Butterworth untuk semua pasangan orde/cutoff pada grid eksperimen. CSV-nya berisi respons dalam dB pada {log.get('frequency_response', {}).get('frequency_points', 0)} titik frekuensi. Respons Butterworth dihitung dari koefisien biquad dan menampilkan implementasi maju-mundur, sehingga magnitudo efektif adalah `|H(f)|²`: pada cutoff desain, yang merupakan −3 dB untuk satu lintasan, respons dua lintasan sekitar −6 dB. Respons ini berbeda dari PSD hasil data.

`welch_psd_mote_2.png` adalah estimasi PSD dari referensi, noisy, Moving Average, dan Butterworth. Implementasi memakai metode Welch dengan segmen {log.get('welch_psd_mote_2', {}).get('segment_samples', 0)} sampel, overlap {log.get('welch_psd_mote_2', {}).get('overlap_samples', 0)}, {log.get('welch_psd_mote_2', {}).get('segments_averaged', 0)} periodogram rata-rata, jendela Hann periodik, dan pengurangan mean pada setiap segmen. PSD berdimensi °C²/Hz; grafik memakai skala dB. Langkah ini mengikuti definisi rata-rata modified periodogram pada [dokumentasi SciPy Welch](https://docs.scipy.org/doc/scipy/reference/generated/scipy.signal.welch.html).

`filter_error_mote_2.png` menunjukkan `e[n] = keluaran_filter[n] − referensi[n]`; garis nol berarti cocok dengan referensi simulasi. Karena referensi merupakan data yang sudah dibersihkan dan diinterpolasi, error ini mengukur selisih terhadap referensi analisis, bukan terhadap suhu fisik sebenarnya. Grafik `frequency_domain_mote_2.png` yang sudah ada tetap merupakan spektrum amplitudo FFT; `welch_psd_mote_2.png` adalah PSD.

## Hasil per sensor

| Mote ID | Status | Suhu valid | Sampel dianalisis | RMSE Butterworth (°C) |
|---:|---|---:|---:|---:|
{sensor_table}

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
- `preprocessing_comparison_mote_{config.get('preprocessing_comparison_mote_id', 2)}.png`: perbandingan pengukuran mentah, nilai yang ditandai luar-batas, dan hasil resampling/interpolasi.
- `filter_frequency_response.png` dan `filter_frequency_response.csv`: respons magnitudo teoretis untuk grid parameter filter.
- `welch_psd_mote_2.png` dan `welch_psd_mote_2.csv`: estimasi PSD Welch beserta nilai numeriknya.
- `filter_error_mote_2.png` dan `filter_error_mote_2.csv`: error per sampel untuk sinyal noisy dan kedua filter terhadap referensi.
- `reference_signal_mote_{config.get('preprocessing_comparison_mote_id', 2)}.png`: grafik khusus sinyal referensi setelah preprocessing.
- `reference_vs_noisy_all_motes.png`: perbandingan suhu sebelum dan setelah noise dalam panel untuk seluruh mote.
- `filter_comparisons/moving_average/mote_XX.png`: satu grafik referensi dan Moving Average per mote.
- `filter_comparisons/butterworth/mote_XX.png`: satu grafik referensi dan Butterworth per mote.
- `all_sensor_rmse.png`: perbandingan RMSE antar sensor.
- `all_sensor_snr.png`: perbandingan SNR (dB) antar sinyal dan sensor; SNR lebih tinggi berarti error relatif lebih kecil menurut definisi proyek.
- `all_sensor_signal_change.png`: RMSE perubahan dan retensi perubahan sinyal untuk setiap sensor.
- `time_domain_mote_2.png` dan `frequency_domain_mote_2.png`: contoh grafik detail untuk mote 2.
- `preprocessing_log.json` dan `experiment_config.json`: log data serta konfigurasi eksperimen.
"""
