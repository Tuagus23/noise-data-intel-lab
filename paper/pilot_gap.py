"""Pilot untuk analisis gap: noise asli, parameter terbaik, kebijakan tepi, dan kode ADC.

Jalankan dari folder utama proyek (sekitar 15 detik):

    python paper/pilot_gap.py

Semua angka pilot yang dikutip di paper/analisis_gap.md ditulis ke paper/pilot_gap.json.
Filter yang diuji linear, sehingga F(ref + sigma*n) = F(ref) + sigma*F(n). Karena itu keluaran
filter cukup dihitung sekali per realisasi noise, lalu dipakai untuk semua nilai sigma.
"""

from __future__ import annotations

import csv
import gzip
import json
import math
import multiprocessing as mp
import sys
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from simulasi_filtering.data.dataset import IntelLabDataset  # noqa: E402
from simulasi_filtering.data.preprocessing import SensorDataProcessor  # noqa: E402
from simulasi_filtering.filters import ButterworthLowPassFilter, MovingAverageFilter  # noqa: E402
from simulasi_filtering.filters.butterworth import _apply_sos, _butterworth_sections  # noqa: E402

CONFIG = json.loads((ROOT / "config.json").read_text(encoding="utf-8-sig"))
SAMPLE_RATE = 1.0 / CONFIG["resample_interval_seconds"]
WINDOWS = [1] + CONFIG["parameter_sweep"]["moving_average_windows_samples"]  # 1 = tanpa filter
CUTOFFS = CONFIG["parameter_sweep"]["butterworth_cutoffs_hz"]
SIGMAS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1.0, 2.0]
SCALING_SIGMAS = [0.02, 0.05, 0.1, 0.2, 0.5]  # optimum belum menyentuh ujung grid
DRAWS = 10
EDGE_SAMPLES = 60
FULL_SCALE_CODE = 2**14 - 1


def moving_average(values: np.ndarray, window: int, edge: str) -> np.ndarray:
    half = window // 2
    return np.convolve(extend(values, half, edge), np.ones(window) / window, mode="valid")


def butterworth(values: np.ndarray, cutoff_hz: float, pad: int, edge: str) -> np.ndarray:
    sections = _butterworth_sections(2, cutoff_hz, SAMPLE_RATE)
    forward = _apply_sos(extend(values, pad, edge), sections)
    return _apply_sos(forward[::-1], sections)[::-1][pad:-pad]


def extend(values: np.ndarray, pad: int, edge: str) -> np.ndarray:
    """replicate = nilai tepi diulang, even = cermin, odd = cermin terbalik terhadap nilai tepi."""
    if pad == 0:
        return values
    if edge == "odd":
        return np.concatenate((2 * values[0] - values[pad:0:-1], values, 2 * values[-1] - values[-2:-pad - 2:-1]))
    return np.pad(values, pad, mode={"replicate": "edge", "even": "reflect"}[edge])


def rmse_grid(mote_id: int, reference: np.ndarray, filters: list, sigmas: list[float], masks: list[np.ndarray]) -> np.ndarray:
    """RMSE rata-rata antar realisasi: [filter, sigma, bagian sinyal]."""
    noises = [np.random.default_rng(np.random.SeedSequence([42, mote_id, draw])).normal(size=len(reference)) for draw in range(DRAWS)]
    result = np.zeros((len(filters), len(sigmas), len(masks)))
    for i, apply in enumerate(filters):
        bias = apply(reference) - reference
        for noise in noises:
            filtered_noise = apply(noise)
            for j, sigma in enumerate(sigmas):
                squared = (bias + sigma * filtered_noise) ** 2
                result[i, j] += [math.sqrt(squared[mask].mean()) for mask in masks]
    return result / DRAWS


# Tepi Butterworth: "odd" seperti pipeline proyek, "replicate" supaya sama dengan MA. MA selalu "replicate".
SIGMA_POLICIES = {"tepi_disamakan": "replicate", "tepi_pipeline": "odd"}


def sigma_job(item: tuple[int, np.ndarray]) -> np.ndarray:
    """RMSE seluruh sinyal: [kebijakan tepi, filter, sigma]."""
    whole = [np.ones(len(item[1]), bool)]
    average = rmse_grid(*item, [lambda x, w=w: moving_average(x, w, "replicate") for w in WINDOWS], SIGMAS, whole)
    result = []
    for edge in SIGMA_POLICIES.values():
        low_pass = rmse_grid(*item, [lambda x, f=f: butterworth(x, f, 9, edge) for f in CUTOFFS], SIGMAS, whole)
        result.append(np.concatenate((average, low_pass))[:, :, 0])
    return np.array(result)


EDGE_CASES = [("MA", edge, None) for edge in ("replicate", "even", "odd")]
EDGE_CASES += [("Butterworth", edge, pad) for pad in (9, 200) for edge in ("replicate", "even", "odd")]


def edge_job(item: tuple[int, np.ndarray]) -> np.ndarray:
    ends = np.zeros(len(item[1]), bool)
    ends[:EDGE_SAMPLES] = ends[-EDGE_SAMPLES:] = True
    masks = [np.ones(len(ends), bool), ~ends, ends]
    rows = []
    for family, edge, pad in EDGE_CASES:
        params = WINDOWS[1:] if family == "MA" else CUTOFFS
        if family == "MA":
            filters = [lambda x, p=p: moving_average(x, p, edge) for p in params]
        else:
            filters = [lambda x, p=p: butterworth(x, p, pad, edge) for p in params]
        rows.append(rmse_grid(*item, filters, [CONFIG["noise"]["std_dev_c"]], masks)[:, 0])
    return np.array(rows)


def bandwidth_3db(family: str, parameter: float) -> float:
    """Frekuensi -3 dB efektif; untuk Butterworth sudah memperhitungkan dua lintasan (filtfilt)."""
    frequencies = np.linspace(1e-6, 0.4 * SAMPLE_RATE, 20001)
    if family == "MA":
        response = MovingAverageFilter(int(parameter)).frequency_response(frequencies, SAMPLE_RATE)
    else:
        response = ButterworthLowPassFilter(2, parameter, SAMPLE_RATE).frequency_response(frequencies)
    return float(frequencies[np.argmax(response < math.sqrt(0.5))])


def load_references() -> dict[int, np.ndarray]:
    series = defaultdict(list)
    with open(ROOT / "results_54/filtered_all_sensors.csv", encoding="utf-8-sig") as source:
        for row in csv.DictReader(source):
            series[int(row["mote_id"])].append(float(row["reference_temp_c"]))
    return {mote: np.array(values) for mote, values in series.items()}


def moving_mean_residual(seconds: np.ndarray, values: np.ndarray) -> float:
    """Noise menurut Liesegang dkk. (2021): bacaan tiap interval 900 s dikurangi rata-rata jendela 2700 s di sekitarnya."""
    slots = (seconds // 900).astype(int)
    residuals = [values[slots == slot] - values[np.abs(slots - slot) <= 1].mean() for slot in range(1, slots[-1])]
    return math.sqrt(np.mean(np.concatenate(residuals) ** 2))


def noise_floor() -> dict:
    """Noise asli dari bacaan mentah (sebelum resampling) pada segmen terpanjang tiap mote."""
    _, observations, *_ = IntelLabDataset(CONFIG, ROOT / CONFIG["dataset_file"]).load_all_sensor_temperatures()
    estimates = defaultdict(list)
    for rows in observations.values():
        if not rows:
            continue
        runs = SensorDataProcessor.split_contiguous_observations(rows, CONFIG["max_interpolation_gap_seconds"])
        run = max(runs, key=len)[: CONFIG["segment_samples"]]
        seconds = np.array([(time - run[0][0]).total_seconds() for time, _ in run])
        values = np.array([value for _, value in run])
        regular = np.abs(np.diff(seconds) - 31) < 6  # hanya bacaan berurutan yang benar-benar berjarak satu interval
        for order, gain in ((1, 2), (2, 6), (3, 20)):  # gain = jumlah kuadrat koefisien selisih
            usable = np.lib.stride_tricks.sliding_window_view(regular, order).all(axis=1)
            estimates[f"selisih_orde_{order}"].append(math.sqrt(np.mean(np.diff(values, order)[usable] ** 2) / gain))
        estimates["porsi_selisih_lebih_0p1"].append(float(np.mean(np.abs(np.diff(values)[regular]) > 0.1)))
        if seconds[-1] >= 3 * 900:
            residual = moving_mean_residual(seconds, values)
            estimates["sisa_rata_rata_45_menit"].append(residual)
            estimates["porsi_varians_sisa_dari_noise_orde_2"].append((estimates["selisih_orde_2"][-1] / residual) ** 2)
    return {name: summarize(values) for name, values in estimates.items()}


def adc_codes() -> dict:
    """Uji apakah suhu = -38,4 + 0,0098 * kode, dan kode apa yang menghasilkan 122,153 °C."""
    codes, off_grid, voltages = Counter(), 0, []
    with gzip.open(ROOT / CONFIG["dataset_file"], "rt", encoding="utf-8", errors="replace") as source:
        for line in source:
            parts = line.rstrip("\r\n").split(" ")
            try:
                mote, temperature = int(parts[3]), float(parts[4])
            except (IndexError, ValueError):
                continue
            if not 1 <= mote <= 54:
                continue
            code = round((temperature + 38.4) / 0.0098)
            codes[code] += 1
            off_grid += abs(-38.4 + 0.0098 * code - temperature) > 6e-4
            if code == FULL_SCALE_CODE and len(parts) > 7 and parts[7]:
                voltages.append(float(parts[7]))
    return {
        "baris_suhu_numerik": sum(codes.values()),
        "baris_di_luar_kisi": int(off_grid),
        "suhu_kode_penuh_c": round(-38.4 + 0.0098 * FULL_SCALE_CODE, 3),
        "baris_kode_penuh": codes[FULL_SCALE_CODE],
        "tegangan_saat_kode_penuh_v": {"p5": np.quantile(voltages, 0.05), "median": np.median(voltages), "p95": np.quantile(voltages, 0.95)},
    }


def summarize(values) -> dict:
    values = np.asarray(values, float)
    return {"median": np.median(values), "q1": np.quantile(values, 0.25), "q3": np.quantile(values, 0.75),
            "min": values.min(), "maks": values.max(), "jumlah_mote": len(values)}


def sigma_report(grid: np.ndarray) -> dict:
    """grid: [mote, filter, sigma]."""
    n_ma = len(WINDOWS)
    mean = grid.mean(axis=0)
    ma41, bw5 = WINDOWS.index(41), n_ma + CUTOFFS.index(0.0005)
    table = []
    for j, sigma in enumerate(SIGMAS):
        ma, bw = mean[:n_ma, j], mean[n_ma:, j]
        best_windows = [WINDOWS[k] for k in grid[:, :n_ma, j].argmin(axis=1)]
        table.append({
            "sigma_c": sigma,
            "rmse_tanpa_filter": mean[0, j],
            "ma_terbaik": {"jendela": WINDOWS[ma.argmin()], "rmse": ma.min(),
                           "f_3db_hz": bandwidth_3db("MA", WINDOWS[ma.argmin()]) if ma.argmin() else None},
            "butterworth_terbaik": {"cutoff_hz": CUTOFFS[bw.argmin()], "rmse": bw.min(),
                                    "f_3db_hz": bandwidth_3db("Butterworth", CUTOFFS[bw.argmin()])},
            "rmse_ma41": mean[ma41, j],
            "rmse_butterworth_0p0005": mean[bw5, j],
            "mote_butterworth_terbaik_di_bawah_ma_terbaik": int((grid[:, n_ma + bw.argmin(), j] < grid[:, ma.argmin(), j]).sum()),
            "mote_ma41_lebih_buruk_dari_tanpa_filter": int((grid[:, ma41, j] > grid[:, 0, j]).sum()),
            "mote_butterworth_0p0005_lebih_buruk": int((grid[:, bw5, j] > grid[:, 0, j]).sum()),
            "jendela_optimum_per_mote": summarize(best_windows),
        })
    columns = [SIGMAS.index(s) for s in SCALING_SIGMAS]
    log_sigma = np.log(SCALING_SIGMAS)
    slopes = [np.polyfit(log_sigma, np.log(np.array(WINDOWS)[row[:n_ma, columns].argmin(axis=0)]), 1)[0] for row in grid]
    return {"tabel": table, "eksponen_jendela_terhadap_sigma": summarize(slopes) | {"mote_di_atas_0p4": int(np.sum(np.array(slopes) > 0.4))}}


def edge_report(grid: np.ndarray) -> dict:
    """grid: [mote, kasus, parameter, bagian]; parameter terbaik dipilih per kasus dari RMSE seluruh sinyal."""
    mean, table, per_mote = grid.mean(axis=0), [], {}
    for case, (family, edge, pad) in enumerate(EDGE_CASES):
        best = int(mean[case, :, 0].argmin())
        full, middle, ends = mean[case, best]
        per_mote[(family, edge, pad)] = grid[:, case, best, 0]
        table.append({"filter": family, "tepi": edge, "panjang_pad": pad, "parameter": (WINDOWS[1:] if family == "MA" else CUTOFFS)[best],
                      "rmse_seluruh": full, "rmse_tengah": middle, "rmse_ujung": ends})
    pairs = [("replicate", "odd", 9)] + [(edge, edge, pad) for pad in (9, 200) for edge in ("replicate", "even", "odd")]
    wins = [{"tepi_ma": a, "tepi_butterworth": b, "panjang_pad": pad,
             "mote_butterworth_lebih_rendah": int((per_mote[("Butterworth", b, pad)] < per_mote[("MA", a, None)]).sum()),
             "selisih_rmse_rata2_ma_dikurangi_butterworth": float((per_mote[("MA", a, None)] - per_mote[("Butterworth", b, pad)]).mean())}
            for a, b, pad in pairs]
    return {"tabel": table, "perbandingan_per_mote": wins}


def main() -> None:
    references = load_references()
    long_enough = {m: x for m, x in references.items() if len(x) >= 300}
    with mp.Pool() as pool:
        floor, adc = pool.apply_async(noise_floor), pool.apply_async(adc_codes)
        sigma = pool.map(sigma_job, sorted(references.items()))
        edge = pool.map(edge_job, sorted(long_enough.items()))
        report = {
            "noise_asli_c": floor.get(),
            "kode_adc": adc.get(),
            "sigma_sweep": {name: sigma_report(np.array(sigma)[:, i]) for i, name in enumerate(SIGMA_POLICIES)},
            "kebijakan_tepi": {"sigma_c": CONFIG["noise"]["std_dev_c"], "jumlah_mote": len(long_enough), **edge_report(np.array(edge))},
        }
    text = json.dumps(report, indent=2, ensure_ascii=False, default=lambda x: float(x))
    (ROOT / "paper/pilot_gap.json").write_text(text + "\n", encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
