"""Build reproducible 3D reference models using only local SMILES (one-time cache)."""
import json, gzip, csv
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from rdkit import Chem
from models import _model, _SMALL
from handbook import build_handbook

base=Path(__file__).resolve().parent
cache=base/'atlas_models.json.gz'
def sources():
    library=build_handbook()
    records={k:g['smiles'] for k,g in library.items() if k not in _SMALL}
    structures=json.loads((base/'atlas_structures.json').read_text())
    for n,cn,c in csv.reader((base/'drug_names.tsv').read_text().splitlines(),delimiter='\t'):
        if n in structures:
            r=structures[n]
            if r['key'] not in _SMALL: records[r['key']]=r['smiles']
    return records

def model(pair):
    key,smiles=pair
    # Run separately from the built-in 77-model reference set.
    _SMALL[key]=smiles
    data=_model(key)
    assert all(a[0] in (1,6,7,8,9,15,16,17,35,53) for a in data['atoms'])
    # Re-read handedness from the exported coordinates and check every assigned center.
    m=Chem.AddHs(Chem.MolFromSmiles(smiles))
    conf=Chem.Conformer(m.GetNumAtoms())
    for i,(num,x,y,z,_) in enumerate(data['atoms']):
        assert num==m.GetAtomWithIdx(i).GetAtomicNum()
        conf.SetAtomPosition(i,(x,y,z))
    m.AddConformer(conf)
    orig=[a.GetChiralTag() for a in m.GetAtoms()]
    Chem.AssignStereochemistryFrom3D(m,replaceExistingTags=True)
    for i,ch in enumerate(orig):
        assert ch==Chem.ChiralType.CHI_UNSPECIFIED or ch==m.GetAtomWithIdx(i).GetChiralTag(), (key,i)
    return smiles,data

def get_cache():
    return json.loads(gzip.decompress(cache.read_bytes())) if cache.exists() else {}

def update():
    entries=sources()
    stored=get_cache()
    tasks=[(k,v) for k,v in entries.items() if v not in stored]
    print('Building',len(tasks),'out of',len(entries),flush=True)
    def save():
        temp=cache.with_suffix('.tmp')
        temp.write_bytes(gzip.compress(json.dumps(stored,sort_keys=True,separators=(',',':')).encode(),mtime=0))
        temp.replace(cache)
    with ProcessPoolExecutor(max_workers=3) as pool:
        lookup={pool.submit(model,t):t for t in tasks}
        for i,f in enumerate(as_completed(lookup),1):
            try:
                sm,data=f.result()
                stored[sm]=data
            except Exception as exc:
                print('Failed:',lookup[f],repr(exc),flush=True)
            if i%40==0:
                save()
                print('Built',i,flush=True)
    if all(s in stored for s in entries.values()):stored={s:stored[s] for s in entries.values()}
    save()
    print('Missing:',[k for k,s in entries.items() if s not in stored])
if __name__=='__main__': update()
