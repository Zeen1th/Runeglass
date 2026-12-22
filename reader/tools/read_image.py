"""Runs the reader program on image files and prints or saves what it read.

usage: read_image.py [--out DIR] [--region x,y,w,h] [--scale N] IMAGE...
"""

import argparse
import json
import pathlib
import struct
import subprocess
import time

from PIL import Image

EXE = pathlib.Path(__file__).parents[1] / "target/release/runeglass-reader.exe"


class Reader:
    def __init__(self):
        self.proc = subprocess.Popen([EXE], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.id = 0

    def _ask(self, op, width, height, region, scale, pixels=b""):
        self.id += 1
        started = time.perf_counter()
        self.proc.stdin.write(struct.pack("<9I", op, self.id, width, height, *region, scale) + pixels)
        self.proc.stdin.flush()
        answer = json.loads(self.proc.stdout.readline())
        answer["round_trip_ms"] = round((time.perf_counter() - started) * 1000)
        return answer

    def frame(self, image, scale=1, region=None):
        w, h = image.size
        return self._ask(1, w, h, region or (0, 0, w, h), scale, image.convert("RGBA").tobytes("raw", "BGRA"))

    def region(self, region, scale):
        return self._ask(2, 0, 0, region, scale)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("images", nargs="+", type=pathlib.Path)
    ap.add_argument("--out", type=pathlib.Path)
    ap.add_argument("--region", type=lambda s: tuple(map(int, s.split(","))))
    ap.add_argument("--scale", type=int, default=1)
    args = ap.parse_args()
    reader = Reader()
    for path in args.images:
        image = Image.open(path)
        result = reader.frame(image, args.scale, args.region)
        result.update(width=image.width, height=image.height)
        if args.out:
            args.out.mkdir(parents=True, exist_ok=True)
            (args.out / f"{path.stem}.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
        else:
            print(f"== {path.name} {result.get('error', '')} {result['round_trip_ms']} ms")
            for line in result.get("lines", []):
                print(f"{line['x']:7.0f} {line['y']:6.0f} {line['w']:5.0f} {line['h']:4.0f}  {line['text']}")
