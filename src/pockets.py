"""Extract representative ligand environments from downloaded PDB coordinate files.
Source files are the RCSB archive; exact.json maps drug name -> CCD -> PDBe entries.
A nearest-heavy-atom distance describes geometry only, never a bond classification.
"""
import sys, gzip, json, re, math, itertools
from pathlib import Path
from rdkit import Chem
from collections import defaultdict
base=Path(__file__).resolve().parent
AA=dict(zip('ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL'.split(),'ARNDCQEGHILKMFPSTWYV'))
table=Chem.GetPeriodicTable()
def pocket(folder,pid,lig,expected,ccd):
    f=folder/(pid+'.pdb.gz')
    if not f.exists():return
    lines=gzip.decompress(f.read_bytes()).decode('ascii','replace').split('\nENDMDL')[0].splitlines()
    title=' '.join(l[10:80].strip() for l in lines if l.startswith('TITLE ')).strip()
    res=next((m[1] for l in lines if (m:=re.match(r'REMARK   2 RESOLUTION\.\s+([0-9.]+) ANGSTROMS',l))),None)
    if not title or not res:return
    method=' '.join(l[10:80].strip() for l in lines if l.startswith('EXPDTA')).strip()
    source=' '.join(l[10:80].strip() for l in lines if l.startswith('SOURCE'))
    organisms=', '.join(dict.fromkeys(m.strip().title() for m in re.findall('ORGANISM_SCIENTIFIC: ([^;]+);',source)))
    protein=defaultdict(list);ligands=defaultdict(list)
    for ln in lines:
        if not ln.startswith(('ATOM  ','HETATM')) or ln[16] not in ' A1' or ln[76:78].strip() in ('H','D',''):continue
        name=ln[17:20].strip()
        if name!=lig and name not in AA and name!='ZN':continue
        row=[table.GetAtomicNumber(ln[76:78].strip().title()),*[float(ln[i:i+8]) for i in (30,38,46)],0]
        key=(name,ln[21:22].strip(),ln[22:27].strip())
        if name==lig:ligands[key].append((ln[12:16].strip(),row))
        else:protein[key].append(row)
    if not ligands:return
    key,pairs=max(ligands.items(),key=lambda e:len(e[1]))
    drug=[a for _,a in pairs]
    ids={name:i for i,(name,_) in enumerate(pairs)}
    if sorted(a[0] for a in drug)!=expected:return
    def distance(a,b):return math.dist(a[1:4],b[1:4])
    near=[]
    for k,atoms in protein.items():
        d,u,v=min((distance(a,b),i,j) for i,a in enumerate(drug) for j,b in enumerate(atoms))
        if d<=4.2:near.append((d,k,atoms,u,v))
    near.sort()
    if len(near)<2:return
    def bonds(atoms,start):
        for (i,a),(j,b) in itertools.combinations(enumerate(atoms),2):
            if (30 not in [a[0],b[0]] and .7<distance(a,b)<table.GetRcovalent(a[0])+table.GetRcovalent(b[0])+.28):
                yield [start+i,start+j,1]
    # Preserve the coordinate atom ordering. The 3D sticks show connectivity, not bond multiplicity.
    edges=[]
    for bond in ccd.get('chem_comp_bond',[]):
        i,j=[ids.get(bond['atom_id_'+n]) for n in '12']
        if i is None or j is None:continue
        if not .7<distance(drug[i],drug[j])<2.5:return
        edges.append([i,j,1])
    seen={0}
    for _ in range(len(drug)):
        before=len(seen)
        for i,j,_ in edges:
            if i in seen or j in seen:seen.update([i,j])
        if len(seen)==before:break
    if len(seen)!=len(drug):return
    allAtoms=list(drug); residues=[]
    for d,(name,chain,num),atoms,u,v in near:
        ix=len(allAtoms)
        edges.extend(bonds(atoms,ix))
        allAtoms.extend(atoms)
        residues.append([name.title()+num,chain,AA.get(name,''),round(d,2),ix,len(atoms),u,ix+v])
    return dict(pid=pid,lig=lig,chain=key[1],num=key[2],title=title,organisms=organisms,method=method,res=res,atoms=allAtoms,bonds=edges,ligandCount=len(drug),residues=residues)
def build(folder):
    drugs=json.loads((base/'atlas_structures.json').read_text())
    exact=json.loads((folder/'exact.json').read_text())
    db={}
    priority='2HYY 1IEP 1T46 4G0C 4PH9 2ITY 1M17 4ZAU 3CS9 2GQG 3POZ 1HWK 1HWL 1HWR 3LN1 4FIM 4KOU 4KOV 1NX9 3IAZ 2QQT 1TGM 4GCP 4WKQ 2QYY 2RKI 3NXU 7K3T 4S1Y 2H4Z 3PP0 4ASD 1XKK 5P9J 4DLI 3G0G 5SYC 5V5Z 3W2S 1UWH 4U5J 1UDT'.split()
    for n,ligands in exact.items():
        if n not in drugs:continue
        r=drugs[n];mol=Chem.MolFromSmiles(r['smiles'])
        expected=sorted(a.GetAtomicNum() for a in mol.GetAtoms() if a.GetAtomicNum()>1)
        matches={};models=[]
        for lig,ids in ligands.items():
            ccd=json.loads((folder/('lig-'+lig+'.json')).read_text())
            assert ccd['rcsb_chem_comp_descriptor']['InChIKey']==r['inchikey']
            ids=list(dict.fromkeys([p for p in priority if p in ids]+ids))
            matches[lig]=ids
            for pid in ids:
                obj=pocket(folder,pid,lig,expected,ccd)
                if obj:models.append(obj)
                if len(models)>=3:break
        db[r['key']]={'hits':matches,'models':models}
        if models:print(n,','.join(o['pid'] for o in models))
    print('CCD links',len(db),'drugs with pockets',sum(bool(v['models']) for v in db.values()),'models',sum(len(v['models']) for v in db.values()))
    (base/'pockets.json.gz').write_bytes(gzip.compress(json.dumps(db,separators=(',',':')).encode(),mtime=0))
if __name__=='__main__':build(Path(sys.argv[1]))
