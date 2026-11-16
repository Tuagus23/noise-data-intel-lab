"""Laporan eksperimen untuk satu sensor."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from ..data.dataset import parse_datetime


def make_report(
    config: dict[str, Any], counters: dict[str, Any], metrics: dict[str, dict[str, Any]],
    start: datetime, end: datetime, sample_rate: float,
) -> str:
    def metric(method: str, key: str) -> str:
        return f"{float(metrics[method][key]):.6f}"

    period_start = parse_datetime(config["period_start"], "period_start")
    period_end = parse_datetime(config["period_end"], "period_end")
    ma, butter = config["moving_average"], config["butterworth"]
    dropped_temperature = sum(counters.get(key, 0) for key in (
        "selected_rows_missing_temperature", "selected_rows_nonnumeric_temperature",
        "selected_rows_nonfinite_temperature", "selected_rows_out_of_range_temperature",
    ))
    return f"""# Laporan eksperimen simulasi filtering suhu

## Ringkasan

Eksperimen ini membandingkan Moving Average dan Butterworth Low-Pass pada mote {config['mote_id']} untuk periode {period_start:%Y-%m-%d %H:%M} sampai sebelum {period_end:%Y-%m-%d %H:%M}. Segmen {config['segment_samples']} sampel yang dianalisis berlangsung dari {start:%Y-%m-%d %H:%M:%S} sampai {end:%Y-%m-%d %H:%M:%S}. Sinyal referensi adalah suhu setelah prapemrosesan dan sebelum noise buatan; sinyal tersebut bukan ground truth suhu fisik.

## Hasil utama

| Kondisi | RMSE (°C) | SNR (dB) |
|---|---:|---:|
| Sinyal noisy | {metric('Sinyal noisy', 'rmse_c')} | {metric('Sinyal noisy', 'snr_db')} |
| Moving Average | {metric('Moving Average', 'rmse_c')} | {metric('Moving Average', 'snr_db')} |
| Butterworth Low-Pass | {metric('Butterworth Low-Pass', 'rmse_c')} | {metric('Butterworth Low-Pass', 'snr_db')} |

Pada segmen dan seed ini, metode dengan RMSE lebih kecil memberi keluaran yang lebih dekat ke referensi simulasi. Hasil satu segmen dengan satu seed tidak cukup untuk menyatakan suatu filter selalu lebih baik; ulangi eksperimen pada segmen dan seed lain sebelum membuat kesimpulan umum.

## Data dan prapemrosesan

- Dataset: `data/data.txt.gz`, format Intel Lab tanpa header dengan urutan tanggal, waktu, epoch, mote ID, suhu, kelembapan, cahaya, dan tegangan. Kolom kosong dipertahankan posisinya saat parsing.
- Baris fisik yang dibaca: {counters['raw_lines']:,}.
- Baris tanpa ID mote/kolom sensor yang dapat dipakai: {counters.get('rows_missing_mote_or_sensor_fields', 0):,}.
- Baris untuk mote dan periode terpilih: {counters['selected_sensor_period_rows']:,}; nilai suhu valid setelah pembersihan: {counters['valid_temperature_rows_after_cleaning']:,}.
- Nilai suhu kosong/non-numerik/tidak finite/di luar batas pada pilihan ini: {dropped_temperature:,}.
- Timestamp duplikat yang digabung dengan {config.get('duplicate_timestamp_method', 'mean')}: {counters['duplicate_rows_merged']:,}.
- Resampling: setiap {config['resample_interval_seconds']} detik. Interpolasi linear hanya dilakukan di antara pengamatan yang jaraknya paling lama {config['max_interpolation_gap_seconds']} detik; gap yang lebih panjang dibiarkan kosong.
- Titik grid yang diinterpolasi pada periode: {counters['resampled_points_interpolated_within_gap_limit']:,}; titik tanpa nilai: {counters['resampled_points_left_unfilled']:,}.
- Run kontigu terpanjang setelah resampling: {counters['longest_contiguous_resampled_run_samples']:,} sampel. Segmen evaluasi memakai {config['segment_samples']} sampel pertama dari run kontigu pertama yang cukup panjang.
- Rentang suhu analisis {config['temperature_min_c']}–{config['temperature_max_c']} °C adalah asumsi pemrosesan, bukan label resmi atau jaminan akurasi sensor.

## Metode dan parameter

- Noise buatan: Gaussian, simpangan baku {config['noise']['std_dev_c']} °C, seed {config['noise']['seed']}.
- Moving Average: jendela {ma['window_samples']} sampel; tepi ditangani dengan mengulang nilai ujung.
- Butterworth low-pass: orde {butter['order']}, cutoff {butter['cutoff_hz']} Hz, frekuensi sampling {sample_rate:.8f} Hz (Nyquist {sample_rate / 2:.8f} Hz). Implementasi memakai transformasi bilinear dan bagian orde dua; penyaringan maju-mundur menghasilkan fase nol.
- Grafik spektrum menampilkan amplitudo satu sisi pada skala logaritmik dB re 1 °C; `frequency_spectrum.csv` menyimpan amplitudo linear dalam °C.
- RMSE: akar dari rata-rata kuadrat selisih keluaran dengan referensi simulasi.
- SNR simulasi: `10 log10(P_ref / P_error)` dB, dengan `P_ref = mean((reference - mean(reference))^2)` dan `P_error = mean((estimate - reference)^2)`. Komponen DC suhu dihilangkan dari daya sinyal; definisi ini dipakai seragam untuk semua kondisi.

## Batasan dan interpretasi

Eksperimen bersifat offline dan hanya memakai satu mote, satu periode, satu segmen, serta satu seed noise. Noise Gaussian ditambahkan secara artifisial. Data sensor awal tidak dianggap sebagai ground truth fisik. Batas suhu, ambang interpolasi, dan parameter filter adalah pilihan analisis yang perlu diuji sensitivitasnya. Penyaringan maju-mundur (`filtfilt`) menggunakan sampel di masa depan dan bukan implementasi real-time.

## Berkas keluaran

- `filtered_segment.csv`: waktu, referensi, noisy, dan keluaran kedua filter.
- `metrics.csv`: RMSE, SNR, daya referensi terpusat, dan daya error.
- `frequency_spectrum.csv`: amplitudo spektrum satu sisi untuk setiap kondisi.
- `reference_signal_mote_{config['mote_id']}.png`: grafik sinyal referensi setelah preprocessing saja.
- `reference_vs_noisy_mote_{config['mote_id']}.png`: suhu referensi dibandingkan dengan suhu setelah noise ditambahkan.
- `time_domain.png` dan `frequency_domain.png`: grafik berlabel dan berlegenda.
- `experiment_config.json` dan `preprocessing_log.json`: parameter serta hitungan prapemrosesan.
"""
