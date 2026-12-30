"""Audit the distributed structures against local copies of the upstream releases.

Run with "python -B src/verify_sources.py /path/to/upstream". No network access.
The optional downloads and attribution are listed in structure_sources.json.
Archived upstream files are not required for normal builds or app use.
"""
import argparse
import csv
import gzip
import hashlib
import json
from pathlib import Path

from rdkit import Chem
from rdkit.Chem.rdMolDescriptors import CalcMolFormula

BASE = Path(__file__).resolve().parent


def require(test, message):
    if not test:
        raise ValueError(message)


def verified_file(folder, item):
    path = folder / item['filename']
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(block)
    require(digest.hexdigest() == item['sha256'], f'Unexpected release of {path.name}')
    return path


def same_structure(record, raw):
    mol = Chem.MolFromSmiles(raw)
    if not mol:
        return False
    smiles = Chem.MolToSmiles(mol)
    # Do not impose a particular bridgehead amine orientation during 3D embedding.
    # The four specified carbon stereocentres and full Standard InChIKey must match.
    if record['source'] in ('CCD:QDN', 'CCD:QI9'):
        smiles = smiles.replace('[N@@]', 'N')
    return (smiles == record['smiles'] and Chem.MolToInchiKey(mol) == record['inchikey']
            and CalcMolFormula(mol) == record['formula'])


def check_ccd(path, selected):
    # Parse only the one-line descriptor rows used from the pinned CCD snapshot.
    # A change in upstream formatting, including multiline SMILES, fails closed.
    descriptors = {ident: [] for ident in selected}
    keys = {}
    with gzip.open(path, 'rb') as handle:
        for line in handle:
            if b'SMILES' not in line and b'InChIKey' not in line:
                continue
            row = line.split()
            if len(row) < 5:
                continue
            code = row[0].decode('ascii', errors='ignore')
            if code not in selected:
                continue
            if row[1] in (b'SMILES', b'SMILES_CANONICAL'):
                descriptors[code].append(row[-1].strip(b'"').decode())
            elif row[1] == b'InChIKey':
                keys[code] = row[-1].decode()
    for code, record in selected.items():
        require(keys.get(code) == record['inchikey'], f'CCD key mismatch for {code}')
        require(any(same_structure(record, s) for s in descriptors[code]),
                f'CCD structure mismatch for {code}')


def check_chebi(path, selected, registry):
    csv.field_size_limit(8000000)
    checked = set()
    states = {'1': 'CHECKED', '3': 'OK', '9': 'SUBMITTED'}
    structures = {}
    with gzip.open(path, 'rt', encoding='utf-8', newline='') as handle:
        for row in csv.DictReader(handle, delimiter='\t'):
            code = row['compound_id']
            if code not in selected:
                continue
            record = selected[code]
            if row['id'] != record['structureId']:
                continue
            require(row['standard_inchi_key'] == record['inchikey'], f'ChEBI key mismatch for {code}')
            require(states.get(row['status_id']) == record['status'], f'ChEBI status mismatch for {code}')
            structures[row['id']] = code
    with gzip.open(registry, 'rt', encoding='utf-8', newline='') as handle:
        for row in csv.DictReader(handle, delimiter='\t'):
            code = structures.get(row['structure_id'])
            if code and same_structure(selected[code], json.loads(row['layers'])['CANONICAL_SMILES']):
                checked.add(code)
    require(checked == set(selected), f'ChEBI structure mismatch for {set(selected) - checked}')


def audit(folder):
    upstream = json.loads((BASE / 'structure_sources.json').read_text())
    atlas = json.loads((BASE / 'atlas_structures.json').read_text())
    grouped = {'CCD': {}, 'CHEBI': {}}
    for drug, record in atlas.items():
        origin, code = record['source'].split(':')
        require(origin in grouped and code not in grouped[origin], f'Unexpected source for {drug}')
        grouped[origin][code] = record
    for origin, check in [('CCD', check_ccd), ('CHEBI', check_chebi)]:
        args = [verified_file(folder, upstream[origin]), grouped[origin]]
        if origin == 'CHEBI':
            args.append(verified_file(folder, upstream['CHEBI']['registry']))
        check(*args)
        print(origin, len(grouped[origin]), 'structures verified')
    pockets = json.loads(gzip.decompress((BASE / 'pockets.json.gz').read_bytes()))
    by_key = {r['key']: r for r in atlas.values()}
    for key, entry in pockets.items():
        local = {(item['lig'], item['pid']) for item in entry['models']}
        indexed = {(lig, pid) for lig, ids in entry['hits'].items() for pid in ids}
        require(local and local == indexed, f'Unexpected pocket index for {key}')
        for ligand, _ in local:
            require(by_key[key]['source'] == 'CCD:' + ligand, f'Unexpected CCD mapping for {key}')
    print(len(pockets), 'ligand mappings verified')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    audit(parser.parse_args().folder)
