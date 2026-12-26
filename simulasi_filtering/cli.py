"""Antarmuka command line untuk simulasi filtering suhu."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from .constants import PROJECT_ROOT
from .simulation.runner import SimulationRunner


def default_output_dir(config: dict[str, Any]) -> Path:
    """Pisahkan hasil satu mote agar tidak menimpa hasil lengkap semua sensor."""
    output_dir = Path(config["output_dir"])
    mote_id = config.get("selected_mote_id")
    if config.get("sensor_scope") == "all" and mote_id is not None:
        return output_dir.with_name(f"{output_dir.name}_mote_{int(mote_id)}")
    return output_dir


def main() -> int:
    parser = argparse.ArgumentParser(description="Simulasi offline Moving Average dan Butterworth untuk data suhu Intel Lab.")
    parser.add_argument("--config", type=Path, default=PROJECT_ROOT / "config.json", help="File konfigurasi JSON.")
    parser.add_argument("--input", type=Path, help="Lokasi data.txt.gz; menimpa dataset_file pada config.")
    parser.add_argument("--output-dir", type=Path, help="Folder hasil; menimpa output_dir pada config. Tanpa opsi ini, proses satu mote memakai folder <output_dir>_mote_<ID>.")
    parser.add_argument("--mote-id", type=int, help="Batasi proses ke satu mote (default config menganalisis semua mote).")
    parser.add_argument("--start", help="Awal periode inklusif, ISO datetime.")
    parser.add_argument("--end", help="Akhir periode eksklusif, ISO datetime.")
    parser.add_argument("--noise-sigma", type=float, help="Simpangan baku noise Gaussian dalam °C.")
    parser.add_argument("--seed", type=int, help="Seed generator noise.")
    args = parser.parse_args()

    try:
        config_path = args.config if args.config.is_absolute() else PROJECT_ROOT / args.config
        if not config_path.is_file():
            raise FileNotFoundError(f"File konfigurasi tidak ditemukan: {config_path}")
        config = json.loads(config_path.read_text(encoding="utf-8-sig"))
        if args.mote_id is not None:
            config["selected_mote_id"] = args.mote_id
        if args.start is not None:
            config["period_start"] = args.start
        if args.end is not None:
            config["period_end"] = args.end
        if args.noise_sigma is not None:
            config["noise"]["std_dev_c"] = args.noise_sigma
        if args.seed is not None:
            config["noise"]["seed"] = args.seed

        dataset_path = args.input if args.input is not None else Path(config["dataset_file"])
        if not dataset_path.is_absolute():
            dataset_path = PROJECT_ROOT / dataset_path
        output_dir = args.output_dir if args.output_dir is not None else default_output_dir(config)
        if not output_dir.is_absolute():
            output_dir = PROJECT_ROOT / output_dir

        return SimulationRunner(config, dataset_path, output_dir).run()
    except (FileNotFoundError, ValueError, OSError, KeyError, json.JSONDecodeError) as exc:
        print(f"Kesalahan: {exc}", file=sys.stderr)
        return 2
