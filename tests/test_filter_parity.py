"""Memastikan filter Python dan TypeScript memberi keluaran yang sama untuk masukan yang sama."""

from __future__ import annotations

import json
import shutil
import subprocess
import unittest
from pathlib import Path

import numpy as np

from simulasi_filtering.filters import ButterworthLowPassFilter, MovingAverageFilter

TESTS_DIR = Path(__file__).resolve().parent

# Selisih absolut maksimum per sampel, dalam °C. Kedua sisi memakai float64, tetapi urutan
# penjumlahannya berbeda, jadi hanya selisih pembulatan yang boleh muncul.
TOLERANCE_C = 1e-9

WINDOWS = (3, 4, 5, 7, 9)
ORDERS = (2, 4)
# (interval sampling, cutoff): grid config.json, lalu batas bawah dan atas (0,46 / interval) kontrol dashboard.
SAMPLING_AND_CUTOFFS = (
    (31, 0.001), (31, 0.002), (31, 0.003), (31, 0.005), (31, 0.01),
    (31, 0.0001), (31, 0.46 / 31), (300, 0.0001), (300, 0.46 / 300),
)


def fixed_signals() -> dict[str, list[float]]:
    index = np.arange(200, dtype=float)
    impulse = np.full(200, 20.0)
    impulse[100] = 30.0
    return {
        "mote 2 dengan noise": json.loads((TESTS_DIR / "fixtures" / "mote_2_noisy.json").read_text(encoding="utf-8")),
        "konstan": np.full(200, 21.5).tolist(),
        "step": np.where(index < 100, 18.0, 26.0).tolist(),
        "impuls": impulse.tolist(),
        "ramp dan sinus": (15.0 + 0.05 * index + 2.0 * np.sin(index / 9.0) + 0.5 * np.sin(index * 2.1)).tolist(),
        # 18 sampel adalah panjang minimum yang diterima runSimulation.
        "terpendek": [20.0, 23.5, 19.0, 21.0, 25.0, 18.5, 22.0, 20.5, 24.0,
                      19.5, 21.5, 26.0, 18.0, 22.5, 20.0, 23.0, 19.0, 27.0],
    }


def run_web_filters(cases: list[dict]) -> list[dict]:
    node = shutil.which("node")
    if node is None:
        raise RuntimeError("Uji ini memerlukan Node.js 22.18 atau lebih baru, tetapi `node` tidak ditemukan di PATH.")
    completed = subprocess.run(
        [node, str(TESTS_DIR / "run_web_filters.mjs")],
        input=json.dumps(cases), capture_output=True, encoding="utf-8", timeout=120,
    )
    if completed.returncode != 0:
        raise RuntimeError(f"Filter web gagal dijalankan (perlu Node.js 22.18 atau lebih baru):\n{completed.stderr}")
    return json.loads(completed.stdout)


class FilterParityTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.signals = fixed_signals()
        base = {"window": 5, "order": 2, "cutoffHz": 0.003, "intervalSeconds": 31}
        cls.moving_average_cases = [
            {**base, "name": name, "signal": signal, "window": window}
            for name, signal in cls.signals.items() for window in WINDOWS
        ]
        cls.butterworth_cases = [
            {**base, "name": name, "signal": signal, "order": order, "cutoffHz": cutoff, "intervalSeconds": interval}
            for name, signal in cls.signals.items() for order in ORDERS for interval, cutoff in SAMPLING_AND_CUTOFFS
        ]
        results = run_web_filters(cls.moving_average_cases + cls.butterworth_cases)
        cls.moving_average_web = results[:len(cls.moving_average_cases)]
        cls.butterworth_web = results[len(cls.moving_average_cases):]

    def assert_close(self, python_output: np.ndarray, web_output: list[float]) -> None:
        web = np.asarray(web_output, dtype=float)
        self.assertEqual(python_output.shape, web.shape)
        difference = np.abs(python_output - web)
        worst = int(np.argmax(difference))
        # assertTrue(<=) juga gagal untuk NaN.
        self.assertTrue(
            difference[worst] <= TOLERANCE_C,
            f"selisih terbesar {difference[worst]:.3e} °C pada sampel {worst}: "
            f"Python {python_output[worst]!r}, web {web[worst]!r}, toleransi {TOLERANCE_C:.0e} °C",
        )

    def test_web_filters_receive_the_fixed_input_unchanged(self) -> None:
        for case, web in zip(self.moving_average_cases + self.butterworth_cases,
                             self.moving_average_web + self.butterworth_web, strict=True):
            with self.subTest(signal=case["name"], interval=case["intervalSeconds"]):
                self.assertEqual(case["signal"], web["input"])

    def test_moving_average_matches(self) -> None:
        for case, web in zip(self.moving_average_cases, self.moving_average_web, strict=True):
            with self.subTest(signal=case["name"], window=case["window"]):
                output = MovingAverageFilter(case["window"]).apply(np.asarray(case["signal"]))
                self.assert_close(output, web["movingAverage"])

    def test_butterworth_matches(self) -> None:
        for case, web in zip(self.butterworth_cases, self.butterworth_web, strict=True):
            with self.subTest(signal=case["name"], order=case["order"], cutoff_hz=case["cutoffHz"],
                              interval=case["intervalSeconds"]):
                output = ButterworthLowPassFilter(
                    case["order"], case["cutoffHz"], 1.0 / case["intervalSeconds"],
                ).apply(np.asarray(case["signal"]))
                self.assert_close(output, web["butterworth"])


if __name__ == "__main__":
    unittest.main()
