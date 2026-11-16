"""Grafik perbandingan metrik antar-sensor."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
import numpy as np


CONDITIONS = (
    ("Sinyal noisy", "#e58b19"),
    ("Moving Average", "#1769aa"),
    ("Butterworth Low-Pass", "#8b4fa3"),
)


def write_noise_comparison_all_motes_plot(
    samples: list[dict[str, Any]], sensor_ids: list[int], output_dir: Path,
) -> str:
    """Buat panel sebelum/sesudah noise untuk setiap ID mote yang dicakup."""
    samples_by_mote: dict[int, list[dict[str, Any]]] = {mote_id: [] for mote_id in sensor_ids}
    for sample in samples:
        samples_by_mote[sample["mote_id"]].append(sample)

    column_count = 6
    row_count = int(np.ceil(len(sensor_ids) / column_count))
    max_samples = max((len(rows) for rows in samples_by_mote.values()), default=1)
    figure, axes = plt.subplots(
        row_count, column_count, figsize=(20, 18), sharex=True, squeeze=False,
    )
    for axis, mote_id in zip(axes.flat, sensor_ids):
        rows = samples_by_mote[mote_id]
        axis.set_title(f"Mote {mote_id}", fontsize=9)
        if not rows:
            axis.text(0.5, 0.5, "Tidak ada\nsuhu valid", ha="center", va="center", transform=axis.transAxes)
            axis.set_xlim(0, max_samples - 1)
            axis.set_xticks([])
            axis.set_yticks([])
            axis.grid(True, alpha=0.2)
            continue

        rows.sort(key=lambda row: row["sample_index"])
        indices = np.asarray([row["sample_index"] for row in rows], dtype=int)
        reference = np.asarray([row["reference_temp_c"] for row in rows], dtype=float)
        noisy = np.asarray([row["noisy_temp_c"] for row in rows], dtype=float)
        axis.plot(indices, noisy, color="#e58b19", linewidth=0.8, alpha=0.7)
        axis.plot(indices, reference, color="#16803c", linewidth=1.1)
        axis.set_xlim(0, max_samples - 1)
        low = float(min(np.min(reference), np.min(noisy)))
        high = float(max(np.max(reference), np.max(noisy)))
        padding = max((high - low) * 0.12, 0.1)
        axis.set_ylim(low - padding, high + padding)
        axis.grid(True, alpha=0.2)
        axis.tick_params(labelsize=7)

    for axis in list(axes.flat)[len(sensor_ids):]:
        axis.set_visible(False)

    legend = [
        Line2D([0], [0], color="#16803c", lw=1.8, label="Referensi sebelum noise"),
        Line2D([0], [0], color="#e58b19", lw=1.8, label="Setelah noise ditambahkan"),
    ]
    figure.suptitle("Perbandingan suhu sebelum dan setelah noise — semua mote", fontsize=17)
    figure.legend(handles=legend, loc="upper center", ncol=2, bbox_to_anchor=(0.5, 0.965))
    figure.supxlabel("Indeks sampel", y=0.045)
    figure.supylabel("Suhu (°C)")
    figure.text(
        0.5, 0.01,
        "Setiap panel memakai skala suhu tersendiri agar perubahan tiap mote terlihat jelas. "
        "Mote tanpa suhu valid ditandai pada panelnya.",
        ha="center", fontsize=9,
    )
    figure.tight_layout(rect=(0.035, 0.075, 0.99, 0.93), h_pad=1.1, w_pad=0.7)
    filename = "reference_vs_noisy_all_motes.png"
    figure.savefig(output_dir / filename, dpi=160, bbox_inches="tight")
    plt.close(figure)
    return filename


def write_filter_comparison_plots_by_mote(
    samples: list[dict[str, Any]], sensor_ids: list[int], output_dir: Path,
) -> dict[str, str]:
    """Simpan satu grafik terpisah per mote untuk setiap metode filter."""
    samples_by_mote: dict[int, list[dict[str, Any]]] = {mote_id: [] for mote_id in sensor_ids}
    for sample in samples:
        samples_by_mote[sample["mote_id"]].append(sample)

    methods = (
        ("moving_average_temp_c", "Moving Average", "moving_average", "#1769aa"),
        ("butterworth_temp_c", "Butterworth", "butterworth", "#8b4fa3"),
    )
    output_folders: dict[str, str] = {}
    for estimate_key, filter_name, folder_name, filter_color in methods:
        folder = output_dir / "filter_comparisons" / folder_name
        folder.mkdir(parents=True, exist_ok=True)
        output_folders[filter_name] = str(folder.relative_to(output_dir))

        for mote_id in sensor_ids:
            rows = sorted(samples_by_mote[mote_id], key=lambda row: row["sample_index"])
            figure, axis = plt.subplots(figsize=(11, 5.5))
            if rows:
                indices = np.asarray([row["sample_index"] for row in rows], dtype=int)
                reference = np.asarray([row["reference_temp_c"] for row in rows], dtype=float)
                estimate = np.asarray([row[estimate_key] for row in rows], dtype=float)
                axis.plot(indices, estimate, color=filter_color, linewidth=1.2, alpha=0.85, label=filter_name)
                axis.plot(indices, reference, color="#16803c", linewidth=1.5, label="Referensi")
                low = float(min(np.min(reference), np.min(estimate)))
                high = float(max(np.max(reference), np.max(estimate)))
                padding = max((high - low) * 0.12, 0.1)
                axis.set_ylim(low - padding, high + padding)
                axis.legend()
            else:
                axis.text(0.5, 0.5, "Tidak ada suhu valid untuk mote ini", ha="center", va="center", transform=axis.transAxes)

            axis.set_title(f"Referensi dan {filter_name} — Mote {mote_id}")
            axis.set_xlabel("Indeks sampel")
            axis.set_ylabel("Suhu (°C)")
            axis.grid(True, alpha=0.25)
            figure.tight_layout()
            figure.savefig(folder / f"mote_{mote_id:02d}.png", dpi=150, bbox_inches="tight")
            plt.close(figure)

    return output_folders


def write_signal_change_plot(sensor_rows: list[dict[str, Any]], output_dir: Path) -> str:
    """Plot error perubahan suhu dan retensi perubahan untuk setiap sensor."""
    rows = [row for row in sensor_rows if row["status"] == "processed"]
    sensor_ids = np.asarray([int(row["mote_id"]) for row in rows])
    figure, (error_axis, retention_axis) = plt.subplots(
        2, 1, figsize=(14, 9), sharex=True,
    )

    for condition, color in CONDITIONS:
        change_rmse = np.asarray([
            float(row[f"change_rmse_{condition}"]) for row in rows
        ])
        retention = np.asarray([
            float(row[f"change_retention_pct_{condition}"]) for row in rows
        ])
        error_axis.plot(sensor_ids, change_rmse, marker="o", ms=3, lw=1.5, color=color, label=condition)
        retention_axis.plot(sensor_ids, retention, marker="o", ms=3, lw=1.5, color=color, label=condition)

    error_axis.set_title("Error perubahan suhu per sensor")
    error_axis.set_ylabel("RMSE perubahan (°C/sampel)")
    error_axis.grid(True, alpha=0.25)
    error_axis.legend(ncol=3, fontsize=9)

    retention_axis.axhline(100.0, color="#334155", linestyle="--", linewidth=1.5, label="Retensi 100%")
    retention_axis.set_title("Retensi perubahan suhu per sensor")
    retention_axis.set_xlabel("Mote ID")
    retention_axis.set_ylabel("Retensi perubahan (%)")
    retention_axis.grid(True, alpha=0.25)
    retention_axis.legend(ncol=4, fontsize=9)
    retention_axis.set_xticks(sensor_ids[::max(1, len(sensor_ids) // 12)])

    figure.suptitle("Analisis perubahan sinyal setelah filtering", fontsize=15)
    figure.text(
        0.5, 0.01,
        "RMSE perubahan lebih kecil berarti perubahan antar-sampel lebih dekat ke referensi. "
        "Retensi 100% berarti amplitudo perubahan sama secara rata-rata; pola juga perlu dilihat bersama metrik lain.",
        ha="center", fontsize=9,
    )
    figure.tight_layout(rect=(0.0, 0.045, 1.0, 0.95))
    filename = "all_sensor_signal_change.png"
    figure.savefig(output_dir / filename, dpi=160, bbox_inches="tight")
    plt.close(figure)
    return filename
