"""Compile local molecular assets. The app needs neither Python nor a network at runtime."""
import json, gzip
import os
import re
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree
from residues import build_residues
from atlas import add_atlas, metrics, svg as draw_svg
from models import build_models, free_molecule, _NONSTANDARD, _SMALL, _peptide
from extra_draw import build_extra_drawings, _extra, KEYS
from link_draw import build_link_drawings, SMILES as LINKS
from rdkit import Chem
from rdkit.Chem import Descriptors, rdMolDescriptors

base=Path(__file__).resolve().parent

def add_pinyin(atlas):
    # Convert each Han character once with the Swift toolchain used for the app.
    # Keep Latin suffixes (青霉素G), but index (S)-布洛芬 under 布洛芬.
    names = [re.sub(r'^\([rs]\)-', '', drug['cn'].lower()) for drug in atlas.values()]
    tokens = [re.findall(r'[a-z0-9]+|[\u3400-\u9fff]', name) for name in names]
    han = sorted({t for parts in tokens for t in parts if not t.isascii()})
    swift = """
    import Foundation
    while let c = readLine() {
        print(c.applyingTransform(.mandarinToLatin, reverse: false)!
               .applyingTransform(.stripDiacritics, reverse: false)!)
    }
    """
    cache = os.environ.get('SWIFT_MODULE_CACHE_PATH', base.parent/'build'/'SwiftCache')
    result = subprocess.run(['swift', '-module-cache-path', cache, '-e', swift],
                            input='\n'.join(han), stdout=subprocess.PIPE,
                            encoding='utf-8', check=True)
    syllables = dict(zip(han, result.stdout.splitlines(), strict=True))
    # Pharmaceutical readings and the keyboard spelling of ü.
    syllables.update({'地':'di', '咯':'luo', '拓':'tuo', '氯':'lv', '律':'lv'})
    for drug, parts in zip(atlas.values(), tokens, strict=True):
        words = [syllables.get(t, t) for t in parts]
        assert words and all(re.fullmatch('[a-z0-9]+', w) for w in words), drug['cn']
        drug.update(pinyin=''.join(words), initials=''.join(w[0] for w in words))

# Generate the six pairs of motif examples and three reference ligands from
# the same connection tables used for the conformers. No external SVG cache.
data={'svg':{}, 'info':{}}
for key, smiles in _SMALL.items():
    molecule=Chem.MolFromSmiles(smiles)
    data['svg'][key]=draw_svg(molecule, {}, small=True)
    data['info'][key]=metrics(molecule)
data['svg'].update(build_residues())
data['svg'].update(build_extra_drawings())
data['svg'].update(build_link_drawings())
data['models']=build_models()
assert data['svg'].keys()==data['models'].keys() and len(data['svg'])==77
free={key:free_molecule(key) for key in [*'DEHKRSTCNQGAVLIPMFYW', *_NONSTANDARD]}
# Check the separately drawn 2D stereochemistry against the 3D model input.
for key in [*KEYS,*LINKS]:
    capped, ids, ends = _peptide(key)
    residue = Chem.RWMol(capped)
    for i in ends:
        residue.ReplaceAtom(i,Chem.Atom(0))
    for i in sorted(set(range(capped.GetNumAtoms())) - set(ids.values()) - set(ends),reverse=True):
        residue.RemoveAtom(i)
    Chem.SanitizeMol(residue)
    drawn = Chem.MolFromSmiles(LINKS[key]) if key in LINKS else Chem.RemoveHs(_extra(key)[0])
    assert Chem.MolToSmiles(residue)==Chem.MolToSmiles(drawn), key
data['free']={k:{'formula':rdMolDescriptors.CalcMolFormula(m),'mass':f'{Descriptors.MolWt(m):.2f}'} for k,m in free.items()}
assert len(data['free'])==55
add_atlas(data)
add_pinyin(data['atlas'])
for item in ['scaffolds','pockets','contacts']:
    data[item]=json.loads(gzip.decompress((base/(item+'.json.gz')).read_bytes()))
assert set(data['pockets'])<=data['atlas'].keys()
for item in data['scaffolds']:
    assert set(item['images'])<=data['atlas'].keys()
    for svg in item['images'].values():ElementTree.fromstring(svg)
for key,svg in data['svg'].items():
    ElementTree.fromstring(svg)
out=Path(sys.argv[1])
out.write_text("const chemistry="+json.dumps(data,ensure_ascii=False,separators=(',',':'))+";\n")
print('Built',len(data['svg']),'2D/3D structures.')
