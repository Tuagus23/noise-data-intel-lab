"""Grafik domain waktu dan perbandingan preprocessing."""

from __future__ import annotations

import math
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def find_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        Path("C:/Windows/Fonts/arial.ttf"),
        Path("C:/Windows/Fonts/segoeui.ttf"),
        Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
        Path("/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf"),
    ]
    for candidate in candidates:
        if candidate.is_file():
            try:
                return ImageFont.truetype(str(candidate), size=size)
            except OSError:
                pass
    return ImageFont.load_default()


def draw_plot(
    path: Path,
    title: str,
    x_label: str,
    y_label: str,
    x_values: np.ndarray,
    series: list[tuple[str, np.ndarray, str]],
    x_tick_labels: list[tuple[float, str]],
    y_tick_formatter,
    cutoff_hz: float | None = None,
    x_max: float | None = None,
    horizontal_reference: float | None = None,
) -> None:
    width, height = 1600, 900
    left, right, top, bottom = 155, 70, 142, 135
    plot_left, plot_top = left, top
    plot_right, plot_bottom = width - right, height - bottom
    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)
    title_font, axis_font, tick_font, legend_font = find_font(38), find_font(27), find_font(21), find_font(19)
    draw.text((left, 38), title, fill="#162535", font=title_font)
    draw.rectangle((plot_left, plot_top, plot_right, plot_bottom), fill="#fbfcfe", outline="#718096", width=2)

    finite_values = np.concatenate([np.asarray(values, dtype=float) for _, values, _ in series])
    y_min, y_max = float(np.nanmin(finite_values)), float(np.nanmax(finite_values))
    padding = max(abs(y_max) * 0.05, 1.0) if y_max == y_min else (y_max - y_min) * 0.09
    y_min -= padding
    y_max += padding
    x_min = float(np.nanmin(x_values))
    x_max = float(x_max if x_max is not None else np.nanmax(x_values))
    if x_max <= x_min:
        x_max = x_min + 1.0

    for tick_index in range(6):
        y_value = y_min + (y_max - y_min) * tick_index / 5
        y_pixel = plot_bottom - round((y_value - y_min) / (y_max - y_min) * (plot_bottom - plot_top))
        draw.line((plot_left, y_pixel, plot_right, y_pixel), fill="#e2e8f0", width=1)
        label = y_tick_formatter(y_value)
        box = draw.textbbox((0, 0), label, font=tick_font)
        draw.text((plot_left - 18 - (box[2] - box[0]), y_pixel - (box[3] - box[1]) // 2), label, fill="#465568", font=tick_font)

    for value, label in x_tick_labels:
        if not (x_min <= value <= x_max):
            continue
        x_pixel = plot_left + round((value - x_min) / (x_max - x_min) * (plot_right - plot_left))
        draw.line((x_pixel, plot_top, x_pixel, plot_bottom), fill="#edf1f5", width=1)
        box = draw.textbbox((0, 0), label, font=tick_font)
        draw.text((x_pixel - (box[2] - box[0]) // 2, plot_bottom + 14), label, fill="#465568", font=tick_font)

    if cutoff_hz is not None and x_min <= cutoff_hz <= x_max:
        cutoff_x = plot_left + round((cutoff_hz - x_min) / (x_max - x_min) * (plot_right - plot_left))
        for y in range(plot_top, plot_bottom, 22):
            draw.line((cutoff_x, y, cutoff_x, min(y + 12, plot_bottom)), fill="#a16207", width=3)
        draw.text((min(cutoff_x + 10, plot_right - 220), plot_top + 52), f"Cutoff {cutoff_hz:.3f} Hz", fill="#854d0e", font=legend_font)

    if horizontal_reference is not None and y_min <= horizontal_reference <= y_max:
        reference_y = plot_bottom - round((horizontal_reference - y_min) / (y_max - y_min) * (plot_bottom - plot_top))
        for x in range(plot_left, plot_right, 20):
            draw.line((x, reference_y, min(x + 10, plot_right), reference_y), fill="#334155", width=2)

    for _, values, color in series:
        points = []
        for x, y in zip(x_values, values):
            if not (math.isfinite(float(x)) and math.isfinite(float(y))):
                continue
            px = plot_left + (float(x) - x_min) / (x_max - x_min) * (plot_right - plot_left)
            py = plot_bottom - (float(y) - y_min) / (y_max - y_min) * (plot_bottom - plot_top)
            points.append((round(px), round(py)))
        if len(points) > 1:
            draw.line(points, fill=color, width=3, joint="curve")

    legend_y, legend_x = plot_top + 18, plot_left + 22
    for label, _, color in series:
        draw.line((legend_x, legend_y + 13, legend_x + 38, legend_y + 13), fill=color, width=4)
        draw.text((legend_x + 48, legend_y), label, fill="#243447", font=legend_font)
        box = draw.textbbox((0, 0), label, font=legend_font)
        legend_x += 48 + (box[2] - box[0]) + 34

    x_box = draw.textbbox((0, 0), x_label, font=axis_font)
    draw.text(((plot_left + plot_right - (x_box[2] - x_box[0])) // 2, height - 58), x_label, fill="#1f2937", font=axis_font)
    y_image = Image.new("RGBA", (height, 58), (255, 255, 255, 0))
    ImageDraw.Draw(y_image).text((0, 0), y_label, fill="#1f2937", font=axis_font)
    y_image = y_image.rotate(90, expand=True)
    image.paste(y_image, (18, (height - y_image.height) // 2), y_image)
    image.save(path, format="PNG", optimize=True)


def write_reference_signal_plot(
    timestamps: list[datetime],
    reference: np.ndarray,
    mote_id: int,
    interval_seconds: int,
    output_dir: Path,
) -> str:
    """Simpan grafik khusus sinyal referensi hasil preprocessing."""
    output_dir.mkdir(parents=True, exist_ok=True)
    filename = f"reference_signal_mote_{mote_id}.png"
    x_hours = np.arange(len(timestamps), dtype=float) * interval_seconds / 3600.0
    tick_indices = sorted({
        int(round(float(index)))
        for index in np.linspace(0, len(timestamps) - 1, 7)
    })
    ticks = [
        (index * interval_seconds / 3600.0, timestamps[index].strftime("%H:%M"))
        for index in tick_indices
    ]
    draw_plot(
        output_dir / filename,
        f"Sinyal referensi hasil preprocessing — Mote {mote_id}",
        "Waktu pada segmen (jam)",
        "Suhu (°C)",
        x_hours,
        [("Sinyal referensi", np.asarray(reference, dtype=float), "#16803c")],
        ticks,
        lambda value: f"{value:.2f}",
    )
    return filename


def write_noise_comparison_plot(
    timestamps: list[datetime],
    reference: np.ndarray,
    noisy: np.ndarray,
    mote_id: int,
    interval_seconds: int,
    output_dir: Path,
) -> str:
    """Simpan grafik yang membandingkan referensi dengan sinyal setelah diberi noise."""
    output_dir.mkdir(parents=True, exist_ok=True)
    filename = f"reference_vs_noisy_mote_{mote_id}.png"
    x_hours = np.arange(len(timestamps), dtype=float) * interval_seconds / 3600.0
    tick_indices = sorted({
        int(round(float(index)))
        for index in np.linspace(0, len(timestamps) - 1, 7)
    })
    ticks = [
        (index * interval_seconds / 3600.0, timestamps[index].strftime("%H:%M"))
        for index in tick_indices
    ]
    draw_plot(
        output_dir / filename,
        f"Suhu sebelum dan setelah noise — Mote {mote_id}",
        "Waktu pada segmen (jam)",
        "Suhu (°C)",
        x_hours,
        [
            ("Setelah noise ditambahkan", np.asarray(noisy, dtype=float), "#e58b19"),
            ("Referensi sebelum noise", np.asarray(reference, dtype=float), "#16803c"),
        ],
        ticks,
        lambda value: f"{value:.2f}",
    )
    return filename


def draw_preprocessing_comparison(
    path: Path,
    mote_id: int,
    grid_times: list[datetime],
    grid_values: np.ndarray,
    raw_measurements: list[tuple[datetime, float]],
    interval_seconds: int,
    max_gap_seconds: float,
    temperature_min_c: float,
    temperature_max_c: float,
) -> dict[str, Any]:
    start, end = grid_times[0], grid_times[-1]
    duration_hours = max((end - start).total_seconds() / 3600.0, 1 / 60)
    raw_window = [(time, value) for time, value in raw_measurements if start <= time <= end]
    in_range = [(time, value) for time, value in raw_window if temperature_min_c <= value <= temperature_max_c]
    rejected = [(time, value) for time, value in raw_window if value < temperature_min_c or value > temperature_max_c]
    original_times = sorted({time for time, _ in in_range})
    source_gaps = np.asarray([
        (right - left).total_seconds() for left, right in zip(original_times, original_times[1:])
    ], dtype=float)
    exact_times = set(original_times)
    exact_grid_points = sum(time in exact_times for time in grid_times)
    interpolated_grid_points = len(grid_times) - exact_grid_points

    width, height = 1800, 1060
    left, right, top, bottom = 175, 80, 220, 210
    plot_left, plot_top = left, top
    plot_right, plot_bottom = width - right, height - bottom
    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)
    title_font, axis_font, tick_font, note_font, legend_font = (
        find_font(38), find_font(27), find_font(21), find_font(19), find_font(20)
    )
    draw.text((left, 32), f"Mote {mote_id}: pengukuran mentah dan hasil preprocessing", fill="#162535", font=title_font)
    draw.text(
        (left, 92),
        f"Segmen {start:%Y-%m-%d %H:%M}–{end:%H:%M} | mentah numerik: {len(raw_window)} | "
        f"dipertahankan {temperature_min_c:g}–{temperature_max_c:g} °C: {len(in_range)} | ditandai di luar batas: {len(rejected)}",
        fill="#465568", font=note_font,
    )
    source_median_gap = float(np.median(source_gaps)) if len(source_gaps) else float("nan")
    source_max_gap = float(np.max(source_gaps)) if len(source_gaps) else float("nan")
    source_gap_count_over_two_intervals = int(np.count_nonzero(source_gaps > 2 * interval_seconds))
    grid_offsets = np.asarray([(time - start).total_seconds() for time in grid_times], dtype=float)
    raw_offsets = np.asarray([(time - start).total_seconds() for time, _ in in_range], dtype=float)
    raw_values = np.asarray([value for _, value in in_range], dtype=float)
    reconstructed_at_raw = np.interp(raw_offsets, grid_offsets, np.asarray(grid_values, dtype=float)) if len(raw_offsets) else np.asarray([], dtype=float)
    reconstruction_errors = reconstructed_at_raw - raw_values
    mean_abs_reconstruction_difference = float(np.mean(np.abs(reconstruction_errors))) if len(reconstruction_errors) else float("nan")
    max_abs_reconstruction_difference = float(np.max(np.abs(reconstruction_errors))) if len(reconstruction_errors) else float("nan")
    draw.text(
        (left, 128),
        f"Grid: {len(grid_times)} titik; interpolasi linear: {interpolated_grid_points}; "
        f"pembacaan valid unik: {len(original_times)}; jeda sumber median/maks: "
        f"{source_median_gap:.1f}/{source_max_gap:.1f} detik (batas {max_gap_seconds:g} detik); "
        f"selisih resampling rata-rata {mean_abs_reconstruction_difference:.3f} °C",
        fill="#465568", font=note_font,
    )
    draw.rectangle((plot_left, plot_top, plot_right, plot_bottom), fill="#fbfcfe", outline="#718096", width=2)

    displayed_values = [float(value) for value in grid_values]
    displayed_values.extend(value for _, value in in_range)
    data_min, data_max = min(displayed_values), max(displayed_values)
    y_padding = max((data_max - data_min) * 0.15, 0.15)
    y_min = max(temperature_min_c, data_min - y_padding)
    y_max = min(temperature_max_c, data_max + y_padding)
    if y_max <= y_min:
        y_min, y_max = max(temperature_min_c, data_min - 0.5), min(temperature_max_c, data_max + 0.5)
    draw.text((left, 164), f"Sumbu Y diperbesar untuk melihat perubahan lokal: {y_min:.2f}–{y_max:.2f} °C", fill="#465568", font=note_font)

    def point_xy(time: datetime, temperature: float) -> tuple[int, int]:
        x_fraction = (time - start).total_seconds() / (duration_hours * 3600.0)
        x_pixel = plot_left + round(x_fraction * (plot_right - plot_left))
        y_fraction = (temperature - y_min) / (y_max - y_min)
        y_pixel = plot_bottom - round(y_fraction * (plot_bottom - plot_top))
        return x_pixel, y_pixel

    y_ticks = np.linspace(y_min, y_max, 6)
    for temp in y_ticks:
        y = plot_bottom - round((temp - y_min) / (y_max - y_min) * (plot_bottom - plot_top))
        draw.line((plot_left, y, plot_right, y), fill="#e2e8f0", width=1)
        label = f"{temp:.2f}" if y_max - y_min < 5 else f"{temp:.1f}"
        box = draw.textbbox((0, 0), label, font=tick_font)
        draw.text((plot_left - 16 - (box[2] - box[0]), y - 12), label, fill="#465568", font=tick_font)
    tick_hours = int(math.floor(duration_hours))
    for hour in range(tick_hours + 1):
        x = plot_left + round(hour / duration_hours * (plot_right - plot_left))
        draw.line((x, plot_top, x, plot_bottom), fill="#edf1f5", width=1)
        label = f"{hour} jam"
        box = draw.textbbox((0, 0), label, font=tick_font)
        draw.text((x - (box[2] - box[0]) // 2, plot_bottom + 12), label, fill="#465568", font=tick_font)

    for time, value in in_range:
        x, y = point_xy(time, value)
        draw.ellipse((x - 4, y - 4, x + 4, y + 4), fill="#1769aa", outline="white", width=1)
    for time, value in rejected:
        x, edge_y = point_xy(time, y_max if value > temperature_max_c else y_min)
        if value > temperature_max_c:
            triangle = [(x, edge_y - 1), (x - 6, edge_y + 10), (x + 6, edge_y + 10)]
        else:
            triangle = [(x, edge_y + 1), (x - 6, edge_y - 10), (x + 6, edge_y - 10)]
        draw.polygon(triangle, fill="#c2413a")
    grid_points = [point_xy(time, float(value)) for time, value in zip(grid_times, grid_values)]
    if len(grid_points) > 1:
        draw.line(grid_points, fill="#16803c", width=4, joint="curve")

    legend_y, legend_x = plot_top + 18, plot_left + 20
    legend_items = [
        ("Pengukuran mentah dalam batas", "point", "#1769aa"),
        ("Setelah resampling/interpolasi", "line", "#16803c"),
        (f"Mentah di luar {temperature_min_c:g}–{temperature_max_c:g} °C (ditandai di tepi)", "point", "#c2413a"),
    ]
    for label, kind, color in legend_items:
        if kind == "line":
            draw.line((legend_x, legend_y + 11, legend_x + 34, legend_y + 11), fill=color, width=4)
        else:
            draw.ellipse((legend_x + 12, legend_y + 5, legend_x + 22, legend_y + 15), fill=color)
        draw.text((legend_x + 43, legend_y), label, fill="#243447", font=legend_font)
        box = draw.textbbox((0, 0), label, font=legend_font)
        legend_x += 43 + box[2] - box[0] + 35

    x_label = "Waktu sejak awal segmen"
    x_box = draw.textbbox((0, 0), x_label, font=axis_font)
    draw.text(((plot_left + plot_right - (x_box[2] - x_box[0])) // 2, height - 63), x_label, fill="#1f2937", font=axis_font)
    y_image = Image.new("RGBA", (height, 58), (255, 255, 255, 0))
    ImageDraw.Draw(y_image).text((0, 0), "Suhu (°C)", fill="#1f2937", font=axis_font)
    y_image = y_image.rotate(90, expand=True)
    image.paste(y_image, (20, (height - y_image.height) // 2), y_image)
    note = (
        f"Raw numerik di jendela: {len(raw_window)}; raw valid unik: {len(original_times)}; "
        f"grid tepat cocok timestamp raw: {exact_grid_points}; sisanya diinterpolasi: {interpolated_grid_points}. "
        "Grid tidak cocok persis dengan waktu sensor bukan berarti paket hilang."
    )
    draw.text((left, height - 35), note, fill="#465568", font=note_font)
    image.save(path, format="PNG", optimize=True)
    return {
        "raw_numeric_rows_in_segment": len(raw_window),
        "raw_in_range_unique_timestamps_in_segment": len(original_times),
        "raw_out_of_range_rows_in_segment": len(rejected),
        "raw_out_of_range_below_min_in_segment": sum(value < temperature_min_c for _, value in rejected),
        "raw_out_of_range_above_max_in_segment": sum(value > temperature_max_c for _, value in rejected),
        "exact_raw_timestamp_grid_points": exact_grid_points,
        "interpolated_grid_points": interpolated_grid_points,
        "source_gap_median_seconds": source_median_gap,
        "source_gap_max_seconds": source_max_gap,
        "source_gaps_over_two_intervals": source_gap_count_over_two_intervals,
        "grid_point_coverage_by_raw_unique_timestamps_pct": 100.0 * len(original_times) / len(grid_times),
        "grid_reconstruction_mean_absolute_error_c": mean_abs_reconstruction_difference,
        "grid_reconstruction_max_absolute_error_c": max_abs_reconstruction_difference,
        "plot_y_min_c": y_min,
        "plot_y_max_c": y_max,
    }
