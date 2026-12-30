#!/bin/bash
# Local Apple Silicon build. No network access or developer credentials required.
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd -P)"
cd "$root"
python="${PYTHON:-python3}"
version="$(cat VERSION)"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid VERSION" >&2; exit 1; }
[[ "$(uname -s)-$(uname -m)" == Darwin-arm64 ]] || {
    echo "Use a native Apple Silicon Mac running macOS 15 or later." >&2
    exit 1
}
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != --qa ) ]]; then
    echo "Usage: bash build.sh [--qa]" >&2
    exit 2
fi
"$python" -c 'import rdkit.Chem, numpy, PIL, sys; sys.exit(0 if __debug__ else "Build requires Python checks enabled")'
out="$root/build"
name=AIDDHandbook
bundle=local.aiddhandbook.publicpreview
flags=(-swift-version 5 -target arm64-apple-macosx15.0 -module-cache-path "$out/SwiftCache")
if [[ "${1:-}" == --qa ]]; then
    out="$out/qa"
    name=AIDDHandbookQA
    bundle=local.aiddhandbook.publicpreview.qa
    flags+=(-DQA)
fi
app="$out/$name.app"
mkdir -p "$out"
if [[ -L "$app" || ( -e "$app" && "$(plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist" 2>/dev/null || true)" != "$bundle" ) ]]; then
    echo "Refusing to replace unrelated application at $app" >&2
    exit 1
fi
# Stage off the Desktop so Finder and cloud file providers cannot tag the
# bundle with extended attributes while codesign is reading it.
work="$(mktemp -d "${TMPDIR:-/tmp}/AIDDHandbook.XXXXXX")"
trap 'rm -rf -- "$work"' EXIT
scratch="$work/$name.app"
resources="$scratch/Contents/Resources"
mkdir -p "$scratch/Contents/MacOS" "$resources"
export COPYFILE_DISABLE=1
cd "$root/src"
cp -X index.html AIDDHandbook.icns desk.css desk.js drugIndex.css drugIndex.js browse.js browse.css themes.css \
    library.js detail.js compare.js ribbon.js complexView.js pocket.js ball.js indications.js clinical.js explore.js \
    rxDetail.js rxCompare.js atlas.css topicNotes.js rxTaxonomy.js lineage.js \
    lineage.css directory.js directory.css "$resources/"
cp -X "$root/LICENSE" "$root/src/structure_sources.json" "$resources/"
cp -X "$root/DATA_SOURCES.md" "$root/THIRD_PARTY_NOTICES.md" "$resources/"
mkdir -p "$resources/docs"
cp -X "$root/docs/chemistry-sources.md" "$root/docs/structure-data.md" "$resources/docs/"
"$python" -B prepare.py "$resources/chemistry.js"
"$python" -B complex_assets.py "$resources/traces"
cat > "$scratch/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>AIDD 手册</string>
<key>CFBundleDisplayName</key><string>AIDD 手册</string>
<key>CFBundleIdentifier</key><string>$bundle</string>
<key>CFBundleExecutable</key><string>AIDDHandbook</string>
<key>CFBundleIconFile</key><string>AIDDHandbook.icns</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>$version</string>
<key>CFBundleVersion</key><string>19</string>
<key>LSMinimumSystemVersion</key><string>15.0</string>
<key>CFBundleDevelopmentRegion</key><string>zh_CN</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSPrincipalClass</key><string>NSApplication</string>
</dict></plist>
PLIST
swiftc "${flags[@]}" main.swift themes.swift check.swift -o "$scratch/Contents/MacOS/AIDDHandbook"
plutil -lint "$scratch/Contents/Info.plist"
codesign --force --sign - "$scratch"
codesign --verify --strict --verbose "$scratch"
# Copy only the freshly signed contents. Keep the previous build on failure.
stage="$(mktemp -d "$out/.stage.XXXXXX")"
ditto --noextattr --norsrc "$scratch" "$stage/$name.app"
# File providers may attach FinderInfo to the destination after the strict
# check above. Verify the signature and resource seal again after copying.
codesign --verify --verbose "$stage/$name.app"
if [[ -e "$app" ]]; then mv "$app" "$stage/previous.app"; fi
if ! mv "$stage/$name.app" "$app"; then
    if [[ -d "$stage/previous.app" ]]; then mv "$stage/previous.app" "$app"; fi
    exit 1
fi
rm -rf -- "$stage"
echo "$app"
