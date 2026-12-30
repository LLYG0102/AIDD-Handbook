"""Build offline cartoon traces for the experimental coordinates in pockets.json.gz.

Run python3 src/protein_traces.py PATH_TO_PDB_CACHE after rebuilding the pockets.
Use the PDB asymmetric unit as deposited, first model only, with no symmetry
copies, gap filling or coordinate transforms. Fixed-column record definitions:
https://www.wwpdb.org/documentation/file-format-content/format33/sect5.html
https://www.wwpdb.org/documentation/file-format-content/format33/sect9.html
"""
import argparse
import gzip
import io
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

BASE = Path(__file__).resolve().parent
AMINO = set("ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER "
            "THR TRP TYR VAL SEC PYL ASX GLX UNK".split())
BACKBONE = {"CA": "C", "C": "C", "O": "O", "N": "N"}


def connected(previous, current):
    """Require both a plausible Cα separation and an observed peptide link."""
    if "C" not in previous or "N" not in current:
        return False
    return (2.6 <= math.dist(previous["CA"], current["CA"]) <= 4.3
            and 0.95 <= math.dist(previous["C"], current["N"]) <= 1.9)


def trace(cache, pid):
    residues = {}
    modified = set()
    seqres = defaultdict(set)
    annotations = []
    block = 0
    with gzip.open(cache / (pid + ".pdb.gz"), "rt", encoding="ascii", errors="replace") as file:
        for line in file:
            tag = line[:6].strip()
            if tag == "ENDMDL":
                break
            if tag == "TER":
                block += 1
            elif tag == "SEQRES":
                seqres[line[11]].update(line[19:].split())
            elif tag == "MODRES" and line[24:27].strip() in AMINO:
                modified.add((line[16], line[18:23].strip(), line[12:15].strip()))
            elif tag in ("HELIX", "SHEET"):
                if tag == "HELIX":
                    start = line[19], line[21:26].strip()
                    end_chain = line[31]
                else:
                    start = line[21], line[22:27].strip()
                    end_chain = line[32]
                annotations.append(("H" if tag == "HELIX" else "E",
                                    start, (end_chain, line[33:38].strip())))
            elif tag in ("ATOM", "HETATM") and line[16] in " A1":
                # The same alternate locations as pockets.py. Element checks
                # exclude calcium ions and SEQRES/MODRES exclude free ligands.
                atom = line[12:16].strip()
                if atom not in BACKBONE or BACKBONE[atom] != line[76:78].strip():
                    continue
                chain, number, name = line[21], line[22:27].strip(), line[17:20].strip()
                if not ((tag == "ATOM" and name in AMINO)
                        or (chain, number, name) in modified
                        or (name not in AMINO and name in seqres[chain])):
                    continue
                key = (block, chain, number, name)
                atoms = residues.setdefault(key, {})
                if atom in atoms:
                    raise ValueError(f"{pid} ambiguous backbone atom {key} {atom}")
                atoms[atom] = tuple(float(line[i:i+8]) for i in (30, 38, 46))

    # Apply ranges in deposition order, retaining insertion codes, negative
    # residue numbers and author renumbering. Do not infer SS from sequence.
    # The last record wins at shared helix/strand endpoints.
    order = {(c, n): i for i, (_, c, n, _) in enumerate(residues)}
    if len(order) != len(residues):
        raise ValueError(f"{pid} repeated chain and residue identifier")
    secondary = ["C"] * len(residues)
    for kind, start, end in annotations:
        if start[0] != end[0] or start not in order or end not in order or order[start] > order[end]:
            raise ValueError(f"{pid} unresolved {kind} range {start} to {end}")
        for i in range(order[start], order[end] + 1):
            secondary[i] = kind

    segments = []
    prev = None
    for i, ((block, chain, number, name), atoms) in enumerate(residues.items()):
        if "CA" not in atoms:
            prev = None
            continue
        if not prev or prev[:2] != (block, chain) or not connected(prev[2], atoms):
            segments.append([chain.strip(), []])
        oxygen = atoms.get("O", (None, None, None))
        segments[-1][1].append([*atoms["CA"], *oxygen, secondary[i], number, name])
        prev = block, chain, atoms
    if not segments:
        raise ValueError(f"{pid} no protein trace")
    return segments


def check_alignment(pid, segments, pockets):
    """Check shared Cα coordinates directly against each ligand's pocket."""
    anchors = {(chain, row[8] + row[7]): tuple(row[:3])
               for chain, rows in segments for row in rows}
    for model in pockets:
        matched = 0
        for label, chain, aa, _, start, size, *_ in model["residues"]:
            if not aa:
                continue
            ca = anchors.get((chain, label.upper()))
            if ca is None:
                raise ValueError(f"{pid} {chain} {label} is missing from trace")
            if not any(a[0] == 6 and tuple(a[1:4]) == ca for a in model["atoms"][start:start + size]):
                raise ValueError(f"{pid} {chain} {label} pocket and backbone disagree")
            matched += 1
        if not matched:
            raise ValueError(f"{pid} {model['lig']} no common Cα coordinates")


def build(cache):
    raw = json.loads(gzip.decompress((BASE / "pockets.json.gz").read_bytes()))
    models = defaultdict(list)
    for drug in raw.values():
        for model in drug["models"]:
            models[model["pid"]].append(model)
    traces = {}
    sizes = Counter()
    for pid in sorted(models):
        segments = trace(cache, pid)
        check_alignment(pid, segments, models[pid])
        traces[pid] = segments
        sizes[pid] = sum(len(rows) for _, rows in segments)
    blob = json.dumps(traces, separators=(",", ":"), allow_nan=False).encode("utf-8")
    compressed = io.BytesIO()
    with gzip.GzipFile(fileobj=compressed, mode="wb", mtime=0) as stream:
        stream.write(blob)
    (BASE / "protein_traces.json.gz").write_bytes(compressed.getvalue())
    print(f"{sum(map(len, models.values()))} pockets. {len(traces)} PDB entries. "
          f"{sum(sizes.values())} Cα atoms. Largest entry {sizes.most_common(1)}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="Directory with matching PDB_ID.pdb.gz files")
    build(parser.parse_args().cache)
