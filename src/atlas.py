"""Compile offline study cards. No API calls are made at runtime or during builds."""
import csv,json,re,collections
from pathlib import Path
from rdkit import Chem, rdBase
from rdkit.Chem import Crippen, Descriptors, rdDepictor, rdMolDescriptors as rdmd
from rdkit.Chem.Draw import rdMolDraw2D as Draw
from handbook import build_handbook
from hotspots import decorate, RESIDUES
from models import _SMALL
from atlas_models import get_cache, sources

base=Path(__file__).resolve().parent
aliases={'acetaminophen': '扑热息痛 paracetamol APAP',
 'acetylcysteine': 'NAC N-acetylcysteine N-乙酰半胱氨酸',
 'aclidinium': '阿地溴铵 aclidinium bromide',
 'acyclovir': 'aciclovir',
 'almonertinib': 'aumolertinib',
 'asciminib': '阿西米尼 Scemblix',
 'aspirin': '乙酰水杨酸 阿司匹林 ASA acetylsalicylic acid',
 'benzylpenicillin': '苄青霉素 青霉素G 青霉素 G penicillin G',
 'caffeine': '咖啡碱',
 'cefradine': 'cephradine',
 'cephalexin': 'cefalexin',
 'cephalothin': 'cefalotin',
 'emtricitabine': 'FTC',
 'ethinylestradiol': 'ethinyl estradiol',
 'fluconazole': '氟康唑',
 'fluorouracil': '5-FU 5-fluorouracil 5-氟尿嘧啶',
 'glibenclamide': 'glyburide',
 'hydrocortisone': 'cortisol 皮质醇',
 'ibuprofen': '右布洛芬 dexibuprofen (S)-ibuprofen',
 'isoniazid': 'INH',
 'kanamycin a': '卡那霉素 kanamycin',
 'lazertinib': '拉泽替尼',
 'levothyroxine': 'thyroxine T4',
 'mesalamine': 'mesalazine 美沙拉嗪 5-ASA',
 'metformin': '二甲双胍',
 'methimazole': 'thiamazole',
 'methotrexate': 'MTX',
 'norethisterone': 'norethindrone',
 'omeprazole': '奥美拉唑',
 'pazopanib': '培哚帕尼',
 'phenoxymethylpenicillin': '青霉素 V penicillin V',
 'pirtobrutinib': '匹妥布替尼',
 'ponatinib': '普纳替尼',
 'rifampicin': 'rifampin',
 'salbutamol': 'albuterol',
 'sulfamethoxazole': 'SMX 磺胺甲恶唑',
 'torsemide': 'torasemide',
 'trimethoprim': 'TMP',
 'ursodeoxycholic acid': 'ursodiol UDCA',
 'valacyclovir': 'valaciclovir',
 'valproic acid': 'VPA',
 'zidovudine': 'AZT'}
def rows(name):
    return list(csv.reader((base/name).read_text().splitlines(),delimiter='\t'))
def metrics(m):
    return [rdmd.CalcMolFormula(m),f'{Descriptors.MolWt(m):.2f}',f'{Crippen.MolLogP(m):.2f}',f'{rdmd.CalcTPSA(m):.1f}',rdmd.CalcNumHBD(m),rdmd.CalcNumHBA(m)]
def svg(m,match,small=False,aligned=False):
    # Omit the RDKit white canvas. Preserve element colours on dark backgrounds.
    m=Chem.Mol(m)
    if not aligned:
        rdDepictor.Compute2DCoords(m)
        rdDepictor.NormalizeDepiction(m,canonicalize=1)
    w,h=(330,202) if small else (452,246)
    dr=Draw.MolDraw2DSVG(w,h)
    o=dr.drawOptions();o.clearBackground=False;o.padding=.076;o.bondLineWidth=2.45
    o.maxFontSize=34;o.minFontSize=9;o.addStereoAnnotation=False
    o.updateAtomPalette({6:(0,0,0),7:(0,0,1),8:(1,0,0),9:(0,1,0),17:(0,1,0),16:(1,1,0),15:(1,1,0),35:(1,0,.5),53:(.5,0,1)})
    dr.DrawMolecule(m);dr.FinishDrawing()
    out=dr.GetDrawingText().split('<!-- END OF HEADER -->')[-1].split('</svg>')[0]
    out=re.sub(r" class='[^']*'","",out)
    out=re.sub(r'\s+',' ',out)
    for style in ['fill-rule:evenodd;','stroke-linecap:butt;','stroke-linejoin:miter;','stroke-opacity:1','fill-opacity:1;']:
        out=out.replace(style,'')
    for src,dest in {'#000000':'currentColor','#FF0000':'var(--o)','#0000FF':'var(--n)','#00FF00':'var(--halogen)','#FFFF00':'var(--s)','#FF007F':'var(--o)','#7F00FF':'var(--purple)'}.items():
        out=out.replace(src,dest)
    pts=[dr.GetDrawCoords(i) for i in range(m.GetNumAtoms())]
    b=m.GetBondWithIdx(0)
    chord=(pts[b.GetBeginAtomIdx()]-pts[b.GetEndAtomIdx()]).Length()
    radius=max(6,min(21,chord*.36))
    glow=[]
    for key,hits in match.items():
        atoms={i for hit in hits for i in hit}
        d=''
        for i in sorted(atoms):
            p=pts[i];d+=f'M{p.x:.1f},{p.y:.1f}h.01'
        for b in m.GetBonds():
            i,j=b.GetBeginAtomIdx(),b.GetEndAtomIdx()
            if i in atoms and j in atoms and any(i in hit and j in hit for hit in hits):
                p,q=pts[i],pts[j];d+=f'M{p.x:.1f},{p.y:.1f}L{q.x:.1f},{q.y:.1f}'
        glow.append(f"<path data-glow='{key}' d='{d}' stroke-width='{2*radius:.1f}'/>")
    return f"<svg xmlns='http://www.w3.org/2000/svg' aria-hidden='true' viewBox='0 0 {w} {h}' stroke-linejoin='round'>"+''.join(glow)+out+'</svg>'
def add_atlas(data):
    data['ver']=rdBase.rdkitVersion
    book=data['handbook']=build_handbook()
    atlas=data['atlas']={}
    matches=data['groupsByResidue']={}
    cache=get_cache()
    assert set(cache)==set(sources().values()), "Regenerate the model cache with src/atlas_models.py"
    decorate(data['svg'])
    for k in RESIDUES:
        targets=list(dict.fromkeys(re.findall("data-group='([^']+)'",data['svg'][k])))
        assert targets and set(targets)<=book.keys()
        matches[k]=targets
    patterns={k:Chem.MolFromSmarts(g['smarts']) for k,g in book.items()}
    def render(key,m,smiles,found,small):
        data['svg'][key]=svg(m,found,small)
        data['info'][key]=metrics(m)
        if key in _SMALL:
            assert Chem.MolToInchiKey(m)==Chem.MolToInchiKey(Chem.MolFromSmiles(_SMALL[key])),key
        else:
            data['models'][key]=cache[smiles]
    for key,g in book.items():
        m=Chem.MolFromSmiles(g['smiles'])
        hits=m.GetSubstructMatches(patterns[key])
        assert hits
        render(key,m,g['smiles'],{key:hits},True)
        g['examples']=[]
    structures=json.loads((base/'atlas_structures.json').read_text())
    names=rows('drug_names.tsv')
    family_rows=rows('drug_families.tsv')
    families=dict(family_rows)
    assert len(names)==len(family_rows)==len(families)==len(structures)
    assert len({cn for name,cn,cat in names})==len(names),'Duplicate Chinese drug name'
    assert {name for name,cn,cat in names}==structures.keys()==families.keys()
    assert all(f.strip() for f in families.values())
    counts=collections.Counter()
    for name,cn,cat in names:
        r=structures[name];s=r['smiles'];key=r['key']
        assert re.fullmatch(r'(CCD:[0-9A-Z]{1,5}|CHEBI:[1-9][0-9]*)',r['source']), name
        assert cn.strip() and cat.strip() and key not in atlas,name
        m=Chem.MolFromSmiles(s)
        assert m and Chem.MolToInchiKey(m)==r['inchikey'] and rdmd.CalcMolFormula(m)==r['formula'],name
        found={gid:hits for gid,q in patterns.items() if (hits:=m.GetSubstructMatches(q))}
        assert found, (name,'no handbook group')
        render(key,m,s,found,False)
        # 2D and 3D depict the same stereoisomer as the original crystallographic example.
        if key=='ibu':cn='(S)-布洛芬'
        atlas[key]=dict(cn=cn,en=name.title(),category=cat,family=families[name],source=r['source'],sourceStatus=r.get('status',''),cid=r['cid'],smiles=s,inchikey=r['inchikey'],
                        aliases=aliases.get(name,''),groups=list(found),unspecified=any(tag=='?' for _,tag in Chem.FindMolChiralCenters(m,includeUnassigned=True)))
        # CID 9852981 includes the phosphate prodrug. Retain the ingredient index key.
        if key=='rx9852981':
            atlas[key].update(cn='头孢洛林酯',en='Ceftaroline fosamil',aliases='头孢洛林 ceftaroline',lookupName=name)
        for gid in found:book[gid]['examples'].append(key)
        counts[cat]+=1
    assert len({v['inchikey'] for v in atlas.values()})==len(atlas)==len(structures)
    assert len({v['cid'] for v in atlas.values()})==len(atlas)
    assert len(counts)==15
    assert all(g['examples'] for g in book.values()),[g['cn'] for g in book.values() if not g['examples']]
    assert set(data['svg'])==set(data['models'])
    print('Checked',len(book),'group cards and',len(atlas),'drugs.',sum(len(g['examples']) for g in book.values()),'group–drug pairs.')
