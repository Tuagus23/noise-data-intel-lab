"""Monte Carlo dan uji sensitivitas parameter filter."""

from __future__ import annotations

import csv
from collections import defaultdict
from pathlib import Path
from typing import Any

import numpy as np

from ..analysis.metrics import SignalMetrics
from ..filters import ButterworthLowPassFilter, MovingAverageFilter

# Uji pengaruh ujung sinyal: banyak sampel yang dihitung sebagai ujung di tiap sisi, dan
# panjang segmen minimum supaya bagian tengahnya masih cukup panjang untuk dibandingkan.
EDGE_SAMPLES = 60
EDGE_MIN_SEGMENT_SAMPLES = 300


def _rmse_by_region(reference: np.ndarray, estimate: np.ndarray) -> tuple[float, float, float]:
    """RMSE untuk seluruh sinyal, bagian tengah, dan kedua ujungnya."""
    regions = (slice(None), slice(EDGE_SAMPLES, -EDGE_SAMPLES), np.r_[:EDGE_SAMPLES, -EDGE_SAMPLES:0])
    whole, middle, ends = (SignalMetrics.calculate(reference[region], estimate[region])[0] for region in regions)
    return whole, middle, ends


def _write_edge_effect(
    parameter_sets: list[dict[str, Any]],
    measurements: dict[tuple[str, int], list[tuple[float, float, float]]],
    repetitions: int, output_dir: Path,
) -> list[dict[str, Any]]:
    """Ringkas RMSE per bagian sinyal; kosong bila tidak ada segmen yang cukup panjang."""
    rows: list[dict[str, Any]] = []
    for parameter_set in parameter_sets:
        trials = [measurements[(parameter_set["configuration"], trial)] for trial in range(1, repetitions + 1)]
        if not trials[0]:
            continue
        by_trial = [np.mean(sensors, axis=0).tolist() for sensors in trials]
        whole, middle, ends = np.mean(by_trial, axis=0).tolist()
        rows.append({
            **parameter_set, "repetitions": repetitions, "sensors_per_trial": len(trials[0]),
            "min_segment_samples": EDGE_MIN_SEGMENT_SAMPLES, "samples_per_end": EDGE_SAMPLES,
            "mean_rmse_whole_c": whole, "mean_rmse_middle_c": middle, "mean_rmse_ends_c": ends,
            "rmse_by_trial_c": by_trial,
        })
    fields = [
        "configuration", "method", "window_samples", "order", "cutoff_hz", "repetitions", "sensors_per_trial",
        "min_segment_samples", "samples_per_end", "mean_rmse_whole_c", "mean_rmse_middle_c", "mean_rmse_ends_c",
    ]
    with (output_dir / "parameter_sweep_edge_effect.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.DictWriter(destination, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    return rows


def run_parameter_sweep(
    config: dict[str, Any], processed: dict[int, dict[str, Any]], output_dir: Path,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Kembalikan ringkasan setiap konfigurasi dan RMSE-nya per bagian sinyal."""
    sweep = config.get("parameter_sweep", {})
    if not sweep.get("enabled", True):
        return [], []
    repetitions = int(sweep.get("monte_carlo_repetitions", 30))
    if repetitions < 2:
        raise ValueError("parameter_sweep.monte_carlo_repetitions harus minimal 2.")

    parameter_sets: list[dict[str, Any]] = []
    for window in sweep.get("moving_average_windows_samples", [3, 5, 7, 9]):
        window = int(window)
        if window <= 0:
            raise ValueError("Semua moving_average_windows_samples harus lebih besar dari 0.")
        parameter_sets.append({
            "configuration": f"MA_window_{window}", "method": "Moving Average",
            "window_samples": window, "order": "", "cutoff_hz": "",
        })
    for order in sweep.get("butterworth_orders", [2, 4]):
        for cutoff in sweep.get("butterworth_cutoffs_hz", [0.001, 0.002, 0.003, 0.005, 0.01]):
            order, cutoff = int(order), float(cutoff)
            parameter_sets.append({
                "configuration": f"Butterworth_order_{order}_cutoff_{cutoff:g}Hz",
                "method": "Butterworth", "window_samples": "", "order": order,
                "cutoff_hz": cutoff,
            })
    if not parameter_sets:
        raise ValueError("parameter_sweep harus berisi sedikitnya satu konfigurasi filter.")

    base_seed = int(config["noise"]["seed"])
    sigma = float(config["noise"]["std_dev_c"])
    sample_rate = 1.0 / int(config["resample_interval_seconds"])
    baseline_name = f"Noisy_baseline_sigma_{sigma:g}C"
    all_sets = [{
        "configuration": baseline_name, "method": "Noisy baseline",
        "window_samples": "", "order": "", "cutoff_hz": "",
    }, *parameter_sets]
    per_sensor_rows: list[dict[str, Any]] = []
    trial_measurements: dict[tuple[str, int], list[dict[str, float]]] = defaultdict(list)
    edge_measurements: dict[tuple[str, int], list[tuple[float, float, float]]] = defaultdict(list)
    metric_keys = ["rmse_c", "snr_db", "change_rmse_c_per_sample", "change_retention_pct", "change_correlation"]

    for trial in range(repetitions):
        for mote_id, sensor in processed.items():
            reference = sensor["reference"]
            rng = np.random.default_rng(np.random.SeedSequence([base_seed, int(mote_id), trial]))
            noisy = reference + rng.normal(0.0, sigma, size=len(reference))
            estimates: list[tuple[dict[str, Any], np.ndarray]] = [(all_sets[0], noisy)]
            for parameter_set in parameter_sets:
                if parameter_set["method"] == "Moving Average":
                    estimate = MovingAverageFilter(int(parameter_set["window_samples"])).apply(noisy)
                else:
                    estimate = ButterworthLowPassFilter(
                        int(parameter_set["order"]), float(parameter_set["cutoff_hz"]), sample_rate,
                    ).apply(noisy)
                estimates.append((parameter_set, estimate))

            for parameter_set, estimate in estimates:
                rmse, snr_db, _, _ = SignalMetrics.calculate(reference, estimate)
                metrics = {"rmse_c": rmse, "snr_db": snr_db}
                metrics.update(SignalMetrics.calculate_changes(reference, estimate))
                row = {
                    "trial": trial + 1,
                    "mote_id": mote_id,
                    "configuration": parameter_set["configuration"],
                    "method": parameter_set["method"],
                    "window_samples": parameter_set["window_samples"],
                    "order": parameter_set["order"],
                    "cutoff_hz": parameter_set["cutoff_hz"],
                    **metrics,
                }
                per_sensor_rows.append(row)
                trial_measurements[(parameter_set["configuration"], trial + 1)].append(metrics)
                if len(reference) >= EDGE_MIN_SEGMENT_SAMPLES:
                    edge_measurements[(parameter_set["configuration"], trial + 1)].append(_rmse_by_region(reference, estimate))
        if (trial + 1) % 5 == 0 or trial + 1 == repetitions:
            print(f"Monte Carlo: percobaan {trial + 1}/{repetitions} selesai.", flush=True)

    sensor_fields = ["trial", "mote_id", "configuration", "method", "window_samples", "order", "cutoff_hz", *metric_keys]
    with (output_dir / "parameter_sweep_per_sensor.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.DictWriter(destination, fieldnames=sensor_fields)
        writer.writeheader()
        writer.writerows(per_sensor_rows)

    trial_rows: list[dict[str, Any]] = []
    for parameter_set in all_sets:
        for trial in range(1, repetitions + 1):
            samples = trial_measurements[(parameter_set["configuration"], trial)]
            trial_row: dict[str, Any] = {
                "trial": trial, "configuration": parameter_set["configuration"],
                "method": parameter_set["method"], "sensors": len(samples),
            }
            for key in metric_keys:
                values = np.asarray([sample[key] for sample in samples], dtype=float)
                finite = values[np.isfinite(values)]
                trial_row[f"mean_{key}"] = float(np.mean(finite)) if len(finite) else float("nan")
            trial_rows.append(trial_row)
    trial_fields = ["trial", "configuration", "method", "sensors", *(f"mean_{key}" for key in metric_keys)]
    with (output_dir / "parameter_sweep_trials.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.DictWriter(destination, fieldnames=trial_fields)
        writer.writeheader()
        writer.writerows(trial_rows)

    summary_rows: list[dict[str, Any]] = []
    for parameter_set in all_sets:
        matching = [row for row in trial_rows if row["configuration"] == parameter_set["configuration"]]
        summary_row: dict[str, Any] = {
            **parameter_set, "repetitions": repetitions,
            "sensors_per_trial": min((row["sensors"] for row in matching), default=0),
        }
        for key in metric_keys:
            values = np.asarray([row[f"mean_{key}"] for row in matching], dtype=float)
            finite = values[np.isfinite(values)]
            summary_row[f"mean_{key}"] = float(np.mean(finite)) if len(finite) else float("nan")
            summary_row[f"std_between_trials_{key}"] = float(np.std(finite, ddof=1)) if len(finite) > 1 else float("nan")
        summary_rows.append(summary_row)

    summary_fields = ["configuration", "method", "window_samples", "order", "cutoff_hz", "repetitions", "sensors_per_trial"]
    for key in metric_keys:
        summary_fields.extend([f"mean_{key}", f"std_between_trials_{key}"])
    with (output_dir / "parameter_sweep_summary.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.DictWriter(destination, fieldnames=summary_fields)
        writer.writeheader()
        writer.writerows(summary_rows)
    return summary_rows, _write_edge_effect(parameter_sets, edge_measurements, repetitions, output_dir)
