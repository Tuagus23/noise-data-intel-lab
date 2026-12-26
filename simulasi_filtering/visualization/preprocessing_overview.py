"""Visualisasi raw dan hasil preprocessing untuk semua node Intel Lab."""

from __future__ import annotations

import argparse
import csv
import json
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.ticker import MaxNLocator

from ..constants import PROJECT_ROOT
from ..data.dataset import IntelLabDataset


class AllMotePreprocessingOverview:
    """Membuat panel per mote untuk membandingkan raw valid dan grid hasil preprocessing."""

    def __init__(self, interval_seconds: int, temperature_min_c: float, temperature_max_c: float) -> None:
        self.interval_seconds = interval_seconds
        self.temperature_min_c = temperature_min_c
        self.temperature_max_c = temperature_max_c

    def render(
        self,
        raw_by_mote: dict[int, list[tuple[datetime, float]]],
        processed_by_mote: dict[int, list[tuple[datetime, float]]],
        metadata_by_mote: dict[int, dict[str, Any]],
        sensor_ids: list[int],
        output_path: Path,
    ) -> None:
        columns = 6
        rows = (len(sensor_ids) + columns - 1) // columns
        fig, axes = plt.subplots(rows, columns, figsize=(19, rows * 2.55), squeeze=False)
        raw_color, processed_color = "#437b9b", "#16803c"

        for sensor_index, mote_id in enumerate(sensor_ids):
            ax = axes.flat[sensor_index]
            metadata = metadata_by_mote.get(mote_id, {})
            processed = processed_by_mote.get(mote_id, [])

            if metadata.get("status") != "processed" or not processed:
                ax.set_title(f"Mote {mote_id:02d}", loc="left", fontsize=9, fontweight="bold", pad=5)
                ax.text(
                    0.5, 0.52, "Tidak ada suhu valid",
                    transform=ax.transAxes, ha="center", va="center", color="#7b8790", fontsize=8,
                )
                ax.set_xticks([])
                ax.set_yticks([])
                for spine in ax.spines.values():
                    spine.set_color("#d9e2e7")
                continue

            segment_start = datetime.fromisoformat(str(metadata["segment_start"]))
            segment_end = datetime.fromisoformat(str(metadata["segment_end"]))
            raw_segment = [
                (timestamp, value)
                for timestamp, value in raw_by_mote.get(mote_id, [])
                if segment_start <= timestamp <= segment_end
            ]
            raw_minutes = [(timestamp - segment_start).total_seconds() / 60 for timestamp, _ in raw_segment]
            raw_values = [value for _, value in raw_segment]
            grid_minutes = [(timestamp - segment_start).total_seconds() / 60 for timestamp, _ in processed]
            grid_values = [value for _, value in processed]

            ax.scatter(raw_minutes, raw_values, s=7, color=raw_color, alpha=0.55, linewidths=0, zorder=2)
            ax.plot(grid_minutes, grid_values, color=processed_color, linewidth=1.35, zorder=3)
            ax.set_xlim(0, max((segment_end - segment_start).total_seconds() / 60, 1))

            visible_values = raw_values + grid_values
            if visible_values:
                low, high = min(visible_values), max(visible_values)
                padding = max((high - low) * 0.16, 0.08)
                ax.set_ylim(low - padding, high + padding)

            raw_count = len(raw_segment)
            grid_count = len(processed)
            interpolated_count = int(metadata.get("interpolated_samples", 0))
            ax.set_title(
                f"Mote {mote_id:02d} · raw {raw_count} · grid {grid_count} · interpolasi {interpolated_count}",
                loc="left", fontsize=8, fontweight="bold", pad=5,
            )
            ax.xaxis.set_major_locator(MaxNLocator(nbins=3))
            ax.tick_params(axis="both", labelsize=7, colors="#52616b", length=2)
            ax.grid(axis="y", color="#e6ecef", linewidth=0.65)
            ax.set_ylabel("°C", fontsize=7, color="#52616b", labelpad=2)
            ax.set_xlabel("Menit dari awal segmen", fontsize=7, color="#52616b", labelpad=2)
            for spine in ax.spines.values():
                spine.set_color("#d9e2e7")

        for unused_index in range(len(sensor_ids), rows * columns):
            axes.flat[unused_index].set_visible(False)

        fig.suptitle(
            "Suhu raw dan hasil preprocessing — seluruh node Intel Lab",
            x=0.5, y=0.99, fontsize=17, fontweight="bold", color="#173b36",
        )
        fig.text(
            0.5, 0.968,
            f"Titik biru: pembacaan raw valid ({self.temperature_min_c:g}–{self.temperature_max_c:g} °C) · "
            f"garis hijau: hasil resampling/interpolasi pada grid {self.interval_seconds} detik",
            ha="center", fontsize=9, color="#4c6963",
        )
        legend = [
            Line2D([0], [0], marker="o", color="none", markerfacecolor=raw_color, markeredgewidth=0,
                   markersize=6, label="Pembacaan raw valid"),
            Line2D([0], [0], color=processed_color, linewidth=1.8, label="Setelah preprocessing"),
        ]
        fig.legend(handles=legend, loc="upper center", bbox_to_anchor=(0.5, 0.949), ncol=2, frameon=False, fontsize=9)
        fig.text(
            0.5, 0.012,
            "Tiap mote memakai segmen kontigu terpanjangnya sendiri; suhu di luar rentang valid tidak ditampilkan. "
            "Skala suhu disesuaikan per panel agar perubahan lokal terlihat. Mote 5 tidak memiliki suhu valid.",
            ha="center", fontsize=8, color="#52616b",
        )
        fig.subplots_adjust(left=0.045, right=0.995, top=0.92, bottom=0.045, hspace=0.62, wspace=0.28)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        fig.savefig(output_path, dpi=260, facecolor="white", bbox_inches="tight")
        plt.close(fig)


def _load_processed_grid(csv_path: Path) -> dict[int, list[tuple[datetime, float]]]:
    processed: dict[int, list[tuple[datetime, float]]] = defaultdict(list)
    with csv_path.open("r", encoding="utf-8-sig", newline="") as source:
        for row in csv.DictReader(source):
            processed[int(row["mote_id"])].append(
                (datetime.fromisoformat(row["timestamp"]), float(row["reference_temp_c"]))
            )
    return dict(processed)


def generate_preprocessing_overview(
    config_path: Path = PROJECT_ROOT / "config.json",
    dataset_path: Path | None = None,
    output_dir: Path | None = None,
) -> Path:
    """Memakai dataset dan hasil referensi preprocessing yang sudah tersimpan."""
    config = json.loads(config_path.read_text(encoding="utf-8"))
    selected_dataset = dataset_path or (PROJECT_ROOT / config["dataset_file"])
    selected_output = output_dir or (PROJECT_ROOT / config["output_dir"])
    log_path = selected_output / "preprocessing_log.json"
    processed_path = selected_output / "filtered_all_sensors.csv"
    log = json.loads(log_path.read_text(encoding="utf-8"))
    sensor_ids, raw_by_mote, *_ = IntelLabDataset(config, selected_dataset).load_all_sensor_temperatures()
    metadata = {int(row["mote_id"]): row for row in log["per_sensor"]}
    chart_path = selected_output / "preprocessing_comparison_all_motes.png"

    chart = AllMotePreprocessingOverview(
        interval_seconds=int(config["resample_interval_seconds"]),
        temperature_min_c=float(config["temperature_min_c"]),
        temperature_max_c=float(config["temperature_max_c"]),
    )
    chart.render(raw_by_mote, _load_processed_grid(processed_path), metadata, sensor_ids, chart_path)
    return chart_path


def main() -> None:
    parser = argparse.ArgumentParser(description="Buat gambar raw vs preprocessing untuk semua mote.")
    parser.add_argument("--config", type=Path, default=PROJECT_ROOT / "config.json")
    parser.add_argument("--dataset", type=Path)
    parser.add_argument("--output-dir", type=Path)
    args = parser.parse_args()

    chart_path = generate_preprocessing_overview(args.config, args.dataset, args.output_dir)
    print(f"Gambar tersimpan: {chart_path}")


if __name__ == "__main__":
    main()
