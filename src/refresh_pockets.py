"""Optional maintainer tool. Download public PDB indexes/coordinates into a separate cache.
The application and its normal build never run this downloader.
"""
import concurrent.futures
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from pockets import base

def download(folder, name, url, limit=5000000):
    path=folder/name
    if path.is_file():
        return path.read_bytes()
    try:
        with urlopen(url,timeout=18) as response:
            data=response.read(limit+1)
        if len(data)>limit:
            raise ValueError('size limit')
        if name.endswith('.json'):
            json.loads(data)
        elif not data.startswith(b'\x1f\x8b'):
            raise ValueError('not gzip')
        path.write_bytes(data)
        return data
    except (ValueError,OSError) as exc:
        print('Unavailable',name,exc)
        return b'{}'

def refresh(folder):
    folder.mkdir(parents=True,exist_ok=True)
    drugs=json.loads((base/'atlas_structures.json').read_text())
    names={r['inchikey']:name for name,r in drugs.items()}
    def search(keys):
        query={'query':{'type':'terminal','service':'text_chem','parameters':{
            'attribute':'rcsb_chem_comp_descriptor.InChIKey','operator':'in','value':keys}},
            'return_type':'mol_definition','request_options':{'return_all_hits':True}}
        uri='https://search.rcsb.org/rcsbsearch/v2/query?'+urlencode({'json':json.dumps(query,separators=(',',':'))})
        response=json.loads(download(folder,'_'.join([keys[0],keys[-1],str(len(keys))])+'.json',uri))
        return [item['identifier'] for item in response.get('result_set',[])]
    def match(lig):
        if not re.fullmatch('[0-9A-Z]{1,5}',lig):return
        data=json.loads(download(folder,'lig-'+lig+'.json','https://data.rcsb.org/rest/v1/core/chemcomp/'+lig))
        key=data.get('rcsb_chem_comp_descriptor',{}).get('InChIKey')
        if key not in names:return
        index=json.loads(download(folder,lig+'-entries.json','https://www.ebi.ac.uk/pdbe/api/pdb/compound/in_pdb/'+lig))
        ids=[item['pdb_id'].upper() for item in index.get(lig,[]) if item['ligand_type']=='b']
        if ids:return names[key],lig,ids
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        keys=list(names)
        batches=[keys[i:i+32] for i in range(0,len(keys),32)]
        ligs=sum(pool.map(search,batches),[])
        exact={}
        for result in pool.map(match,sorted(set(ligs))):
            if result:
                name,lig,ids=result
                exact.setdefault(name,{})[lig]=ids
        if not exact:raise RuntimeError('No exact hits. Check connectivity before rebuilding.')
        (folder/'exact.json').write_text(json.dumps(exact))
        preferred=set('2HYY 1IEP 1T46 4G0C 4PH9 2ITY 1M17 4ZAU 3CS9 2GQG 3POZ 1HWK 1HWL 1HWR 3LN1 4FIM 4KOU 4KOV 1NX9 3IAZ 2QQT 1TGM 4GCP 4WKQ 2QYY 2RKI 3NXU 7K3T 4S1Y 2H4Z 3PP0 4ASD 1XKK 5P9J 4DLI 3G0G 5SYC 5V5Z 3W2S 1UWH 4U5J 1UDT'.split())
        ids={p for matches in exact.values() for lig,pids in matches.items() if len(lig)<=3
             for p in pids if (p in preferred or p==pids[0]) and re.fullmatch('[0-9A-Z]{4}',p)}
        def coordinate(pid):
            name=pid+'.pdb.gz'
            download(folder,name,'https://files.rcsb.org/download/'+name,2000000)
        list(pool.map(coordinate,sorted(ids)))
    print('Index ready. Review coverage before running pockets.py',folder)

if __name__=='__main__':
    refresh(Path(sys.argv[1]))
