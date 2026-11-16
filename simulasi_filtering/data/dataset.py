"""Pembacaan, validasi, dan pengelompokan pengukuran Intel Lab."""

from __future__ import annotations

from collections import Counter, defaultdict
import gzip
import math
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np

from ..constants import TIMESTAMP_RE


def parse_datetime(value: str, name: str) -> datetime:
    try:
        return datetime.fromisoformat(value)
    except ValueError as exc:
        raise ValueError(f"'{name}' harus memakai format ISO, misalnya 2004-03-14T00:00:00") from exc


def _load_selected_temperatures(config: dict[str, Any], dataset_path: Path) -> tuple[list[tuple[datetime, float]], dict[str, int]]:
    period_start = parse_datetime(config["period_start"], "period_start")
    period_end = parse_datetime(config["period_end"], "period_end")
    if period_end <= period_start:
        raise ValueError("period_end harus lebih akhir daripada period_start (batas akhir tidak termasuk).")

    duplicate_method = config.get("duplicate_timestamp_method", "mean")
    if duplicate_method not in {"mean", "median"}:
        raise ValueError("duplicate_timestamp_method harus 'mean' atau 'median'.")
    counters = defaultdict(int)
    by_timestamp: dict[datetime, list[float]] = defaultdict(list)
    start_day = period_start.date().isoformat()
    end_day = period_end.date().isoformat()
    mote_id = int(config["mote_id"])

    if not dataset_path.is_file():
        raise FileNotFoundError(f"Dataset tidak ditemukan: {dataset_path}\nSalin data ke lokasi tersebut atau jalankan dengan --input <file>.")

    try:
        with gzip.open(dataset_path, "rt", encoding="utf-8", errors="replace") as source:
            for line in source:
                counters["raw_lines"] += 1
                match = TIMESTAMP_RE.match(line)
                if not match:
                    counters["malformed_timestamp_rows"] += 1
                    continue

                date_text, time_text, tail = match.groups()
                # Splitting on one literal space preserves empty sensor columns.
                columns = tail.rstrip().split(" ")
                if len(columns) < 2:
                    counters["rows_missing_mote_or_sensor_fields"] += 1
                    continue
                if len(columns) > 6:
                    counters["rows_with_extra_columns"] += 1
                    continue
                columns += [""] * (6 - len(columns))
                try:
                    row_mote = int(columns[1])
                except (TypeError, ValueError):
                    counters["rows_with_invalid_mote_id"] += 1
                    continue

                if row_mote != mote_id or not (start_day <= date_text <= end_day):
                    continue
                try:
                    timestamp = datetime.fromisoformat(f"{date_text}T{time_text}")
                except ValueError:
                    counters["selected_rows_with_invalid_timestamp"] += 1
                    continue
                if not (period_start <= timestamp < period_end):
                    continue

                counters["selected_sensor_period_rows"] += 1
                raw_temperature = columns[2].strip()
                if not raw_temperature:
                    counters["selected_rows_missing_temperature"] += 1
                    continue
                try:
                    temperature = float(raw_temperature)
                except ValueError:
                    counters["selected_rows_nonnumeric_temperature"] += 1
                    continue
                if not math.isfinite(temperature):
                    counters["selected_rows_nonfinite_temperature"] += 1
                    continue
                if not (float(config["temperature_min_c"]) <= temperature <= float(config["temperature_max_c"])):
                    counters["selected_rows_out_of_range_temperature"] += 1
                    continue
                by_timestamp[timestamp].append(temperature)
    except OSError as exc:
        raise OSError(f"Gagal membaca dataset gzip '{dataset_path}': {exc}") from exc

    counters["duplicate_rows_merged"] = sum(len(values) - 1 for values in by_timestamp.values())
    reducer = np.mean if duplicate_method == "mean" else np.median
    observations = [(ts, float(reducer(values))) for ts, values in sorted(by_timestamp.items())]
    counters["valid_temperature_rows_after_cleaning"] = sum(len(values) for values in by_timestamp.values())
    counters["unique_valid_timestamps"] = len(observations)
    if not observations:
        raise ValueError("Tidak ada pembacaan suhu valid untuk mote dan periode yang dipilih.")
    return observations, dict(counters)


def _load_all_sensor_temperatures(config: dict[str, Any], dataset_path: Path):
    minimum_id, maximum_id = int(config.get("mote_id_min", 1)), int(config.get("mote_id_max", 54))
    sensor_ids = list(range(minimum_id, maximum_id + 1))
    period_start = parse_datetime(config["period_start"], "period_start") if config.get("period_start") else None
    period_end = parse_datetime(config["period_end"], "period_end") if config.get("period_end") else None
    if (period_start is None) != (period_end is None):
        raise ValueError("period_start dan period_end harus sama-sama diisi atau sama-sama null untuk semua data.")
    if period_start is not None and period_end <= period_start:
        raise ValueError("period_end harus lebih akhir daripada period_start.")
    selected_mote = config.get("selected_mote_id")
    if selected_mote is not None:
        selected_mote = int(selected_mote)
        if selected_mote not in sensor_ids:
            raise ValueError(f"Mote ID {selected_mote} berada di luar rentang sensor {minimum_id}–{maximum_id}.")
        sensor_ids = [selected_mote]
    sensor_rows = {mote: defaultdict(list) for mote in sensor_ids}
    sensor_counts = {mote: defaultdict(int) for mote in sensor_ids}
    counters = defaultdict(int)
    plot_mote_id = int(config.get("preprocessing_comparison_mote_id", 2))
    raw_plot_rows: list[tuple[datetime, float]] = []
    out_of_range_value_counts: Counter[float] = Counter()
    out_of_range_value_bad_humidity_counts: Counter[float] = Counter()
    duplicate_method = config.get("duplicate_timestamp_method", "mean")
    if duplicate_method not in {"mean", "median"}:
        raise ValueError("duplicate_timestamp_method harus 'mean' atau 'median'.")
    if not dataset_path.is_file():
        raise FileNotFoundError(f"Dataset tidak ditemukan: {dataset_path}")

    with gzip.open(dataset_path, "rt", encoding="utf-8", errors="replace") as source:
        for line in source:
            counters["raw_lines"] += 1
            match = TIMESTAMP_RE.match(line)
            if not match:
                counters["malformed_timestamp_rows"] += 1
                continue
            date_text, time_text, tail = match.groups()
            columns = tail.rstrip().split(" ")
            if len(columns) < 2:
                counters["rows_missing_mote_or_sensor_fields"] += 1
                continue
            if len(columns) > 6:
                counters["rows_with_extra_columns"] += 1
                continue
            columns += [""] * (6 - len(columns))
            try:
                mote_id = int(columns[1])
            except ValueError:
                counters["rows_with_invalid_mote_id"] += 1
                continue
            if mote_id not in sensor_rows:
                counters["rows_outside_sensor_id_range"] += 1
                continue
            if selected_mote is not None and mote_id != int(selected_mote):
                continue
            if period_start and not (period_start.date().isoformat() <= date_text <= period_end.date().isoformat()):
                continue
            try:
                timestamp = datetime.fromisoformat(f"{date_text}T{time_text}")
            except ValueError:
                counters["rows_with_invalid_timestamp"] += 1
                continue
            if period_start and not (period_start <= timestamp < period_end):
                continue

            sensor_counts[mote_id]["raw_sensor_rows"] += 1
            raw_temperature = columns[2].strip()
            if not raw_temperature:
                sensor_counts[mote_id]["missing_temperature_rows"] += 1
                continue
            try:
                temperature = float(raw_temperature)
            except ValueError:
                sensor_counts[mote_id]["nonnumeric_temperature_rows"] += 1
                continue
            if not math.isfinite(temperature):
                sensor_counts[mote_id]["nonfinite_temperature_rows"] += 1
                continue
            sensor_count = sensor_counts[mote_id]
            if "min_observed_temperature_c" not in sensor_count or temperature < sensor_count["min_observed_temperature_c"]:
                sensor_count["min_observed_temperature_c"] = temperature
            if "max_observed_temperature_c" not in sensor_count or temperature > sensor_count["max_observed_temperature_c"]:
                sensor_count["max_observed_temperature_c"] = temperature
            if mote_id == plot_mote_id:
                raw_plot_rows.append((timestamp, temperature))

            temperature_min = float(config["temperature_min_c"])
            temperature_max = float(config["temperature_max_c"])
            if temperature < temperature_min or temperature > temperature_max:
                sensor_counts[mote_id]["out_of_range_temperature_rows"] += 1
                if temperature < temperature_min:
                    sensor_counts[mote_id]["below_range_temperature_rows"] += 1
                else:
                    sensor_counts[mote_id]["above_range_temperature_rows"] += 1
                out_of_range_value_counts[temperature] += 1
                if len(columns) > 3:
                    try:
                        humidity = float(columns[3].strip())
                    except ValueError:
                        humidity = float("nan")
                    if math.isfinite(humidity) and not (0 <= humidity <= 100):
                        counters["out_of_range_temperature_with_out_of_range_humidity"] += 1
                        out_of_range_value_bad_humidity_counts[temperature] += 1
                continue
            sensor_rows[mote_id][timestamp].append(temperature)

    reducer = np.mean if duplicate_method == "mean" else np.median
    observations_by_mote = {}
    for mote_id in sensor_ids:
        rows = sensor_rows[mote_id]
        sensor_counts[mote_id]["duplicate_rows_merged"] = sum(len(values) - 1 for values in rows.values())
        sensor_counts[mote_id]["valid_temperature_rows"] = sum(len(values) for values in rows.values())
        observations_by_mote[mote_id] = [(ts, float(reducer(values))) for ts, values in sorted(rows.items())]
    counters["sensor_ids_in_scope"] = len(sensor_ids) if selected_mote is None else 1
    return (
        sensor_ids, observations_by_mote,
        {key: dict(value) for key, value in sensor_counts.items()},
        dict(counters), raw_plot_rows, out_of_range_value_counts, out_of_range_value_bad_humidity_counts,
    )


class IntelLabDataset:
    """Membaca dan membersihkan pengukuran dari dataset Intel Lab."""

    def __init__(self, config: dict[str, Any], dataset_path: Path) -> None:
        self.config = config
        self.dataset_path = dataset_path

    def load_selected_temperatures(self) -> tuple[list[tuple[datetime, float]], dict[str, int]]:
        return _load_selected_temperatures(self.config, self.dataset_path)

    def load_all_sensor_temperatures(self):
        return _load_all_sensor_temperatures(self.config, self.dataset_path)
