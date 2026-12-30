"""Derive display-only contact candidates for the existing experimental pockets.

Usage: python -B src/contacts.py data-cache/pdb-new
Input: pockets.json.gz and the same PDB/CCD archive used by pockets.py.
Output keys: PDB ID, ligand code, chain, residue number joined by a colon.
Each row is [kind, residue index, ligand atom index, receptor atom index,
             heavy-atom separation in Å, ligand atom name, receptor atom name].
All indices refer to the original pocket model. Only the shortest qualifying
pair per residue and interaction kind is retained.

The local display filters below are heuristics, not a PLIP or ProLIF analysis.
The 3.5 and 2.8 Å upper distances follow the corresponding ProLIF defaults,
and the 4.0 Å hydrophobic distance follows PLIP. No fitted H positions,
protonation-state enumeration, waters or binding strengths are implied.
https://prolif.readthedocs.io/en/stable/_modules/prolif/interactions/interactions.html
https://github.com/pharmai/plip/blob/master/plip/basic/config.py
"""
from collections import Counter, defaultdict
import gzip
import json
import math
from pathlib import Path
import sys

from rdkit import Chem
from rdkit.Chem import Lipinski


BASE = Path(__file__).resolve().parent
PERIODIC_TABLE = Chem.GetPeriodicTable()
# Conventional side-chain roles. Histidine N atoms are potential sites only.
# Cysteine oxidation/protonation is unknown, so its S is not classified.
DONORS = {
    'ARG': {'NE', 'NH1', 'NH2'}, 'ASN': {'ND2'}, 'GLN': {'NE2'},
    'HIS': {'ND1', 'NE2'}, 'LYS': {'NZ'}, 'SER': {'OG'},
    'THR': {'OG1'}, 'TRP': {'NE1'}, 'TYR': {'OH'},
}
ACCEPTORS = {
    'ASP': {'OD1', 'OD2'}, 'GLU': {'OE1', 'OE2'}, 'ASN': {'OD1'},
    'GLN': {'OE1'}, 'HIS': {'ND1', 'NE2'}, 'SER': {'OG'},
    'THR': {'OG1'}, 'TYR': {'OH'},
}
# Exclude carbons next to polar atoms even if a neighbouring atom is missing.
POLAR_CARBON = {
    'ARG': {'CD', 'CZ'}, 'ASN': {'CG'}, 'ASP': {'CG'}, 'CYS': {'CB'},
    'GLN': {'CD'}, 'GLU': {'CD'}, 'HIS': {'CG', 'CD2', 'CE1'},
    'LYS': {'CE'}, 'MET': {'CG', 'CE'}, 'PRO': {'CD'}, 'SER': {'CB'},
    'THR': {'CB'}, 'TRP': {'CD1', 'CE2'}, 'TYR': {'CZ'},
}
LIMITS = {'hbond': (2.3, 3.5), 'hydrophobic': (3.2, 4.0), 'metal': (1.7, 2.8)}


def model_key(model):
    return ':'.join(model[k] for k in ('pid', 'lig', 'chain', 'num'))


def read_names(folder, model):
    """Reopen the original model/altloc selected by pockets.py, checking every atom."""
    atoms = model['atoms']
    n = model['ligandCount']
    ligand_id = (model['lig'], model['chain'], model['num'])
    ordered_ids = [ligand_id]
    for label, chain, aa, *_ in model['residues']:
        length = 3 if aa else 2  # Zn is the only non-amino-acid neighbour.
        ordered_ids.append((label[:length].upper(), chain, label[length:]))
    groups = {key: [] for key in ordered_ids}
    peptide_c = defaultdict(list)
    path = folder / (model['pid'] + '.pdb.gz')
    with gzip.open(path, 'rt', encoding='ascii', errors='replace') as file:
        for line in file:
            if line.startswith('ENDMDL'):
                break
            if not line.startswith(('ATOM  ', 'HETATM')) or line[16] not in ' A1':
                continue
            element = line[76:78].strip().title()
            if element in ('', 'H', 'D'):
                continue
            key = (line[17:20].strip(), line[21:22].strip(), line[22:27].strip())
            name = line[12:16].strip()
            if key not in groups and name != 'C':
                continue
            xyz = [float(line[i:i + 8]) for i in (30, 38, 46)]
            if name == 'C' and element == 'C' and line.startswith('ATOM  '):
                peptide_c[key[1]].append(xyz)
            if key in groups:
                groups[key].append((name, PERIODIC_TABLE.GetAtomicNumber(element), xyz))

    names = []
    extra = defaultdict(list)
    for group, key in enumerate(ordered_ids):
        offset, size = (0, n) if not group else model['residues'][group - 1][4:6]
        rows = groups[key]
        if offset != len(names) or len(rows) != size:
            raise ValueError(f'Inconsistent number of atoms for {key}')
        for i, (name, number, xyz) in enumerate(rows, offset):
            if atoms[i][:4] != [number, *xyz]:
                raise ValueError(f'Coordinate/element mismatch for {key} {name}')
            names.append(name)
            # The pocket bond graph omits connections across amino acids.
            if group and name == 'N' and number == 7:
                extra[i] = [p for p in peptide_c[key[1]] if 1.15 < math.dist(p, xyz) < 1.52]
    if len(names) != len(atoms):
        raise ValueError('Incomplete pocket atom mapping')
    return names, extra


def ligand_roles(ccd, model, names):
    """Transfer donor/acceptor roles by heavy-atom graph matching, never file order."""
    n = model['ligandCount']
    atoms = model['atoms']
    atom_ids = {name: i for i, name in enumerate(names[:n])}
    if len(atom_ids) != n or ccd['rcsb_id'] != model['lig']:
        raise ValueError('Inconsistent ligand atom identifiers')
    desc = ccd['rcsb_chem_comp_descriptor']
    ref = Chem.MolFromSmiles(desc['SMILES_stereo'])
    if ref is not None and ref.GetNumAtoms() != ref.GetNumHeavyAtoms():
        # Some CCD stereochemical SMILES retain explicit imine H atoms.
        Chem.RemoveStereochemistry(ref)
        ref = Chem.RemoveHs(ref)
    if ref is None or ref.GetNumAtoms() != n:
        raise ValueError('CCD reference is missing heavy atoms')
    graph = Chem.RWMol()
    for z, *_ in atoms[:n]:
        graph.AddAtom(Chem.AtomFromSmarts(f'[#{z}]'))
    orders = {}
    hydrogen_count = Counter()
    for bond in ccd['chem_comp_bond']:
        a, b = (atom_ids.get(bond['atom_id_' + suffix]) for suffix in '12')
        if a is None or b is None:
            if a is not None or b is not None:
                hydrogen_count[a if b is None else b] += 1
            continue
        graph.AddBond(a, b, Chem.BondType.SINGLE)
        orders[tuple(sorted((a, b)))] = {'sing': 1, 'doub': 2, 'trip': 3}[bond['value_order']]
    if (len(orders) != ref.GetNumBonds() or
            set(orders) != {tuple(sorted((a, b))) for a, b, _ in model['bonds'] if a < n}):
        raise ValueError('Inconsistent CCD/pocket connectivity')
    params = Chem.AdjustQueryParameters.NoAdjustments()
    params.makeBondsGeneric = True
    query = Chem.AdjustQueryProperties(graph.GetMol(), params)
    matches = ref.GetSubstructMatches(query, uniquify=False, maxMatches=4096)
    if not matches or len(matches) >= 4096:
        raise ValueError('No complete graph match or too many ambiguous mappings')

    def disagreement(match):
        # Distinguish equivalent element graphs such as carboxyl O atoms.
        h = sum(abs(ref.GetAtomWithIdx(j).GetTotalNumHs() - hydrogen_count[i])
                for i, j in enumerate(match))
        mismatch = 0
        for (a, b), order in orders.items():
            bond = ref.GetBondBetweenAtoms(match[a], match[b])
            if not bond.GetIsAromatic() and bond.GetBondTypeAsDouble() != order:
                mismatch += 1
        return h, mismatch

    scores = [disagreement(match) for match in matches]
    candidates = [m for m, score in zip(matches, scores) if score == (0, 0)]
    if not candidates:
        raise ValueError('No graph match agrees with CCD H counts and non-aromatic bond orders')
    roles = [set() for _ in range(n)]
    for kind, pattern in [('D', Lipinski.HDonorSmarts), ('A', Lipinski.HAcceptorSmarts)]:
        for j, in ref.GetSubstructMatches(pattern):
            if ref.GetAtomWithIdx(j).GetAtomicNum() in (7, 8):
                roles[j].add(kind)
    for atom in ref.GetAtoms():
        if (atom.GetAtomicNum() == 6 and atom.GetFormalCharge() == 0
                and all(nb.GetAtomicNum() == 6 for nb in atom.GetNeighbors())):
            roles[atom.GetIdx()].add('C')
    # Never transfer a role that disagrees across equally plausible mappings.
    return [set.intersection(*(roles[m[i]] for m in candidates)) for i in range(n)]


def protein_roles(residue, name, number):
    if residue == 'ZN' and number == 30:
        return {'Zn'}
    if number == 6:
        if name in {'C', 'CA'} or name in POLAR_CARBON.get(residue, ()):
            return set()
        return {'C'}
    roles = set()
    if (name == 'N' and residue != 'PRO') or name in DONORS.get(residue, ()):
        roles.add('D')
    if name in ('O', 'OXT') or name in ACCEPTORS.get(residue, ()):
        roles.add('A')
    return roles


def outward(origin, other, bonded):
    """Require every measured X–origin···other angle to be ≥ 90°.

    X is a bonded heavy atom. This is a prefilter, not a D–H···A angle.
    """
    return bool(bonded) and all(
        sum((x - c) * (y - c) for x, c, y in zip(neighbour, origin, other)) <= 0
        for neighbour in bonded
    )


def contacts(folder, model):
    atoms = model['atoms']
    xyz = [a[1:4] for a in atoms]
    names, bonded = read_names(folder, model)
    for a, b, _ in model['bonds']:
        bonded[a].append(xyz[b])
        bonded[b].append(xyz[a])
    ccd = json.loads((folder / ('lig-' + model['lig'] + '.json')).read_text())
    roles = ligand_roles(ccd, model, names)
    output = []
    for r, row in enumerate(model['residues']):
        label, _, aa, _, first, size = row[:6]
        residue = label[:3].upper() if aa else 'ZN'
        best = {}
        for j in range(first, first + size):
            protein = protein_roles(residue, names[j], atoms[j][0])
            if not protein:
                continue
            for i, ligand in enumerate(roles):
                if 'Zn' in protein and atoms[i][0] in (7, 8, 16):
                    kind = 'metal'
                elif 'C' in ligand and 'C' in protein:
                    kind = 'hydrophobic'
                elif ('D' in ligand and 'A' in protein) or ('A' in ligand and 'D' in protein):
                    kind = 'hbond'
                else:
                    continue
                d = math.dist(xyz[i], xyz[j])
                lo, hi = LIMITS[kind]
                if not (lo <= d <= hi):
                    continue
                if kind == 'hbond' and not (
                        outward(xyz[i], xyz[j], bonded[i]) and outward(xyz[j], xyz[i], bonded[j])):
                    continue
                if kind not in best or d < best[kind][0]:
                    best[kind] = d, i, j
        for kind, (d, i, j) in best.items():
            output.append([kind, r, i, j, round(d, 2), names[i], names[j]])
    return output


def main(folder):
    snapshot = json.loads(gzip.decompress((BASE / 'pockets.json.gz').read_bytes()))
    results = {}
    for entry in snapshot.values():
        for model in entry['models']:
            key = model_key(model)
            if key in results:
                raise ValueError(f'Duplicate model ID {key}')
            try:
                results[key] = contacts(folder, model)
            except Exception as exc:
                raise ValueError(f'Could not map {key}: {exc}') from exc
    payload = json.dumps(results, sort_keys=True, separators=(',', ':')).encode('utf-8')
    (BASE / 'contacts.json.gz').write_bytes(gzip.compress(payload, mtime=0))
    print(f'{len(results)} models, {sum(bool(rows) for rows in results.values())} with candidates')
    for kind in LIMITS:
        counts = [sum(row[0] == kind for row in rows) for rows in results.values()]
        print(f'{kind}: {sum(counts)} pairs in {sum(bool(c) for c in counts)} models')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('Usage: python -B src/contacts.py <PDB/CCD cache directory>')
    main(Path(sys.argv[1]))
