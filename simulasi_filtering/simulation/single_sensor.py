"""Alur filtering dan ekspor hasil untuk satu sensor."""

from __future__ import annotations

import bisect
import csv
import json
import math
from pathlib import Path
from typing import Any

import numpy as np

from ..analysis.metrics import SignalMetrics
from ..constants import PROJECT_ROOT
from ..data.dataset import IntelLabDataset, parse_datetime
from ..data.preprocessing import SensorDataProcessor
from ..filters import ButterworthLowPassFilter, MovingAverageFilter
from ..reports.single_sensor import make_report
from ..visualization.plotting import (
    draw_plot,
    write_noise_comparison_plot,
    write_reference_signal_plot,
)


def write_outputs(config: dict[str, Any], dataset_path: Path, output_dir: Path) -> dict[str, Any]:
    dataset = IntelLabDataset(config, dataset_path)
    period_start = parse_datetime(config["period_start"], "period_start")
    period_end = parse_datetime(config["period_end"], "period_end")
    observations, counters = dataset.load_selected_temperatures()
    grid_times, grid_values, interpolated_all, unfilled_all = SensorDataProcessor.resample_with_limited_interpolation(
        observations, period_start, period_end,
        int(config["resample_interval_seconds"]), float(config["max_interpolation_gap_seconds"]),
    )
    segment_start, segment_end, longest_run = SensorDataProcessor.first_complete_segment(
        grid_values, int(config["segment_samples"]),
    )
    segment_times = grid_times[segment_start:segment_end]
    reference = grid_values[segment_start:segment_end].copy()

    observation_times = [item[0] for item in observations]
    segment_interpolated = sum(
        1 for timestamp in segment_times
        if (position := bisect.bisect_left(observation_times, timestamp)) >= len(observation_times)
        or observation_times[position] != timestamp
    )

    noise_config = config["noise"]
    noise_sigma = float(noise_config["std_dev_c"])
    if not math.isfinite(noise_sigma) or noise_sigma < 0:
        raise ValueError("noise.std_dev_c harus berupa angka finite yang tidak negatif.")
    noisy = reference + np.random.default_rng(int(noise_config["seed"])).normal(0.0, noise_sigma, size=len(reference))

    ma_config = config["moving_average"]
    ma_result = MovingAverageFilter(int(ma_config["window_samples"])).apply(noisy)
    sample_rate = 1.0 / float(config["resample_interval_seconds"])
    butter_config = config["butterworth"]
    butter_filter = ButterworthLowPassFilter(
        int(butter_config["order"]), float(butter_config["cutoff_hz"]), sample_rate,
    )
    butter_result = butter_filter.apply(noisy)
    conditions = {
        "Sinyal noisy": noisy,
        "Moving Average": ma_result,
        "Butterworth Low-Pass": butter_result,
    }
    metrics: list[dict[str, float | str]] = []
    for method, values in conditions.items():
        rmse, snr_db, signal_power, error_power = SignalMetrics.calculate(reference, values)
        metrics.append({
            "condition": method,
            "rmse_c": rmse,
            "snr_db": snr_db,
            "reference_variance_c2": signal_power,
            "error_mean_square_c2": error_power,
        })

    output_dir.mkdir(parents=True, exist_ok=True)
    with (output_dir / "filtered_segment.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.writer(destination)
        writer.writerow(["timestamp", "reference_temp_c", "noisy_temp_c", "moving_average_temp_c", "butterworth_temp_c"])
        for timestamp, *numbers in zip(segment_times, reference, noisy, ma_result, butter_result):
            writer.writerow([timestamp.isoformat(sep=" ")] + [f"{float(number):.10f}" for number in numbers])

    with (output_dir / "metrics.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        fields = ["condition", "rmse_c", "snr_db", "reference_variance_c2", "error_mean_square_c2"]
        writer = csv.DictWriter(destination, fieldnames=fields)
        writer.writeheader()
        for row in metrics:
            writer.writerow({key: (f"{value:.10f}" if isinstance(value, float) else value) for key, value in row.items()})

    counters.update({
        "resample_grid_points": len(grid_times),
        "resampled_points_interpolated_within_gap_limit": interpolated_all,
        "resampled_points_left_unfilled": unfilled_all,
        "longest_contiguous_resampled_run_samples": longest_run,
        "selected_segment_samples": len(segment_times),
        "resampled_grid_points_not_used_in_segment": len(grid_times) - len(segment_times),
        "selected_segment_interpolated_samples": segment_interpolated,
        "selected_segment_start": segment_times[0].isoformat(sep=" "),
        "selected_segment_end": segment_times[-1].isoformat(sep=" "),
        "reference_signal_plot_file": f"reference_signal_mote_{config['mote_id']}.png",
        "noise_comparison_plot_file": f"reference_vs_noisy_mote_{config['mote_id']}.png",
    })
    (output_dir / "preprocessing_log.json").write_text(json.dumps(counters, indent=2, ensure_ascii=False), encoding="utf-8")

    resolved_config = dict(config)
    resolved_config["dataset_file"] = f"data/{dataset_path.name}" if dataset_path.parent.name == "data" else str(dataset_path)
    resolved_config["output_dir"] = str(output_dir.relative_to(PROJECT_ROOT)) if output_dir.is_relative_to(PROJECT_ROOT) else str(output_dir)
    resolved_config["sample_rate_hz"] = sample_rate
    resolved_config["selected_segment_start"] = segment_times[0].isoformat(sep=" ")
    resolved_config["selected_segment_end"] = segment_times[-1].isoformat(sep=" ")
    (output_dir / "experiment_config.json").write_text(json.dumps(resolved_config, indent=2, ensure_ascii=False), encoding="utf-8")

    x_hours = np.arange(len(segment_times), dtype=float) * int(config["resample_interval_seconds"]) / 3600.0
    time_ticks = []
    for tick in np.linspace(0, len(segment_times) - 1, 7):
        index = int(round(float(tick)))
        time_ticks.append((float(index) * int(config["resample_interval_seconds"]) / 3600.0, segment_times[index].strftime("%H:%M")))
    colors = {"reference": "#16803c", "noisy": "#e58b19", "ma": "#1769aa", "butter": "#8b4fa3"}
    draw_plot(
        output_dir / "time_domain.png",
        "Perbandingan Filter pada Data Suhu Intel Lab",
        "Waktu (14 Maret 2004, jam pada timestamp dataset)", "Suhu (°C)", x_hours,
        [("Referensi simulasi", reference, colors["reference"]),
         ("Sinyal noisy", noisy, colors["noisy"]),
         ("Moving Average", ma_result, colors["ma"]),
         ("Butterworth", butter_result, colors["butter"])],
        time_ticks, lambda value: f"{value:.2f}",
    )
    write_reference_signal_plot(
        segment_times, reference, int(config["mote_id"]),
        int(config["resample_interval_seconds"]), output_dir,
    )
    write_noise_comparison_plot(
        segment_times, reference, noisy, int(config["mote_id"]),
        int(config["resample_interval_seconds"]), output_dir,
    )

    window = np.hanning(len(reference))
    window_sum = float(np.sum(window))
    frequencies = np.fft.rfftfreq(len(reference), d=1.0 / sample_rate)
    spectrum_series = []
    for name, values, color in [
        ("Referensi", reference, colors["reference"]),
        ("Noisy", noisy, colors["noisy"]),
        ("Moving Average", ma_result, colors["ma"]),
        ("Butterworth", butter_result, colors["butter"]),
    ]:
        amplitude = np.abs(np.fft.rfft((values - np.mean(values)) * window)) / window_sum
        if len(amplitude) > 2:
            amplitude[1:-1] *= 2.0
        spectrum_series.append((name, amplitude, color))

    with (output_dir / "frequency_spectrum.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.writer(destination)
        writer.writerow(["frequency_hz", "reference_amplitude_c", "noisy_amplitude_c", "moving_average_amplitude_c", "butterworth_amplitude_c"])
        for index, frequency in enumerate(frequencies):
            writer.writerow([f"{float(frequency):.10f}"] + [f"{float(series[1][index]):.10f}" for series in spectrum_series])

    nyquist = sample_rate / 2
    frequency_ticks = [(nyquist * index / 6, f"{nyquist * index / 6:.3f}") for index in range(7)]
    spectrum_plot_series = [
        (name, 20.0 * np.log10(np.maximum(amplitude, 1e-6)), color)
        for name, amplitude, color in spectrum_series
    ]
    draw_plot(
        output_dir / "frequency_domain.png",
        "Spektrum Sinyal sebelum dan sesudah Filter",
        "Frekuensi (Hz)", "Amplitudo (dB re 1 °C)", frequencies, spectrum_plot_series,
        frequency_ticks, lambda value: f"{value:.3f}", cutoff_hz=float(butter_config["cutoff_hz"]), x_max=nyquist,
    )

    metric_by_name = {row["condition"]: row for row in metrics}
    report = make_report(config, counters, metric_by_name, segment_times[0], segment_times[-1], sample_rate)
    (output_dir / "laporan_eksperimen.md").write_text(report, encoding="utf-8")
    return counters
