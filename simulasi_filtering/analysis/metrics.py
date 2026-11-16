"""RMSE, SNR, metrik perubahan, dan estimasi PSD Welch."""

from __future__ import annotations

import math

import numpy as np


def _calculate_metrics(reference: np.ndarray, estimate: np.ndarray) -> tuple[float, float, float, float]:
    errors = estimate - reference
    error_power = float(np.mean(errors * errors))
    rmse = math.sqrt(error_power)
    signal_power = float(np.mean((reference - np.mean(reference)) ** 2))
    snr_db = 10.0 * math.log10(signal_power / error_power) if error_power > 0 and signal_power > 0 else float("nan")
    return rmse, snr_db, signal_power, error_power


def _calculate_change_metrics(reference: np.ndarray, estimate: np.ndarray) -> dict[str, float]:
    reference_changes = np.diff(reference)
    estimate_changes = np.diff(estimate)
    change_rmse = float(np.sqrt(np.mean((estimate_changes - reference_changes) ** 2)))
    centered_reference = reference_changes - float(np.mean(reference_changes))
    centered_estimate = estimate_changes - float(np.mean(estimate_changes))
    reference_variance = float(np.mean(centered_reference * centered_reference))
    estimate_variance = float(np.mean(centered_estimate * centered_estimate))
    covariance = float(np.mean(centered_reference * centered_estimate))
    retention = 100.0 * covariance / reference_variance if reference_variance > 0 else float("nan")
    if reference_variance > 0 and estimate_variance > 0:
        correlation = covariance / math.sqrt(reference_variance * estimate_variance)
    else:
        correlation = float("nan")
    return {
        "change_rmse_c_per_sample": change_rmse,
        "change_retention_pct": retention,
        "change_correlation": correlation,
    }


def _welch_psd(values: np.ndarray, sample_rate_hz: float, segment_samples: int, overlap_samples: int) -> tuple[np.ndarray, np.ndarray, int]:
    values = np.asarray(values, dtype=float)
    segment_samples = min(int(segment_samples), len(values))
    if segment_samples < 2:
        raise ValueError("Welch PSD membutuhkan sedikitnya dua sampel.")
    overlap_samples = int(overlap_samples)
    if overlap_samples < 0 or overlap_samples >= segment_samples:
        raise ValueError("Overlap Welch harus >= 0 dan lebih kecil dari panjang segmen.")
    step = segment_samples - overlap_samples
    window = 0.5 - 0.5 * np.cos(2.0 * math.pi * np.arange(segment_samples) / segment_samples)
    scale = sample_rate_hz * float(np.sum(window * window))
    periodograms = []
    for start in range(0, len(values) - segment_samples + 1, step):
        segment = values[start:start + segment_samples]
        segment = segment - float(np.mean(segment))
        power = np.abs(np.fft.rfft(segment * window)) ** 2 / scale
        if segment_samples % 2 == 0:
            power[1:-1] *= 2.0
        else:
            power[1:] *= 2.0
        periodograms.append(power)
    if not periodograms:
        raise ValueError("Tidak ada segmen lengkap untuk menghitung PSD Welch.")
    frequencies = np.fft.rfftfreq(segment_samples, d=1.0 / sample_rate_hz)
    return frequencies, np.mean(np.asarray(periodograms), axis=0), len(periodograms)


class SignalMetrics:
    """Menghitung error, perubahan sinyal, dan PSD dengan definisi yang sama."""

    @staticmethod
    def calculate(reference: np.ndarray, estimate: np.ndarray) -> tuple[float, float, float, float]:
        return _calculate_metrics(reference, estimate)

    @staticmethod
    def calculate_changes(reference: np.ndarray, estimate: np.ndarray) -> dict[str, float]:
        return _calculate_change_metrics(reference, estimate)

    @staticmethod
    def welch_psd(
        values: np.ndarray, sample_rate_hz: float,
        segment_samples: int, overlap_samples: int,
    ) -> tuple[np.ndarray, np.ndarray, int]:
        return _welch_psd(values, sample_rate_hz, segment_samples, overlap_samples)
