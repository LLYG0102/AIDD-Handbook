# AIDD Handbook

**[Open web app](https://llyg0102.github.io/AIDD-Handbook/app/index.html)** · [Project site](https://llyg0102.github.io/AIDD-Handbook/?lang=en) · [Imatinib binding pocket](https://llyg0102.github.io/AIDD-Handbook/app/index.html#/complex/2HYY?drug=imatinib&pocket=1)

[中文说明](README.md) · [Data sources](DATA_SOURCES.md) · [Notices](THIRD_PARTY_NOTICES.md) · [Contributing](CONTRIBUTING.md)

An offline molecular reference for Apple silicon Macs running macOS 15 or later. The app interface is in Chinese. The project website includes an English view and an interactive rendering of human ABL kinase bound to imatinib (PDB 2HYY, chain A).

![Interactive pocket in the desktop app](site/assets/complex.png)

## Web edition

The reader opens on the standard amino acid table. Select 工作台 in the toolbar to see your history and favorites. Open the online reader on the project website, or extract the complete website ZIP and open `app/index.html` locally. Desktop browsers on Windows can use the reference without a native installer. The source archive needs a [website build](docs/release.md) first. Both editions use the same public dataset.

Use Ctrl or Command + K to try `ymtn`, `EGFR`, `CML`, `2HYY` or `MW < 300`. SMILES search and PNG, SVG and CSV exports run locally. Copy a link to share an entry, a comparison, or a selected contact. Favorites, history and settings stay in the current browser. The reader is in Chinese and designed for desktop screens.

## Explore

- Compare 20 standard and 35 additional amino acid entries. Inspect side-chain pKa and hydropathy. Click a site on a residue to explore one of 50 functional groups and rings.
- Look up 713 molecular structures and browse 73 study topics. Search for imatinib by name, `ymtn` or `2HYY`. Open the original US labeling through DailyMed.
- Inspect 324 local pockets across 318 PDB entries for 300 drugs. Drag to rotate, right-drag to pan, scroll to zoom and double-click to reset. Dashed contacts are geometric candidates. They do not establish bonding or affinity.

## Build the source preview

Install Xcode Command Line Tools and native arm64 Python 3.13. Run the following from the extracted source folder.

```bash
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install --only-binary=:all: -r requirements.txt
bash build.sh
open build/AIDDHandbook.app
```

This local build uses ad hoc signing. No notarized installer or Windows build is included. Internet access is needed for installing dependencies and following external links. The app stores preferences and recent drugs on your Mac.

## Terms

For teaching and research only. Offline information can be outdated, incomplete or inaccurate. Do not use the handbook to make clinical decisions. The US National Library of Medicine (NLM) provides PubChem and DailyMed and does not endorse this project.

The original software is [MIT licensed](LICENSE). Data have separate terms. The wwPDB archive uses CC0 1.0. ChEBI data is from [ChEBI, EMBL-EBI](https://www.ebi.ac.uk/chebi/), release 258, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We selected and normalized molecular structures, drew diagrams and computed descriptors and conformers. Retain all [third-party notices](THIRD_PARTY_NOTICES.md), including the [Biopython license](docs/chemistry-sources.md).
