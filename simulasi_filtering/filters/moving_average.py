"""Moving Average dan respons frekuensinya."""

from __future__ import annotations

import math

import numpy as np


def _moving_average(values: np.ndarray, window_samples: int) -> np.ndarray:
    if window_samples <= 0:
        raise ValueError("window_samples harus lebih besar dari 0.")
    left = window_samples // 2
    right = window_samples - 1 - left
    padded = np.pad(values, (left, right), mode="edge")
    return np.convolve(padded, np.ones(window_samples, dtype=float) / window_samples, mode="valid")


def _moving_average_frequency_response(window_samples: int, frequencies_hz: np.ndarray, sample_rate_hz: float) -> np.ndarray:
    centered_taps = np.arange(window_samples, dtype=float) - (window_samples - 1) / 2
    phases = 2.0 * math.pi * frequencies_hz[:, None] * centered_taps[None, :] / sample_rate_hz
    return np.abs(np.mean(np.exp(-1j * phases), axis=1))


class MovingAverageFilter:
    """Moving Average dengan ukuran jendela tetap untuk satu konfigurasi."""

    def __init__(self, window_samples: int) -> None:
        self.window_samples = window_samples

    def apply(self, values: np.ndarray) -> np.ndarray:
        return _moving_average(values, self.window_samples)

    def frequency_response(self, frequencies_hz: np.ndarray, sample_rate_hz: float) -> np.ndarray:
        return _moving_average_frequency_response(self.window_samples, frequencies_hz, sample_rate_hz)
