"""Resampling, interpolasi terbatas, dan pemilihan segmen kontigu."""

from __future__ import annotations

import math
from datetime import datetime, timedelta

import numpy as np


def _resample_with_limited_interpolation(
    observations: list[tuple[datetime, float]],
    period_start: datetime,
    period_end: datetime,
    interval_seconds: int,
    max_gap_seconds: float,
) -> tuple[list[datetime], np.ndarray, int, int]:
    if interval_seconds <= 0:
        raise ValueError("resample_interval_seconds harus lebih besar dari 0.")
    if not math.isfinite(max_gap_seconds) or max_gap_seconds <= 0:
        raise ValueError("max_interpolation_gap_seconds harus lebih besar dari 0.")

    total_seconds = (period_end - period_start).total_seconds()
    grid_count = int(math.ceil(total_seconds / interval_seconds))
    grid_times = [period_start + timedelta(seconds=interval_seconds * i) for i in range(grid_count)]
    timestamps = [row[0] for row in observations]
    values = [row[1] for row in observations]
    result = np.full(grid_count, np.nan, dtype=float)
    interpolated = 0
    cursor = 0

    for index, grid_time in enumerate(grid_times):
        while cursor < len(timestamps) and timestamps[cursor] < grid_time:
            cursor += 1
        if cursor < len(timestamps) and timestamps[cursor] == grid_time:
            result[index] = values[cursor]
            continue
        if cursor == 0 or cursor >= len(timestamps):
            continue
        left_time, right_time = timestamps[cursor - 1], timestamps[cursor]
        gap = (right_time - left_time).total_seconds()
        if gap <= max_gap_seconds:
            fraction = (grid_time - left_time).total_seconds() / gap
            result[index] = values[cursor - 1] + fraction * (values[cursor] - values[cursor - 1])
            interpolated += 1

    unfilled = int(np.count_nonzero(~np.isfinite(result)))
    return grid_times, result, interpolated, unfilled


def _first_complete_segment(values: np.ndarray, required_samples: int) -> tuple[int, int, int]:
    if required_samples <= 0:
        raise ValueError("segment_samples harus lebih besar dari 0.")
    best_run = 0
    run_start: int | None = None
    first_qualifying_start: int | None = None
    for index, value in enumerate(values):
        if math.isfinite(float(value)):
            if run_start is None:
                run_start = index
        elif run_start is not None:
            run_length = index - run_start
            best_run = max(best_run, run_length)
            if run_length >= required_samples and first_qualifying_start is None:
                first_qualifying_start = run_start
            run_start = None
    if run_start is not None:
        run_length = len(values) - run_start
        best_run = max(best_run, run_length)
        if run_length >= required_samples and first_qualifying_start is None:
            first_qualifying_start = run_start
    if first_qualifying_start is not None:
        return first_qualifying_start, first_qualifying_start + required_samples, best_run
    raise ValueError(
        f"Tidak ditemukan segmen kontigu {required_samples} sampel. "
        f"Segmen kontigu terpanjang hanya {best_run} sampel; ubah periode atau batas gap interpolasi."
    )


def _split_contiguous_observations(observations: list[tuple[datetime, float]], max_gap_seconds: float):
    if not observations:
        return []
    runs = []
    run_start = 0
    for index in range(1, len(observations)):
        gap = (observations[index][0] - observations[index - 1][0]).total_seconds()
        if gap > max_gap_seconds:
            runs.append(observations[run_start:index])
            run_start = index
    runs.append(observations[run_start:])
    return runs


class SensorDataProcessor:
    """Menyiapkan grid waktu dan segmen kontigu sebelum filtering."""

    @staticmethod
    def resample_with_limited_interpolation(
        observations: list[tuple[datetime, float]], period_start: datetime,
        period_end: datetime, interval_seconds: int, max_gap_seconds: float,
    ) -> tuple[list[datetime], np.ndarray, int, int]:
        return _resample_with_limited_interpolation(
            observations, period_start, period_end, interval_seconds, max_gap_seconds,
        )

    @staticmethod
    def first_complete_segment(values: np.ndarray, required_samples: int) -> tuple[int, int, int]:
        return _first_complete_segment(values, required_samples)

    @staticmethod
    def split_contiguous_observations(
        observations: list[tuple[datetime, float]], max_gap_seconds: float,
    ) -> list[list[tuple[datetime, float]]]:
        return _split_contiguous_observations(observations, max_gap_seconds)
