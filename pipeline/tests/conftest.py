import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))

RAW = Path(os.environ.get("FIRERISK_RAW_DIR", ROOT / "raw"))


@pytest.fixture(scope="session")
def root():
    return ROOT


@pytest.fixture(scope="session")
def raw_dir():
    if not (RAW / "cdi_loss.xlsx").exists():
        pytest.skip("raw source files are not on this machine (set FIRERISK_RAW_DIR)")
    return RAW
