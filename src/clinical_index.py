"""List unreviewed DailyMed candidates for offline editorial review.
Run python3 clinical_index.py dm_spl_zip_files_meta_data.zip rxnorm_mappings.zip ndctext.zip candidates.json
First two archives are from https://dailymed.nlm.nih.gov/dailymed/spl-resources-all-mapping-files.cfm
The third archive is https://www.accessdata.fda.gov/cder/ndctext.zip
Ingredient matching cannot establish product, route or indication equivalence.
This file is never read by the app. Verify the actual label before drafting a study card.
"""
import argparse
import json
from pathlib import Path
import re
import zipfile

BASE = Path(__file__).resolve().parent
ALIAS = {'salbutamol':'albuterol','glibenclamide':'glyburide','benzylpenicillin':'penicillin g',
         'phenoxymethylpenicillin':'penicillin v','alendronic acid':'alendronate',
         'risedronic acid':'risedronate','ibandronic acid':'ibandronate','adrenaline':'epinephrine',
         'noradrenaline':'norepinephrine','paracetamol':'acetaminophen'}
SALT = re.compile(r' (?:sodium|potassium|calcium|hydrochloride|hcl|hydrobromide|sulfate|tartrate|succinate|fumarate|dihydrochloride|citrate|maleate|besylate|mesylate|tosylate|phosphate|magnesium|bromide|nitrate|disodium|oxalate|acetate|hydrogen sulfate|monohydrate|dihydrate|trihydrate)$')

def records(archive, filename):
    with zipfile.ZipFile(archive) as zf, zf.open(filename) as source:
        next(source)
        for row in source:
            yield row.decode('utf-8',errors='replace').strip().split('|',4)

def compact(value):
    return re.sub('[^A-Z0-9]','',value.upper())

def human_products(ndc):
    # Require matching US human product, sponsor/labeler, active ingredient and dosage form.
    # The NDC document UUID is not a DailyMed Set ID.
    rows={}
    with zipfile.ZipFile(ndc) as zf, zf.open('product.txt') as f:
        next(f)
        for line in f:
            fields=line.decode('cp1252',errors='replace').rstrip('\r\n').split('\t')
            if len(fields)<19 or not fields[2].startswith('HUMAN ') or fields[18]!='N':continue
            if fields[10] not in ('NDA','ANDA','BLA','OTC MONOGRAPH DRUG') or ';' in fields[13]:continue
            agency=compact(fields[12])
            if not agency:continue
            item=(compact(fields[3]),compact(fields[6].split(',')[0]),compact(fields[13]))
            rows.setdefault(agency,set()).add(item)
    return rows

def candidates(meta, rx, ndc, names):
    human=human_products(ndc)
    keys = {}
    for name in names:
        n=name.strip().lower()
        if n and n!='ibuprofen':  # the existing entry depicts S-ibuprofen only
            keys.setdefault(ALIAS.get(n,n),set()).add(n)
    titles={}
    for uid,_,date,ver,title in records(meta,'dm_spl_zip_files_meta_data.txt'):
        if not re.fullmatch(r'[0-9a-f-]{36}',uid,re.I) or re.search(r'VET(ERINARY)?\b|VETERINAR|ANIMAL|CANINE|EQUINE|FELINE|HOMEOPATH|\bAND\b|\bWITH\b|\bKIT\b|\+|[<>]',title,re.I):continue
        mo,da,yr=date.split('/')
        if int(yr)<2020:continue
        product,_,agency=title.partition('[')
        base=compact(product)
        if not any(drug and base.startswith(drug) and form in base and ingredient and ingredient in base
                   for drug,form,ingredient in human.get(compact(agency),())):continue
        titles[(uid.lower(),ver)]=(yr+'-'+mo.zfill(2)+'-'+da.zfill(2),title)
    found={}
    for uid,ver,_,rxname,tty in records(rx,'rxnorm_mappings.txt'):
        uid=uid.lower()
        if tty not in ('SCD','SBD') or (uid,ver) not in titles or ' / ' in rxname:continue
        ingredient = re.split(r' (?=\d)',rxname,maxsplit=1)[0].lower()
        core=SALT.sub('',ingredient)
        if core not in keys:continue
        date,title=titles[(uid,ver)]
        if not re.search(r'(?<![a-z])'+re.escape(core)+r'(?![a-z])',title.partition('[')[0],re.I):continue
        # Retain every matching SPL version, with no default or ranked winner.
        for key in keys[core]:
            found.setdefault(key,set()).add((uid,ver,title,date))
    return {k:[dict(setId=uid,version=ver,title=title,uploadDate=date)
               for uid,ver,title,date in sorted(matches)]
            for k,matches in sorted(found.items())}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('meta_zip','rxnorm_zip','ndc_zip','output_json'):
        parser.add_argument(arg,type=Path)
    args=parser.parse_args()
    target=args.output_json
    if target.suffix.lower()!='.json' or target.exists():
        parser.error('choose a new .json file outside the application')
    names=[line.split('\t')[0] for line in (BASE/'drug_names.tsv').read_text(encoding='utf-8').splitlines()]
    fresh=candidates(args.meta_zip,args.rxnorm_zip,args.ndc_zip,names)
    with target.open('x',encoding='utf-8') as out:
        json.dump({'reviewed':False,'candidates':fresh},out,ensure_ascii=False,indent=2)
        out.write('\n')
    print(f'Unreviewed label candidates for {len(fresh)} ingredients written to {target}')

if __name__=='__main__':
    main()
