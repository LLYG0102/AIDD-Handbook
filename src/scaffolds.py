"""Build offline, common-orientation depictions for related sets of drugs."""
import csv, json, gzip
from collections import defaultdict
from pathlib import Path
from rdkit import Chem, RDLogger
from rdkit.Chem import rdFMCS, rdDepictor
from atlas import svg
base=Path(__file__).resolve().parent

def build():
    atlas=json.loads((base/'atlas_structures.json').read_text())
    families=defaultdict(list)
    molecules={}
    for n,family in csv.reader((base/'drug_families.tsv').read_text().splitlines(),delimiter='\t'):
        m=atlas[n]
        k=m['key']
        molecules[k]=Chem.MolFromSmiles(m['smiles'])
        families[family].append(k)
    drawn=[]
    def cluster(keys):
        if len(keys)<2:return
        ms=[molecules[k] for k in keys]
        core=rdFMCS.FindMCS(ms,timeout=1,ringMatchesRingOnly=True,completeRingsOnly=True,
                            bondCompare=rdFMCS.BondCompare.CompareOrderExact,
                            atomCompare=rdFMCS.AtomCompare.CompareElements)
        if core.numAtoms<6 or core.canceled or core.numAtoms<.23*min(m.GetNumAtoms() for m in ms):return
        q=Chem.MolFromSmarts(core.smartsString)
        ref=Chem.Mol(min(ms,key=lambda mol:mol.GetNumAtoms()))
        rdDepictor.Compute2DCoords(ref)
        refMatch=ref.GetSubstructMatch(q)
        examples={}
        for k in keys:
            mol=Chem.Mol(molecules[k])
            match=mol.GetSubstructMatch(q)
            if not match:continue
            rdDepictor.GenerateDepictionMatching2DStructure(mol,ref,list(zip(refMatch,match)))
            rest=set(range(mol.GetNumAtoms()))-set(match)
            borders=[(b.GetBeginAtomIdx(),b.GetEndAtomIdx()) for b in mol.GetBonds() if (b.GetBeginAtomIdx() in rest or b.GetEndAtomIdx() in rest)]
            examples[k]=svg(mol,{'delta':borders} if rest else {},aligned=True)
        if len(examples)>1:drawn.append({'size':core.numAtoms,'images':examples})
    for family,keys in families.items():
        cluster(keys)
        if len(keys)<3:continue
        # Also provide subseries for heterogeneous families, e.g. different generations of inhibitors.
        from rdkit.Chem import rdFingerprintGenerator
        from rdkit import DataStructs
        gen=rdFingerprintGenerator.GetMorganGenerator(radius=2,fpSize=2048)
        fps={k:gen.GetFingerprint(molecules[k]) for k in keys}
        todo=list(keys)
        while len(todo)>1:
            ref=todo.pop(0)
            similar=[k for k in todo if DataStructs.TanimotoSimilarity(fps[ref],fps[k])>=.32]
            todo=[k for k in todo if k not in similar]
            if len(similar)+1<len(keys):cluster([ref]+similar)
    out=base/'scaffolds.json.gz'
    out.write_bytes(gzip.compress(json.dumps(sorted(drawn,key=lambda s:-s['size']),separators=(',',':')).encode(),mtime=0))
    print('Aligned',len(drawn),'sets covering',len(set(k for g in drawn for k in g['images'])),'drugs')
if __name__=='__main__':build()
