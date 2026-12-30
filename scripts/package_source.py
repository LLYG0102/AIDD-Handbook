"""Build the reviewed source tree only. No Git history, binaries or local paths."""
import hashlib
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "scripts" / "source-files.txt"
PREFIX = "AIDD-Handbook-Public"


def read_sources():
    files = MANIFEST.read_text(encoding="utf-8").splitlines()
    if len(files) != len(set(files)):
        raise ValueError("Duplicate paths in source-files.txt")
    sources = {}
    for name in sorted(files):
        path = ROOT / name
        if (not name or not path.is_file() or path.resolve() != path
                or not path.is_relative_to(ROOT) or ".." in path.parts
                or path.relative_to(ROOT).as_posix() != name):
            raise ValueError(f"Invalid source path: {name!r}")
        sources[name] = path.read_bytes()
    for name, data in sources.items():
        if not name.endswith(".md"):
            continue
        for link in re.findall(r"\]\(([^)]+)\)", data.decode("utf-8")):
            if link.startswith(("https://", "http://", "#", "mailto:")):
                continue
            target = (ROOT / name).parent / link.split("#")[0]
            if target.resolve().relative_to(ROOT).as_posix() not in sources:
                raise ValueError(f"Missing file from {name}: {link}")
    return sources


def main():
    sources = read_sources()
    version = sources["VERSION"].decode("ascii").strip()
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Invalid release version")
    out = ROOT / "dist"
    out.mkdir(exist_ok=True)
    archive = out / f"{PREFIX}-{version}-source.zip"
    with ZipFile(archive, "w") as z:
        for name, data in sources.items():
            # Fixed ZIP timestamps, ordering and modes avoid leaking local metadata.
            entry = ZipInfo(f"{PREFIX}/{name}")
            entry.create_system = 3
            entry.external_attr = (0o100755 if name == "build.sh" else 0o100644) << 16
            z.writestr(entry, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(archive) as z:
        if problem := z.testzip():
            raise ValueError(f"CRC failure: {problem}")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    checksum = f"{digest}  {archive.name}\n"
    archive.with_suffix(".zip.sha256").write_text(checksum, encoding="ascii")
    print(f"{len(sources)} files in {archive.name}")
    print(checksum, end="")


if __name__ == "__main__":
    main()
