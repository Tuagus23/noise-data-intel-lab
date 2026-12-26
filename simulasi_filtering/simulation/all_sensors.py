"""Alur filtering, audit kualitas, dan ekspor hasil seluruh sensor."""

from __future__ import annotations

import bisect
import csv
import json
import math
from datetime import timedelta
from pathlib import Path
from typing import Any

import numpy as np

from ..analysis.metrics import SignalMetrics
from ..constants import PROJECT_ROOT
from ..data.dataset import IntelLabDataset
from ..data.preprocessing import SensorDataProcessor
from ..filters import ButterworthLowPassFilter, MovingAverageFilter
from ..reports.all_sensors import make_all_sensor_report
from ..visualization.plotting import (
    draw_plot,
    draw_preprocessing_comparison,
    write_reference_signal_plot,
)
from ..visualization.spectral import (
    write_frequency_response_outputs,
    write_signal_error_outputs,
    write_welch_psd_outputs,
)
from ..visualization.summary import (
    write_filter_comparison_plots_by_mote,
    write_noise_comparison_all_motes_plot,
    write_signal_change_plot,
)
from .parameter_sweep import run_parameter_sweep


def write_all_sensor_outputs(config: dict[str, Any], dataset_path: Path, output_dir: Path) -> dict[str, Any]:
    dataset = IntelLabDataset(config, dataset_path)
    (
        sensor_ids, observations_by_mote, raw_counts, global_counts,
        raw_plot_rows, out_of_range_value_counts, out_of_range_value_bad_humidity_counts,
    ) = dataset.load_all_sensor_temperatures()
    step = int(config["resample_interval_seconds"])
    if step <= 0:
        raise ValueError("resample_interval_seconds harus lebih besar dari 0.")
    max_gap = float(config["max_interpolation_gap_seconds"])
    if not math.isfinite(max_gap) or max_gap <= 0:
        raise ValueError("max_interpolation_gap_seconds harus lebih besar dari 0.")
    requested_samples = int(config["segment_samples"])
    base_seed = int(config["noise"]["seed"])
    sigma = float(config["noise"]["std_dev_c"])
    if not math.isfinite(sigma) or sigma < 0:
        raise ValueError("noise.std_dev_c harus berupa angka finite yang tidak negatif.")
    output_dir.mkdir(parents=True, exist_ok=True)

    per_sensor_rows = []
    all_samples = []
    processed = {}
    condition_names = ["Sinyal noisy", "Moving Average", "Butterworth Low-Pass"]
    butter_config = config["butterworth"]
    sample_rate = 1.0 / step
    for mote_id in sensor_ids:
        observations = observations_by_mote[mote_id]
        counts = raw_counts[mote_id]
        row: dict[str, Any] = {
            "mote_id": mote_id,
            "status": "no_valid_temperature" if not observations else "pending",
            "raw_sensor_rows": counts.get("raw_sensor_rows", 0),
            "valid_temperature_rows": counts.get("valid_temperature_rows", 0),
            "missing_temperature_rows": counts.get("missing_temperature_rows", 0),
            "nonnumeric_temperature_rows": counts.get("nonnumeric_temperature_rows", 0),
            "nonfinite_temperature_rows": counts.get("nonfinite_temperature_rows", 0),
            "out_of_range_temperature_rows": counts.get("out_of_range_temperature_rows", 0),
            "below_range_temperature_rows": counts.get("below_range_temperature_rows", 0),
            "above_range_temperature_rows": counts.get("above_range_temperature_rows", 0),
            "min_observed_temperature_c": counts.get("min_observed_temperature_c", ""),
            "max_observed_temperature_c": counts.get("max_observed_temperature_c", ""),
            "duplicate_rows_merged": counts.get("duplicate_rows_merged", 0),
            "segment_start": "",
            "segment_end": "",
            "segment_samples": 0,
            "interpolated_samples": 0,
            "valid_unique_raw_observations_in_segment": 0,
            "source_gap_median_seconds": "",
            "source_gap_max_seconds": "",
            "source_gaps_over_2_intervals": 0,
            "grid_point_coverage_by_raw_unique_timestamps_pct": "",
            "noise_seed": base_seed + mote_id,
        }
        for condition in condition_names:
            row[f"rmse_{condition}"] = ""
            row[f"snr_db_{condition}"] = ""
            row[f"change_rmse_{condition}"] = ""
            row[f"change_retention_pct_{condition}"] = ""
        if observations:
            runs = SensorDataProcessor.split_contiguous_observations(observations, max_gap)
            best_run = max(runs, key=lambda segment: ((segment[-1][0] - segment[0][0]).total_seconds(), len(segment)))
            run_start, run_end = best_run[0][0], best_run[-1][0]
            grid_end_exclusive = run_end + timedelta(microseconds=1)
            grid_times, grid_values, _, _ = SensorDataProcessor.resample_with_limited_interpolation(
                best_run, run_start, grid_end_exclusive, step, max_gap,
            )
            segment_samples = min(requested_samples, len(grid_values))
            butter_filter = ButterworthLowPassFilter(
                int(butter_config["order"]), float(butter_config["cutoff_hz"]), sample_rate,
            )
            minimum_filter_samples = butter_filter.minimum_samples
            if segment_samples < minimum_filter_samples:
                row["status"] = "insufficient_samples_for_filtfilt"
            else:
                reference = grid_values[:segment_samples].copy()
                timestamps = grid_times[:segment_samples]
                seed = base_seed + mote_id
                noisy = reference + np.random.default_rng(seed).normal(0.0, sigma, size=segment_samples)
                ma = MovingAverageFilter(int(config["moving_average"]["window_samples"])).apply(noisy)
                butter = butter_filter.apply(noisy)
                outputs = {condition_names[0]: noisy, condition_names[1]: ma, condition_names[2]: butter}
                for condition, values in outputs.items():
                    rmse, snr_db, _, _ = SignalMetrics.calculate(reference, values)
                    change_metrics = SignalMetrics.calculate_changes(reference, values)
                    row[f"rmse_{condition}"] = rmse
                    row[f"snr_db_{condition}"] = snr_db
                    row[f"change_rmse_{condition}"] = change_metrics["change_rmse_c_per_sample"]
                    row[f"change_retention_pct_{condition}"] = change_metrics["change_retention_pct"]
                obs_times = [item[0] for item in best_run]
                interpolated = sum(1 for ts in timestamps if (idx := bisect.bisect_left(obs_times, ts)) >= len(obs_times) or obs_times[idx] != ts)
                segment_observations = [
                    ts for ts, _ in observations if timestamps[0] <= ts <= timestamps[-1]
                ]
                source_gaps = np.asarray([
                    (right - left).total_seconds()
                    for left, right in zip(segment_observations, segment_observations[1:])
                ], dtype=float)
                row.update({
                    "status": "processed",
                    "segment_start": timestamps[0].isoformat(sep=" "),
                    "segment_end": timestamps[-1].isoformat(sep=" "),
                    "segment_samples": segment_samples,
                    "interpolated_samples": interpolated,
                    "valid_unique_raw_observations_in_segment": len(segment_observations),
                    "source_gap_median_seconds": float(np.median(source_gaps)) if len(source_gaps) else "",
                    "source_gap_max_seconds": float(np.max(source_gaps)) if len(source_gaps) else "",
                    "source_gaps_over_2_intervals": int(np.count_nonzero(source_gaps > 2 * step)),
                    "grid_point_coverage_by_raw_unique_timestamps_pct": 100.0 * len(segment_observations) / segment_samples,
                })
                processed[mote_id] = {
                    "timestamps": timestamps, "reference": reference, "noisy": noisy,
                    "ma": ma, "butter": butter, "sample_rate": sample_rate,
                }
                for index, timestamp in enumerate(timestamps):
                    all_samples.append({
                        "mote_id": mote_id,
                        "timestamp": timestamp.isoformat(sep=" "),
                        "sample_index": index,
                        "reference_temp_c": float(reference[index]),
                        "noisy_temp_c": float(noisy[index]),
                        "moving_average_temp_c": float(ma[index]),
                        "butterworth_temp_c": float(butter[index]),
                    })
        per_sensor_rows.append(row)

    comparison_mote_id = int(config.get("preprocessing_comparison_mote_id", 2))
    comparison_stats: dict[str, Any] = {}
    reference_signal_plot_file = ""
    if comparison_mote_id in processed:
        comparison = processed[comparison_mote_id]
        comparison_stats = draw_preprocessing_comparison(
            output_dir / f"preprocessing_comparison_mote_{comparison_mote_id}.png",
            comparison_mote_id, comparison["timestamps"], comparison["reference"],
            raw_plot_rows, step, max_gap,
            float(config["temperature_min_c"]), float(config["temperature_max_c"]),
        )
        reference_signal_plot_file = write_reference_signal_plot(
            comparison["timestamps"], comparison["reference"],
            comparison_mote_id, step, output_dir,
        )
    noise_comparison_plot_file = write_noise_comparison_all_motes_plot(
        all_samples, sensor_ids, output_dir,
    )
    filter_plot_folders = write_filter_comparison_plots_by_mote(
        all_samples, sensor_ids, output_dir,
    )
    signal_change_plot_file = write_signal_change_plot(per_sensor_rows, output_dir)
    frequency_response_info = write_frequency_response_outputs(config, output_dir)
    error_info: dict[str, Any] = {}
    psd_info: dict[str, Any] = {}
    if 2 in processed:
        error_info = write_signal_error_outputs(processed[2], step, output_dir)
        psd_info = write_welch_psd_outputs(config, processed[2], output_dir)

    in_scope_rows = sum(row["raw_sensor_rows"] for row in per_sensor_rows)
    out_of_range_rows = sum(row["out_of_range_temperature_rows"] for row in per_sensor_rows)
    below_range_rows = sum(row["below_range_temperature_rows"] for row in per_sensor_rows)
    above_range_rows = sum(row["above_range_temperature_rows"] for row in per_sensor_rows)
    observed_mins = [float(row["min_observed_temperature_c"]) for row in per_sensor_rows if row["min_observed_temperature_c"] != ""]
    observed_maxes = [float(row["max_observed_temperature_c"]) for row in per_sensor_rows if row["max_observed_temperature_c"] != ""]
    most_common_out_of_range = out_of_range_value_counts.most_common(1)
    global_counts.update({
        "sensor_rows_in_scope": in_scope_rows,
        "out_of_range_temperature_rows": out_of_range_rows,
        "out_of_range_temperature_pct_of_sensor_rows": 100.0 * out_of_range_rows / in_scope_rows if in_scope_rows else 0.0,
        "below_range_temperature_rows": below_range_rows,
        "above_range_temperature_rows": above_range_rows,
        "min_observed_temperature_c": min(observed_mins) if observed_mins else "",
        "max_observed_temperature_c": max(observed_maxes) if observed_maxes else "",
        "out_of_range_temperature_rows_with_out_of_range_humidity": global_counts.get("out_of_range_temperature_with_out_of_range_humidity", 0),
        "distinct_out_of_range_temperature_values": len(out_of_range_value_counts),
        "most_common_out_of_range_temperature_c": most_common_out_of_range[0][0] if most_common_out_of_range else "",
        "most_common_out_of_range_temperature_rows": most_common_out_of_range[0][1] if most_common_out_of_range else 0,
        "most_common_out_of_range_temperature_pct": 100.0 * most_common_out_of_range[0][1] / out_of_range_rows if out_of_range_rows and most_common_out_of_range else 0.0,
        "most_common_out_of_range_temperature_with_out_of_range_humidity_rows": out_of_range_value_bad_humidity_counts[most_common_out_of_range[0][0]] if most_common_out_of_range else 0,
    })

    quality_fields = [
        "mote_id", "status", "raw_sensor_rows", "valid_temperature_rows", "missing_temperature_rows",
        "nonnumeric_temperature_rows", "nonfinite_temperature_rows", "below_range_temperature_rows",
        "above_range_temperature_rows", "out_of_range_temperature_rows", "out_of_range_pct_of_raw_rows",
        "valid_temperature_pct_of_raw_rows", "min_observed_temperature_c", "max_observed_temperature_c",
        "segment_samples", "valid_unique_raw_observations_in_segment", "interpolated_grid_points",
        "interpolated_pct_of_grid", "source_gap_median_seconds", "source_gap_max_seconds",
        "source_gaps_over_2_intervals",
    ]
    with (output_dir / "data_quality_by_sensor.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.DictWriter(destination, fieldnames=quality_fields)
        writer.writeheader()
        for row in per_sensor_rows:
            raw_count = int(row["raw_sensor_rows"])
            segment_count = int(row["segment_samples"])
            writer.writerow({
                **{key: row.get(key, "") for key in quality_fields if key not in {"out_of_range_pct_of_raw_rows", "valid_temperature_pct_of_raw_rows", "interpolated_grid_points", "interpolated_pct_of_grid"}},
                "out_of_range_pct_of_raw_rows": 100.0 * row["out_of_range_temperature_rows"] / raw_count if raw_count else 0.0,
                "valid_temperature_pct_of_raw_rows": 100.0 * row["valid_temperature_rows"] / raw_count if raw_count else 0.0,
                "interpolated_grid_points": row["interpolated_samples"],
                "interpolated_pct_of_grid": 100.0 * row["interpolated_samples"] / segment_count if segment_count else 0.0,
            })

    with (output_dir / "temperature_out_of_range_distribution.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.writer(destination)
        writer.writerow(["temperature_c", "rows", "rows_with_out_of_range_humidity", "percent_of_out_of_range_rows"])
        for temperature, count in out_of_range_value_counts.most_common():
            writer.writerow([
                f"{temperature:.12g}", count, out_of_range_value_bad_humidity_counts[temperature],
                f"{100.0 * count / out_of_range_rows:.8f}" if out_of_range_rows else "0",
            ])

    metric_fields = ["mote_id", "status", "raw_sensor_rows", "valid_temperature_rows", "missing_temperature_rows",
                     "nonnumeric_temperature_rows", "nonfinite_temperature_rows", "out_of_range_temperature_rows",
                     "below_range_temperature_rows", "above_range_temperature_rows", "min_observed_temperature_c", "max_observed_temperature_c",
                     "duplicate_rows_merged", "segment_start", "segment_end", "segment_samples", "interpolated_samples",
                     "valid_unique_raw_observations_in_segment", "source_gap_median_seconds", "source_gap_max_seconds",
                     "source_gaps_over_2_intervals", "grid_point_coverage_by_raw_unique_timestamps_pct", "noise_seed"]
    for condition in condition_names:
        metric_fields += [f"rmse_{condition}", f"snr_db_{condition}",
                          f"change_rmse_{condition}", f"change_retention_pct_{condition}"]
    with (output_dir / "per_sensor_metrics.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.DictWriter(destination, fieldnames=metric_fields)
        writer.writeheader()
        writer.writerows(per_sensor_rows)

    with (output_dir / "filtered_all_sensors.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        fields = ["mote_id", "timestamp", "sample_index", "reference_temp_c", "noisy_temp_c", "moving_average_temp_c", "butterworth_temp_c"]
        writer = csv.DictWriter(destination, fieldnames=fields)
        writer.writeheader()
        for row in all_samples:
            writer.writerow({key: (f"{value:.10f}" if isinstance(value, float) else value) for key, value in row.items()})

    summary_rows = []
    for condition in condition_names:
        valid = [row for row in per_sensor_rows if row["status"] == "processed"]
        rmse_values = np.asarray([float(row[f"rmse_{condition}"]) for row in valid])
        snr_values = np.asarray([float(row[f"snr_db_{condition}"]) for row in valid])
        summary_rows.append({
            "condition": condition,
            "sensors_processed": len(valid),
            "sensors_in_scope": len(sensor_ids),
            "mean_rmse_c": float(np.mean(rmse_values)) if len(rmse_values) else float("nan"),
            "median_rmse_c": float(np.median(rmse_values)) if len(rmse_values) else float("nan"),
            "std_rmse_c": float(np.std(rmse_values)) if len(rmse_values) else float("nan"),
            "mean_snr_db": float(np.mean(snr_values)) if len(snr_values) else float("nan"),
            "median_snr_db": float(np.median(snr_values)) if len(snr_values) else float("nan"),
            "std_snr_db": float(np.std(snr_values)) if len(snr_values) else float("nan"),
        })
    with (output_dir / "metrics.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        fields = list(summary_rows[0].keys())
        writer = csv.DictWriter(destination, fieldnames=fields)
        writer.writeheader()
        for row in summary_rows:
            writer.writerow({key: (f"{value:.10f}" if isinstance(value, float) else value) for key, value in row.items()})

    summary_log = {
        **global_counts,
        "sensor_ids": sensor_ids,
        "sensors_processed": sum(row["status"] == "processed" for row in per_sensor_rows),
        "sensors_without_valid_temperature": sum(row["status"] == "no_valid_temperature" for row in per_sensor_rows),
        "sensors_with_insufficient_samples": sum(row["status"] == "insufficient_samples_for_filtfilt" for row in per_sensor_rows),
        "total_valid_temperature_rows": sum(row["valid_temperature_rows"] for row in per_sensor_rows),
        "total_filtered_samples": len(all_samples),
        "per_sensor": per_sensor_rows,
    }
    summary_log["preprocessing_comparison"] = {
        "mote_id": comparison_mote_id,
        "plot_file": f"preprocessing_comparison_mote_{comparison_mote_id}.png" if comparison_stats else "",
        **comparison_stats,
    }
    summary_log["reference_signal_plot_file"] = reference_signal_plot_file
    summary_log["noise_comparison_plot_file"] = noise_comparison_plot_file
    summary_log["signal_change_plot_file"] = signal_change_plot_file
    summary_log["filter_comparison_plot_folders"] = filter_plot_folders
    summary_log["frequency_response"] = frequency_response_info
    summary_log["welch_psd_mote_2"] = psd_info
    summary_log["error_signal_mote_2"] = error_info
    (output_dir / "preprocessing_log.json").write_text(json.dumps(summary_log, indent=2, ensure_ascii=False), encoding="utf-8")

    resolved_config = dict(config)
    resolved_config["dataset_file"] = f"data/{dataset_path.name}" if dataset_path.parent.name == "data" else str(dataset_path)
    resolved_config["output_dir"] = str(output_dir.relative_to(PROJECT_ROOT)) if output_dir.is_relative_to(PROJECT_ROOT) else str(output_dir)
    resolved_config["sample_rate_hz"] = sample_rate
    resolved_config["seed_rule"] = "noise_seed = configured seed + mote_id; the same noise vector is used for all filters on that mote"
    (output_dir / "experiment_config.json").write_text(json.dumps(resolved_config, indent=2, ensure_ascii=False), encoding="utf-8")

    valid_rows = [row for row in per_sensor_rows if row["status"] == "processed"]
    plot_ids = np.asarray([row["mote_id"] for row in valid_rows], dtype=float)
    plot_series = []
    plot_colors = ["#e58b19", "#1769aa", "#8b4fa3"]
    for condition, color in zip(condition_names, plot_colors):
        plot_series.append((condition, np.asarray([float(row[f"rmse_{condition}"]) for row in valid_rows]), color))
    tick_ids = [int(value) for value in plot_ids if int(value) == 1 or int(value) % 5 == 0]
    if len(plot_ids) and int(plot_ids[-1]) not in tick_ids:
        tick_ids.append(int(plot_ids[-1]))
    draw_plot(
        output_dir / "all_sensor_rmse.png", "RMSE Filter pada Semua Sensor yang Diproses",
        "Mote ID", "RMSE (°C)", plot_ids, plot_series,
        [(float(value), str(value)) for value in tick_ids], lambda value: f"{value:.2f}",
    )
    snr_series = []
    for condition, color in zip(condition_names, plot_colors):
        snr_series.append((condition, np.asarray([float(row[f"snr_db_{condition}"]) for row in valid_rows]), color))
    draw_plot(
        output_dir / "all_sensor_snr.png", "SNR pada Semua Sensor yang Diproses",
        "Mote ID", "SNR (dB)", plot_ids, snr_series,
        [(float(value), str(value)) for value in tick_ids], lambda value: f"{value:.1f}",
    )

    if 2 in processed:
        sample = processed[2]
        ticks = []
        x_hours = np.arange(len(sample["timestamps"]), dtype=float) * step / 3600.0
        for position in np.linspace(0, len(x_hours) - 1, 7):
            index = int(round(float(position)))
            ticks.append((index * step / 3600.0, sample["timestamps"][index].strftime("%Y-%m-%d %H:%M")))
        draw_plot(
            output_dir / "time_domain_mote_2.png", "Contoh Domain Waktu — Mote 2",
            "Waktu (timestamp dataset)", "Suhu (°C)", x_hours,
            [("Referensi simulasi", sample["reference"], "#16803c"), ("Sinyal noisy", sample["noisy"], "#e58b19"),
             ("Moving Average", sample["ma"], "#1769aa"), ("Butterworth", sample["butter"], "#8b4fa3")],
            ticks, lambda value: f"{value:.2f}",
        )
        window = np.hanning(len(sample["reference"]))
        window_sum = float(np.sum(window))
        frequencies = np.fft.rfftfreq(len(sample["reference"]), d=1.0 / sample_rate)
        spectrum = []
        for name, values, color in [("Referensi", sample["reference"], "#16803c"), ("Noisy", sample["noisy"], "#e58b19"),
                                    ("Moving Average", sample["ma"], "#1769aa"), ("Butterworth", sample["butter"], "#8b4fa3")]:
            amp = np.abs(np.fft.rfft((values - np.mean(values)) * window)) / window_sum
            if len(amp) > 2:
                amp[1:-1] *= 2
            spectrum.append((name, 20 * np.log10(np.maximum(amp, 1e-6)), color))
        nyquist = sample_rate / 2
        draw_plot(
            output_dir / "frequency_domain_mote_2.png", "Spektrum Frekuensi — Mote 2",
            "Frekuensi (Hz)", "Amplitudo (dB re 1 °C)", frequencies, spectrum,
            [(nyquist * i / 6, f"{nyquist * i / 6:.3f}") for i in range(7)], lambda value: f"{value:.1f}",
            cutoff_hz=float(butter_config["cutoff_hz"]), x_max=nyquist,
        )

    sweep_summary, edge_summary = run_parameter_sweep(config, processed, output_dir)
    report = make_all_sensor_report(config, summary_log, summary_rows, per_sensor_rows, sweep_summary, edge_summary)
    (output_dir / "laporan_eksperimen.md").write_text(report, encoding="utf-8")
    return summary_log
