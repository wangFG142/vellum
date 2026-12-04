#!/usr/bin/env python3
"""news-image-20261204 entry: write the front-page image to the output dir.

The image is held in this repository (entry.png, 1024x1024 PNG, drawn with
real headlines verified from Reuters / OneTurn / Horizon on 2026-12-04).
The program copies it, byte for byte, to <output>/entry.png.

Standard library only. No network. Deterministic: two runs write
identical bytes.

Output directory: $MAKEFUN_OUTPUT_DIR when set, otherwise /output.
"""
import os
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
IMAGE = HERE / "entry.png"


def main() -> int:
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR") or "/output"
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    target = out / "entry.png"
    shutil.copyfile(IMAGE, target)
    print(f"wrote {target} ({target.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
