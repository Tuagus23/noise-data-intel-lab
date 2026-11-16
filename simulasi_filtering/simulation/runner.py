"""Memilih dan menjalankan alur eksperimen yang sesuai konfigurasi."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from .all_sensors import write_all_sensor_outputs
from .single_sensor import write_outputs


class SimulationRunner:
    """Menjalankan eksperimen satu sensor atau seluruh sensor."""

    def __init__(self, config: dict[str, Any], dataset_path: Path, output_dir: Path) -> None:
        self.config = config
        self.dataset_path = dataset_path
        self.output_dir = output_dir

    def run(self) -> int:
        if self.config.get("sensor_scope") == "all":
            log = write_all_sensor_outputs(self.config, self.dataset_path, self.output_dir)
            print(f"Selesai. Hasil disimpan di: {self.output_dir}")
            print(
                f"Sensor diproses: {log['sensors_processed']}/{log['sensor_ids_in_scope']}; "
                f"tidak memiliki suhu valid: {log['sensors_without_valid_temperature']}."
            )
            print(
                f"Suhu valid: {log['total_valid_temperature_rows']:,}; "
                f"titik hasil filter: {log['total_filtered_samples']:,}."
            )
        else:
            log = write_outputs(self.config, self.dataset_path, self.output_dir)
            print(f"Selesai. Hasil disimpan di: {self.output_dir}")
            print(
                f"Baris mentah: {log['raw_lines']:,}; mote/periode: "
                f"{log['selected_sensor_period_rows']:,}; "
                f"suhu valid: {log['valid_temperature_rows_after_cleaning']:,}."
            )
            print(
                f"Segmen: {log['selected_segment_start']} sampai "
                f"{log['selected_segment_end']} ({log['selected_segment_samples']} sampel)."
            )
        return 0
