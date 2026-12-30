"""Offline, illustrative conformers for the cards. Run only at build time."""

import math

import numpy as np
from rdkit import Chem
from rdkit.Chem import AllChem
from extra_draw import D_SERIES


_RESIDUES = "DEHKRSTCNQGAVLIPMFYW"
_IONS = {
    "H": ("ND1", 1, 1), "K": ("NZ", 1, 3), "R": ("NH1", 1, 2),
    "D": ("OD2", -1, 0), "E": ("OE2", -1, 0), "C": ("SG", -1, 0),
    "Y": ("OH", -1, 0),
}
# N terminus first, carboxyl last. Free species supply both the mass table
# and the connectivity for the capped, illustrative 3D residues.
_FREE_SMILES = {
    **{k: f"N[C@@H](Cc1ccc({sub})cc1)C(=O)O" for k, sub in
       (("f4f","F"), ("f4cl","Cl"), ("f4br","Br"), ("f4me","C"), ("f4cn","C#N"))},
    "nma": "CN[C@@H](C)C(=O)O", "aib": "NC(C)(C)C(=O)O",
    "tle": "N[C@@H](C(C)(C)C)C(=O)O", "orn": "N[C@@H](CCCN)C(=O)O",
    "cit": "N[C@@H](CCCNC(=O)N)C(=O)O", "nle": "N[C@@H](CCCC)C(=O)O",
    "nva": "N[C@@H](CCC)C(=O)O", "abu": "N[C@@H](CC)C(=O)O",
    "dap": "N[C@@H](CN)C(=O)O", "dab": "N[C@@H](CCN)C(=O)O",
    "hph": "N[C@@H](CCc1ccccc1)C(=O)O", "cha": "N[C@@H](CC1CCCCC1)C(=O)O",
    "phg": "N[C@@H](c1ccccc1)C(=O)O", "bal": "NCCC(=O)O", "gab": "NCCCC(=O)O",
    "ahx": "NCCCCCC(=O)O", "sar": "CNCC(=O)O", "hyp": "N1C[C@H](O)C[C@H]1C(=O)O",
}
_NONSTANDARD = [*D_SERIES, *_FREE_SMILES]
_SMALL = {
    "azm": "CC(=O)Nc1nnc(s1)S(=O)(=O)N",
    "ibu": "CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O",
    "sti": "Cc1ccc(cc1Nc2nccc(n2)c3cccnc3)NC(=O)c4ccc(cc4)CN5CCN(CC5)C",
    "imi": "c1c[nH]cn1", "imi2": "c1c[nH]c[nH+]1",
    "coo": "CC(=O)O", "coo2": "CC(=O)[O-]",
    "amd": "CC(N)=O", "amd2": "CC(=O)N(C)C",
    "sul": "CS(N)(=O)=O", "sul2": "CS([NH-])(=O)=O",
    "pyr": "c1ccccn1", "pyr2": "c1cccc[nH+]1",
    "amn": "CN(C)C", "amn2": "C[NH+](C)C",
}


def free_molecule(key):
    if key in _FREE_SMILES:
        return Chem.MolFromSmiles(_FREE_SMILES[key])
    mol = Chem.MolFromFASTA(D_SERIES.get(key, key))
    if key in D_SERIES:
        for atom in mol.GetAtoms():
            if atom.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED:
                atom.InvertChirality()
        Chem.AssignStereochemistry(mol, cleanIt=True, force=True)
    return mol


def _free_indices(key, mol):
    if key not in _FREE_SMILES:
        return {a.GetPDBResidueInfo().GetName().strip(): a.GetIdx() for a in mol.GetAtoms()}
    n = mol.GetNumAtoms()
    alpha = next(a.GetIdx() for a in mol.GetAtomWithIdx(n-3).GetNeighbors() if a.GetAtomicNum()==6)
    amine = 1 if key in ('nma','sar') else 0
    assert mol.GetAtomWithIdx(amine).GetAtomicNum()==7
    names = {amine: "N", alpha: "CA", n-3: "C", n-2: "O", n-1: "OXT"}
    if key not in ('bal','gab','ahx','sar'):
        side = next(a.GetIdx() for a in mol.GetAtomWithIdx(alpha).GetNeighbors() if a.GetIdx() not in names)
        names[side] = "CB"
    return {names.get(i, f"X{i}"): i for i in range(n)}


def _peptide(key):
    """Optimize Ac–X–NHMe, then retain X and only two cap attachment sites."""
    aa = key if key in _NONSTANDARD else key[0]
    mol = Chem.RWMol(free_molecule(aa))
    ids = _free_indices(aa, mol)
    if key.endswith("2"):
        name, charge, nh = _IONS[aa]
        atom = mol.GetAtomWithIdx(ids[name])
        atom.SetFormalCharge(charge)
        atom.SetNumExplicitHs(nh)
        atom.SetNoImplicit(True)

    # Replace the former terminal hydroxyl with the N of the next amide.
    tail = ids.pop("OXT")
    mol.ReplaceAtom(tail, Chem.Atom(7))
    mol.AddBond(tail, mol.AddAtom(Chem.Atom(6)), Chem.BondType.SINGLE)
    head = mol.AddAtom(Chem.Atom(6))
    mol.AddBond(ids["N"], head, Chem.BondType.SINGLE)
    mol.AddBond(head, mol.AddAtom(Chem.Atom(8)), Chem.BondType.DOUBLE)
    mol.AddBond(head, mol.AddAtom(Chem.Atom(6)), Chem.BondType.SINGLE)
    Chem.SanitizeMol(mol)
    return mol.GetMol(), ids, (head, tail)


def _unit(v):
    return v / np.linalg.norm(v)


def _framing(xyz, numbers, ids):
    """Choose a clear projection using rotations only, never a mirror image."""
    if ids:
        center = xyz[ids["CA"]]
        left, right = xyz[ids["N"]] - center, xyz[ids["C"]] - center
        x = _unit(right - left)
        z = _unit(np.cross(x, left + right))
        y = np.cross(z, x)
        pitches = range(-46, 47, 8)
        yaws = (-16, -8, 0, 8, 16)
    else:
        center = xyz.mean(0)
        x, y = np.linalg.svd(xyz - center, full_matrices=False)[2][:2]
        z = np.cross(x, y)
        pitches = range(-45, 46, 10)
        yaws = (-24, -12, 0, 12, 24)

    base = (xyz - center) @ np.column_stack([x, y, z])
    i, j = np.triu_indices(len(xyz), 1)
    radii = np.array([.24 if n == 1 else .40 for n in numbers])
    target = radii[i] + radii[j] + .10
    importance = np.where((numbers[i] == 1) | (numbers[j] == 1), .22, 1.)
    best = float("inf")
    for pitch in pitches:
        a = math.radians(pitch)
        ca, sa = math.cos(a), math.sin(a)
        rot = base @ [[1, 0, 0], [0, ca, sa], [0, -sa, ca]]
        if "CB" in ids and rot[ids["CB"], 1] > -.66:
            continue
        for yaw in yaws:
            b = math.radians(yaw)
            cb, sb = math.cos(b), math.sin(b)
            view = rot @ [[cb, 0, -sb], [0, 1, 0], [sb, 0, cb]]
            projected = view[i, :2] - view[j, :2]
            dist = np.hypot(projected[:, 0], projected[:, 1])
            score = np.dot(np.maximum(target - dist, 0.) ** 2, importance)
            score += 0.00004 * (pitch ** 2 + yaw ** 2)
            if score < best:
                best, chosen = score, view
    return chosen, best


def _model(key):
    if key in _SMALL:
        mol, ids, ends = Chem.MolFromSmiles(_SMALL[key]), {}, ()
    else:
        mol, ids, ends = _peptide(key)
    mol = Chem.AddHs(mol)
    params = AllChem.ETKDGv3()
    params.randomSeed = 12628
    params.numThreads = 1
    conformers = AllChem.EmbedMultipleConfs(mol, numConfs=6, params=params)
    if not conformers or not AllChem.MMFFHasAllMoleculeParams(mol):
        raise ValueError(f"{key} needs a supported conformer and MMFF parameters")
    result = AllChem.MMFFOptimizeMoleculeConfs(mol, maxIters=1000, numThreads=1)
    valid = [(c, e) for c, (status, e) in zip(conformers, result) if status == 0]
    if not valid:
        raise ValueError(f"{key} did not converge")
    visible = set(ids.values()) if ids else set(range(mol.GetNumAtoms()))
    for atom in mol.GetAtoms():
        if atom.GetAtomicNum() == 1 and atom.GetNeighbors()[0].GetIdx() in visible:
            visible.add(atom.GetIdx())
    indices = sorted(visible.union(ends))
    idx = {old: new for new, old in enumerate(indices)}
    nodes = [mol.GetAtomWithIdx(i) for i in indices]
    numbers = np.array([0 if i in ends else mol.GetAtomWithIdx(i).GetAtomicNum() for i in indices])
    # Prefer a legible view among similar local minima. This is not a bound pose.
    minimum = min(e for _, e in valid)
    best = float("inf")
    for c, e in valid:
        if e > minimum + 2.0:
            continue
        xyz = mol.GetConformer(c).GetPositions()[indices, :]
        view, score = _framing(xyz, numbers, {k: idx[i] for k, i in ids.items()})
        score += .05 * (e - minimum)
        if score < best:
            best, chosen = score, view
    Chem.Kekulize(mol, clearAromaticFlags=True)
    atoms = [[int(n), *xyz.round(4).tolist(), atom.GetFormalCharge()]
             for n, xyz, atom in zip(numbers, chosen, nodes)]
    bonds = [[idx[b.GetBeginAtomIdx()], idx[b.GetEndAtomIdx()], int(b.GetBondTypeAsDouble())]
             for b in mol.GetBonds() if b.GetBeginAtomIdx() in idx and b.GetEndAtomIdx() in idx]
    return {"atoms": atoms, "bonds": bonds}


def build_models():
    """Atoms are [Z, x, y, z, formal_charge] in Å. Z=0 denotes a peptide link."""
    keys = list(_RESIDUES) + [k + "2" for k in _IONS] + list(_SMALL) + list(_NONSTANDARD)
    return {k: _model(k) for k in keys}
