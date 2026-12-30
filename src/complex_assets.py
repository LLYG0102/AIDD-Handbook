"""Split local coordinates into trusted, per-entry assets for WKWebView."""
import gzip
import json
from pathlib import Path
import re
import sys

BASE = Path(__file__).resolve().parent

def load(stem):
    return json.loads(gzip.decompress((BASE / (stem + '.json.gz')).read_bytes()))

def build(out):
    out.mkdir(exist_ok=True, parents=True)
    models = [m for group in load("pockets").values() for m in group["models"]]
    traces = load("protein_traces")
    assert set(traces) == {m["pid"] for m in models}
    for pid, segments in traces.items():
        assert re.fullmatch("[A-Z0-9]{4}", pid)
        content = json.dumps(segments, ensure_ascii=True, separators=(",", ":"), allow_nan=False)
        (out / (pid + ".js")).write_text(f'window.receiveTrace("{pid}",{content});\n')
    print(f"Packaged {len(traces)} local coordinate files for {len(models)} models.")

if __name__ == '__main__':
    build(Path(sys.argv[1]))
