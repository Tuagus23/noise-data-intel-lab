"""Konstanta lokasi proyek dan format dataset."""

from __future__ import annotations

import re
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
TIMESTAMP_RE = re.compile(
    r"^(\d{4}-\d{2}-\d{2}) +(\d{2}:\d{2}:\d{2}(?:\.\d+)?) +(.*?)[\r\n]*$"
)
