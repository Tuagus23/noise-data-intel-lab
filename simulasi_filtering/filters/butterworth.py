"""Desain Butterworth, implementasi SOS, dan respons frekuensi."""

from __future__ import annotations

import math

import numpy as np


def _butterworth_sections(order: int, cutoff_hz: float, sample_rate_hz: float) -> list[tuple[float, float, float, float, float]]:
    if order < 1 or order > 12:
        raise ValueError("butterworth.order harus berada pada rentang 1 sampai 12.")
    if not (0 < cutoff_hz < sample_rate_hz / 2):
        raise ValueError(f"cutoff_hz harus berada di antara 0 dan frekuensi Nyquist ({sample_rate_hz / 2:.8f} Hz).")
    k = math.tan(math.pi * cutoff_hz / sample_rate_hz)
    sections: list[tuple[float, float, float, float, float]] = []
    if order % 2:
        denominator = 1.0 + k
        sections.append((k / denominator, k / denominator, 0.0, (k - 1.0) / denominator, 0.0))
    for pair_index in range(order // 2):
        q = 1.0 / (2.0 * math.sin((2 * pair_index + 1) * math.pi / (2 * order)))
        denominator = 1.0 + k / q + k * k
        sections.append((k * k / denominator, 2.0 * k * k / denominator, k * k / denominator,
                         2.0 * (k * k - 1.0) / denominator, (1.0 - k / q + k * k) / denominator))
    return sections


def _apply_sos(values: np.ndarray, sections: list[tuple[float, float, float, float, float]]) -> np.ndarray:
    result = np.asarray(values, dtype=float)
    for b0, b1, b2, a1, a2 in sections:
        x0 = float(result[0])
        dc_gain = (b0 + b1 + b2) / (1.0 + a1 + a2)
        y0 = dc_gain * x0
        z1 = y0 - b0 * x0
        z2 = b2 * x0 - a2 * y0
        filtered = np.empty_like(result)
        for index, sample in enumerate(result):
            output = b0 * float(sample) + z1
            z1, z2 = b1 * float(sample) - a1 * output + z2, b2 * float(sample) - a2 * output
            filtered[index] = output
        result = filtered
    return result


def _butterworth_filtfilt(values: np.ndarray, order: int, cutoff_hz: float, sample_rate_hz: float) -> np.ndarray:
    sections = _butterworth_sections(order, cutoff_hz, sample_rate_hz)
    zeros_b2 = sum(1 for section in sections if section[2] == 0.0)
    zeros_a2 = sum(1 for section in sections if section[4] == 0.0)
    pad_length = 3 * (2 * len(sections) + 1 - min(zeros_b2, zeros_a2))
    if len(values) <= pad_length + 1:
        raise ValueError(f"Panjang segmen harus lebih dari {pad_length + 1} sampel untuk filtfilt.")
    left = 2.0 * values[0] - values[pad_length:0:-1]
    right = 2.0 * values[-1] - values[-2:-pad_length - 2:-1]
    extended = np.concatenate((left, values, right))
    forward = _apply_sos(extended, sections)
    backward = _apply_sos(forward[::-1], sections)[::-1]
    return backward[pad_length:-pad_length]


def _butterworth_frequency_response(
    order: int, cutoff_hz: float, frequencies_hz: np.ndarray, sample_rate_hz: float,
) -> np.ndarray:
    delay = np.exp(-2j * math.pi * frequencies_hz / sample_rate_hz)
    response = np.ones_like(delay, dtype=complex)
    for b0, b1, b2, a1, a2 in _butterworth_sections(order, cutoff_hz, sample_rate_hz):
        numerator = b0 + b1 * delay + b2 * delay * delay
        denominator = 1.0 + a1 * delay + a2 * delay * delay
        response *= numerator / denominator
    # The implemented Butterworth is applied forward and backward, so its net magnitude is |H|^2.
    return np.abs(response) ** 2


class ButterworthLowPassFilter:
    """Butterworth zero-phase dengan semua parameter desain disatukan."""

    def __init__(self, order: int, cutoff_hz: float, sample_rate_hz: float) -> None:
        self.order = order
        self.cutoff_hz = cutoff_hz
        self.sample_rate_hz = sample_rate_hz

    def sections(self) -> list[tuple[float, float, float, float, float]]:
        return _butterworth_sections(self.order, self.cutoff_hz, self.sample_rate_hz)

    @property
    def minimum_samples(self) -> int:
        sections = self.sections()
        zeros_b2 = sum(section[2] == 0.0 for section in sections)
        zeros_a2 = sum(section[4] == 0.0 for section in sections)
        pad_length = 3 * (2 * len(sections) + 1 - min(zeros_b2, zeros_a2))
        return pad_length + 2

    def apply(self, values: np.ndarray) -> np.ndarray:
        return _butterworth_filtfilt(
            values, self.order, self.cutoff_hz, self.sample_rate_hz,
        )

    def frequency_response(self, frequencies_hz: np.ndarray) -> np.ndarray:
        return _butterworth_frequency_response(
            self.order, self.cutoff_hz, frequencies_hz, self.sample_rate_hz,
        )
