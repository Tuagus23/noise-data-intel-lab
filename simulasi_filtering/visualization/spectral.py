"""Ekspor respons frekuensi, error filter, dan PSD Welch."""

from __future__ import annotations

import csv
import math
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
import numpy as np

from ..analysis.metrics import SignalMetrics
from ..filters import ButterworthLowPassFilter, MovingAverageFilter
from .plotting import draw_plot


def write_frequency_response_outputs(config: dict[str, Any], output_dir: Path) -> dict[str, Any]:
    sample_rate = 1.0 / int(config["resample_interval_seconds"])
    nyquist = sample_rate / 2.0
    spectral = config.get("spectral_analysis", {})
    points = int(spectral.get("frequency_response_points", 2049))
    if points < 256:
        raise ValueError("spectral_analysis.frequency_response_points harus minimal 256.")
    frequencies = np.linspace(0.0, nyquist, points)
    sweep = config.get("parameter_sweep", {})
    windows = sorted({int(value) for value in sweep.get("moving_average_windows_samples", [3, 5, 7, 9])})
    windows = sorted(set(windows + [int(config["moving_average"]["window_samples"])]))
    cutoffs = sorted({float(value) for value in sweep.get("butterworth_cutoffs_hz", [0.001, 0.002, 0.003, 0.005, 0.01])})
    cutoffs = sorted(set(cutoffs + [float(config["butterworth"]["cutoff_hz"])]))
    orders = sorted({int(value) for value in sweep.get("butterworth_orders", [2, 4])})
    orders = sorted(set(orders + [int(config["butterworth"]["order"])]))

    responses: dict[str, np.ndarray] = {}
    ma_columns: list[tuple[int, str]] = []
    butter_columns: list[tuple[int, float, str]] = []
    for window in windows:
        name = f"MA_window_{window}"
        responses[name] = MovingAverageFilter(window).frequency_response(frequencies, sample_rate)
        ma_columns.append((window, name))
    for order in orders:
        for cutoff in cutoffs:
            name = f"BW_order_{order}_cutoff_{cutoff:g}Hz"
            responses[name] = ButterworthLowPassFilter(order, cutoff, sample_rate).frequency_response(frequencies)
            butter_columns.append((order, cutoff, name))

    with (output_dir / "filter_frequency_response.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.writer(destination)
        writer.writerow(["frequency_hz", *(f"{name}_magnitude_db" for name in responses)])
        for index, frequency in enumerate(frequencies):
            values = [20.0 * math.log10(max(float(response[index]), 1e-12)) for response in responses.values()]
            writer.writerow([f"{float(frequency):.10f}", *(f"{value:.8f}" for value in values)])

    figure, (ma_axis, butter_axis) = plt.subplots(1, 2, figsize=(15, 6), sharey=True)
    ma_colors: list[Any] = ["#0072B2", "#D55E00", "#009E73", "#CC79A7", "#E69F00", "#56B4E9"]
    if len(ma_columns) > len(ma_colors):
        ma_colors = [plt.get_cmap("viridis")(i / (len(ma_columns) - 1)) for i in range(len(ma_columns))]
    default_window = int(config["moving_average"]["window_samples"])
    for index, (window, name) in enumerate(ma_columns):
        magnitude_db = 20.0 * np.log10(np.maximum(responses[name], 1e-12))
        ma_axis.plot(
            frequencies, np.maximum(magnitude_db, -60.0), color=ma_colors[index % len(ma_colors)],
            linewidth=3.0 if window == default_window else 1.8,
            label=f"Jendela {window}" + (" (default)" if window == default_window else ""),
        )
    ma_axis.set_title("Moving Average")
    ma_axis.set_xlabel("Frekuensi (Hz)")
    ma_axis.set_ylabel("Magnitudo efektif (dB)")
    ma_axis.set_xlim(0.0, nyquist)
    ma_axis.set_ylim(-60.0, 1.0)
    ma_axis.set_xticks(np.linspace(0.0, nyquist, 7))
    ma_axis.grid(True, alpha=0.25)
    ma_axis.legend(loc="lower left", fontsize=9)

    color_map = plt.get_cmap("viridis")
    cutoff_colors = {cutoff: color_map(i / max(len(cutoffs) - 1, 1)) for i, cutoff in enumerate(cutoffs)}
    default_order = int(config["butterworth"]["order"])
    default_cutoff = float(config["butterworth"]["cutoff_hz"])
    for order, cutoff, name in butter_columns:
        magnitude_db = 40.0 * np.log10(np.maximum(np.sqrt(responses[name]), 1e-12))
        is_default = order == default_order and math.isclose(cutoff, default_cutoff, rel_tol=1e-12)
        butter_axis.plot(
            frequencies, np.maximum(magnitude_db, -60.0), color=cutoff_colors[cutoff],
            linestyle="-" if order == 2 else "--", linewidth=3.0 if is_default else 1.6,
            alpha=1.0 if is_default else 0.82,
        )
    butter_axis.set_title("Butterworth Low-Pass")
    butter_axis.set_xlabel("Frekuensi (Hz)")
    butter_axis.set_xlim(0.0, nyquist)
    butter_axis.set_ylim(-60.0, 1.0)
    butter_axis.set_xticks(np.linspace(0.0, nyquist, 7))
    butter_axis.grid(True, alpha=0.25)
    cutoff_handles = [
        Line2D([0], [0], color=cutoff_colors[cutoff], lw=2, label=f"fc={cutoff:g} Hz")
        for cutoff in cutoffs
    ]
    order_handles = [
        Line2D([0], [0], color="#333333", lw=2, linestyle="-", label="Orde 2"),
        Line2D([0], [0], color="#333333", lw=2, linestyle="--", label="Orde 4"),
    ]
    butter_axis.legend(handles=cutoff_handles + order_handles, loc="lower left", ncol=2, fontsize=8)
    figure.suptitle(
        "Respons frekuensi teoretis — semua parameter filter yang diuji",
        fontsize=15,
    )
    figure.text(
        0.5, 0.015,
        "MA: magnitudo FIR simetris. Butterworth: magnitudo efektif maju-mundur |H(f)|²; "
        "kurva default ditebalkan. Frekuensi sampling " + f"{sample_rate:.5f} Hz.",
        ha="center", fontsize=9,
    )
    figure.tight_layout(rect=(0.0, 0.06, 1.0, 0.94))
    figure.savefig(output_dir / "filter_frequency_response.png", dpi=160, bbox_inches="tight")
    plt.close(figure)
    return {
        "plot_file": "filter_frequency_response.png",
        "csv_file": "filter_frequency_response.csv",
        "sample_rate_hz": sample_rate,
        "nyquist_hz": nyquist,
        "frequency_points": points,
        "moving_average_windows": windows,
        "butterworth_orders": orders,
        "butterworth_cutoffs_hz": cutoffs,
        "butterworth_two_pass_response": True,
    }


def write_signal_error_outputs(sample: dict[str, Any], step_seconds: int, output_dir: Path) -> dict[str, Any]:
    timestamps = sample["timestamps"]
    reference = np.asarray(sample["reference"], dtype=float)
    errors = {
        "Sinyal noisy": np.asarray(sample["noisy"], dtype=float) - reference,
        "Moving Average": np.asarray(sample["ma"], dtype=float) - reference,
        "Butterworth Low-Pass": np.asarray(sample["butter"], dtype=float) - reference,
    }
    with (output_dir / "filter_error_mote_2.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.writer(destination)
        writer.writerow(["timestamp", "sample_index", "noisy_error_c", "moving_average_error_c", "butterworth_error_c"])
        for index, timestamp in enumerate(timestamps):
            writer.writerow([
                timestamp.isoformat(sep=" "), index,
                f"{errors['Sinyal noisy'][index]:.10f}",
                f"{errors['Moving Average'][index]:.10f}",
                f"{errors['Butterworth Low-Pass'][index]:.10f}",
            ])
    x_hours = np.arange(len(timestamps), dtype=float) * step_seconds / 3600.0
    ticks = [
        (float(index) * step_seconds / 3600.0, timestamps[index].strftime("%H:%M"))
        for index in sorted({int(round(float(value))) for value in np.linspace(0, len(timestamps) - 1, 7)})
    ]
    draw_plot(
        output_dir / "filter_error_mote_2.png", "Error keluaran filter terhadap referensi — Mote 2",
        "Waktu pada segmen (jam)", "Error suhu (°C)", x_hours,
        [("Noisy − referensi", errors["Sinyal noisy"], "#e58b19"),
         ("Moving Average − referensi", errors["Moving Average"], "#1769aa"),
         ("Butterworth − referensi", errors["Butterworth Low-Pass"], "#8b4fa3")],
        ticks, lambda value: f"{value:.2f}", horizontal_reference=0.0,
    )
    return {"plot_file": "filter_error_mote_2.png", "csv_file": "filter_error_mote_2.csv", "reference": "filtered_output - reference"}


def write_welch_psd_outputs(config: dict[str, Any], sample: dict[str, Any], output_dir: Path) -> dict[str, Any]:
    spectral = config.get("spectral_analysis", {})
    requested_nperseg = int(spectral.get("welch_segment_samples", 128))
    requested_overlap = int(spectral.get("welch_overlap_samples", 64))
    sample_rate = float(sample["sample_rate"])
    conditions = [
        ("Referensi", np.asarray(sample["reference"], dtype=float), "#16803c"),
        ("Sinyal noisy", np.asarray(sample["noisy"], dtype=float), "#e58b19"),
        ("Moving Average", np.asarray(sample["ma"], dtype=float), "#1769aa"),
        ("Butterworth", np.asarray(sample["butter"], dtype=float), "#8b4fa3"),
    ]
    outputs = []
    frequency_axis = None
    segment_count = 0
    nperseg = min(requested_nperseg, len(sample["reference"]))
    noverlap = min(requested_overlap, nperseg - 1)
    for name, values, color in conditions:
        frequencies, density, segments = SignalMetrics.welch_psd(values, sample_rate, nperseg, noverlap)
        if frequency_axis is None:
            frequency_axis, segment_count = frequencies, segments
        outputs.append((name, density, color))

    with (output_dir / "welch_psd_mote_2.csv").open("w", newline="", encoding="utf-8-sig") as destination:
        writer = csv.writer(destination)
        writer.writerow([
            "frequency_hz", "reference_psd_c2_per_hz", "noisy_psd_c2_per_hz",
            "moving_average_psd_c2_per_hz", "butterworth_psd_c2_per_hz",
        ])
        for index, frequency in enumerate(frequency_axis):
            writer.writerow([f"{float(frequency):.10f}"] + [f"{float(series[1][index]):.12g}" for series in outputs])

    figure, axis = plt.subplots(figsize=(10, 6))
    for name, density, color in outputs:
        axis.plot(
            frequency_axis[1:], 10.0 * np.log10(np.maximum(density[1:], 1e-20)),
            color=color, linewidth=2.0, label=name,
        )
    axis.set_xscale("log")
    axis.set_xlim(float(frequency_axis[1]), sample_rate / 2.0)
    axis.set_xlabel("Frekuensi (Hz, skala log)")
    axis.set_ylabel("PSD (dB re 1 °C²/Hz)")
    axis.set_title("Power Spectral Density (Welch) — Mote 2")
    axis.grid(True, which="both", alpha=0.25)
    axis.legend()
    tick_candidates = [0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.016]
    ticks = [value for value in tick_candidates if float(frequency_axis[1]) <= value <= sample_rate / 2.0]
    axis.set_xticks(ticks, [f"{value:g}" for value in ticks])
    figure.text(
        0.5, 0.01,
        f"Hann periodik; nperseg={nperseg}; overlap={noverlap}; "
        f"{segment_count} segmen; Δf={sample_rate / nperseg:.6f} Hz; detrend mean per segmen.",
        ha="center", fontsize=9,
    )
    figure.tight_layout(rect=(0.0, 0.05, 1.0, 1.0))
    figure.savefig(output_dir / "welch_psd_mote_2.png", dpi=160, bbox_inches="tight")
    plt.close(figure)
    return {
        "plot_file": "welch_psd_mote_2.png",
        "csv_file": "welch_psd_mote_2.csv",
        "method": "Welch mean of one-sided modified periodograms",
        "window": "periodic Hann",
        "segment_samples": nperseg,
        "overlap_samples": noverlap,
        "segments_averaged": segment_count,
        "frequency_resolution_hz": sample_rate / nperseg,
        "units": "C^2/Hz",
    }
