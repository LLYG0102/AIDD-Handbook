"""Build aligned peptide-residue SVGs from RDKit's L-amino-acid templates.

All coordinates are in bond lengths, with the alpha carbon at (0, 0).
The stars are peptide-chain attachment points, not charged free termini.
"""
from cmath import rect
from math import acos, degrees, radians, sqrt
from xml.etree import ElementTree

from rdkit import Chem

AMINO = 'DEHKRSTCNQGAVLIPMFYW'
# The neutral histidine template has Nε2-H. Nδ1 takes up the extra proton.
ION = {
    'D': ('OD2', -1, 0), 'E': ('OE2', -1, 0), 'H': ('ND1', 1, 1),
    'K': ('NZ', 1, 3), 'R': ('NH1', 1, 2), 'C': ('SG', -1, 0),
    'Y': ('OH', -1, 0),
}
BACKBONE = {'PREV', 'N', 'CA', 'HA', 'C', 'O', 'OXT'}
DIM = 'var(--sub)'
PALETTE = {'C': 'currentColor', 'H': 'currentColor', 'N': 'var(--n)',
           'O': 'var(--o)', 'S': 'var(--s)', '*': DIM}
SCALE, LEFT, TOP, WIDTH, HEIGHT = 40, 106, 78, 270, 278


def vector(angle):
    return rect(1.0, radians(angle))


def _positions(code):
    """The connectivity is chemical data. This template only sets the layout."""
    a = vector(-150)
    c = vector(-30)
    p = {'CA': 0j, 'N': a, 'C': c, 'O': c - 1j, 'HA': -1j,
         'OXT': c + vector(30), 'PREV': a - 1j, 'CB': 1j}

    def extend(start, end, angle):
        p[end] = p[start] + vector(angle)

    if code in 'CS':
        extend('CB', 'SG' if code == 'C' else 'OG', 30)
    if code in 'VIT':
        extend('CB', 'OG1' if code == 'T' else 'CG1', 150)
        extend('CB', 'CG2', 30)
        if code == 'I':
            extend('CG2', 'CD1', 90)
    if code in 'DENQMKRL':
        extend('CB', 'CG', 30)
    if code in 'DN':
        extend('CG', 'OD1', -30)
        extend('CG', 'OD2' if code == 'D' else 'ND2', 90)
    if code == 'L':
        extend('CG', 'CD1', -30)
        extend('CG', 'CD2', 90)
    if code == 'M':
        extend('CG', 'SD', 90)
        extend('SD', 'CE', 30)
    if code in 'EQKR':
        extend('CG', 'CD', 90)
    if code in 'EQ':
        extend('CD', 'OE1', 150)
        extend('CD', 'OE2' if code == 'E' else 'NE2', 30)
    if code == 'K':
        extend('CD', 'CE', 30)
        extend('CE', 'NZ', 90)
    if code == 'R':
        extend('CD', 'NE', 30)
        extend('NE', 'CZ', 90)
        extend('CZ', 'NH1', 30)
        extend('CZ', 'NH2', 150)
    if code == 'P':
        # Close the five-membered ring without changing either alpha bond.
        bend = degrees(acos((sqrt(3) - 1) / 2))
        extend('CB', 'CG', -120 - bend)
        extend('CG', 'CD', -120)
    if code in 'FYHW':
        tilt = {'F': 40, 'Y': 40, 'H': 40, 'W': 30}[code]
        extend('CB', 'CG', tilt)
        ring = {
            'F': ['CG', 'CD1', 'CE1', 'CZ', 'CE2', 'CD2'],
            'Y': ['CG', 'CD1', 'CE1', 'CZ', 'CE2', 'CD2'],
            'W': ['CG', 'CD1', 'NE1', 'CE2', 'CD2'],
            'H': ['CG', 'ND1', 'CE1', 'NE2', 'CD2'],
        }[code]
        turn = 360 / len(ring)
        for i, (x, y) in enumerate(zip(ring, ring[1:])):
            extend(x, y, tilt - 90 + (i + .5) * turn)
        if code == 'Y':
            extend('CZ', 'OH', tilt)
        if code == 'W':
            v = p['CE2'] - p['CD2']
            prev = 'CE2'
            for step, atom in enumerate(('CZ2', 'CH2', 'CZ3', 'CE3'), 1):
                p[atom] = p[prev] + v * vector(60 * step)
                prev = atom
    return p


def _molecule(key):
    code = key[0]
    mol = Chem.RWMol(Chem.MolFromFASTA(code))
    idx = {a.GetPDBResidueInfo().GetName().strip(): a.GetIdx() for a in mol.GetAtoms()}
    if key.endswith('2'):
        name, charge, nh = ION[code]
        a = mol.GetAtomWithIdx(idx[name])
        a.SetFormalCharge(charge)
        a.SetNumExplicitHs(nh)
        a.SetNoImplicit(True)
    mol.ReplaceAtom(idx['OXT'], Chem.Atom(0))
    idx['PREV'] = mol.AddAtom(Chem.Atom(0))
    mol.AddBond(idx['N'], idx['PREV'], Chem.BondType.SINGLE)
    Chem.SanitizeMol(mol)
    mol = Chem.AddHs(mol, onlyOnAtoms=[idx['CA']])
    idx['HA'] = mol.GetNumAtoms() - 1
    if code == 'G':
        idx['CB'] = idx['HA'] - 1  # Glycine has H in the side-chain position.
    pos = _positions(code)
    assert pos.keys() == idx.keys() and len(idx) == mol.GetNumAtoms()
    conf = Chem.Conformer(mol.GetNumAtoms())
    conf.Set3D(False)
    for name, i in idx.items():
        pt = pos[name]
        # RDKit coordinates point upward; SVG coordinates point downward.
        conf.SetAtomPosition(i, (pt.real, -pt.imag, 0))
    mol.AddConformer(conf)
    conf = mol.GetConformer()
    if code != 'G':
        Chem.WedgeBond(mol.GetBondBetweenAtoms(idx['CA'], idx['HA']), idx['CA'], conf)
    if code in 'IT':
        other = 'CG1' if code == 'I' else 'OG1'
        Chem.WedgeBond(mol.GetBondBetweenAtoms(idx['CB'], idx[other]), idx['CB'], conf)
    Chem.Kekulize(mol, clearAromaticFlags=True)
    # Verify that reading the actual wedges back yields the L isomer.
    check = Chem.Mol(mol)
    for atom in check.GetAtoms():
        atom.SetChiralTag(Chem.ChiralType.CHI_UNSPECIFIED)
    Chem.AssignChiralTypesFromBondDirs(check, replaceExistingTags=True)
    Chem.AssignStereochemistry(check, cleanIt=True, force=True)
    expected = {} if code == 'G' else {idx['CA']: 'R' if code == 'C' else 'S'}
    if code in 'IT':
        expected[idx['CB']] = 'R' if code == 'T' else 'S'
    assert dict(Chem.FindMolChiralCenters(check, force=True)) == expected, key
    assert Chem.GetFormalCharge(mol) == (ION[code][1] if len(key) > 1 else 0)
    return mol, idx, pos


def _x(z):
    return LEFT + z.real * SCALE


def _y(z):
    return TOP + z.imag * SCALE


def _xy(z):
    return f'{_x(z):.2f},{_y(z):.2f}'


def _draw(key):
    mol, idx, pos = _molecule(key)
    atom_name = {i: name for name, i in idx.items()}
    atoms = {n: mol.GetAtomWithIdx(i) for n, i in idx.items()}
    bonds, labels = [], []
    trim = {}

    def glyph(z, text, color, size=22, weight=600):
        x, y = _x(z), _y(z)
        assert .33 * size < x < WIDTH - .33 * size, (key, text, x)
        assert .44 * size < y < HEIGHT - .44 * size, (key, text, y)
        labels.append(f"<text x='{x:.2f}' y='{y + size * .35:.2f}' font-size='{size}' "
                      f"font-weight='{weight}' fill='{color}'>{text}</text>")

    for name, atom in atoms.items():
        z, sym = pos[name], atom.GetSymbol()
        nh, charge = atom.GetTotalNumHs(), atom.GetFormalCharge()
        if sym == 'C' and nh != 3:
            trim[name] = 0.0
            continue
        if sym == '*':
            trim[name] = .2
            glyph(z + .1j, '*', DIM, 27)
            continue
        trim[name] = .315
        color = DIM if name == 'HA' else PALETTE[sym]
        glyph(z, sym, color)
        if nh:
            # Place the explicit H away from bonds, including indole and imidazole.
            direction = -1 if (name == 'N' or z.real < -.1
                               or (key.startswith('R') and name == 'NH2')) else 1
            if key.startswith('H') and name == 'ND1':
                direction = -1j
            elif key.startswith('H') and name == 'NE2':
                direction = 1j
            if nh > 1 and direction == -1:
                glyph(z - .665, 'H', color)
                glyph(z - .365 + .145j, str(nh), color, 15)
            else:
                glyph(z + direction * .425, 'H', color)
                if nh > 1:
                    glyph(z + .74 + .145j, str(nh), color, 15)
        if charge:
            offset = .37 - .29j
            if nh > 1:
                offset = .78 - .295j
            glyph(z + offset, '+' if charge > 0 else '−', color, 17, 700)

    def line(u, v, color, width):
        bonds.append(f"<path d='M{_xy(u)}L{_xy(v)}' stroke='{color}' stroke-width='{width}'/>")

    for bond in mol.GetBonds():
        a, b = (atom_name[i] for i in (bond.GetBeginAtomIdx(), bond.GetEndAtomIdx()))
        u, v = pos[a], pos[b]
        direction = v - u
        assert abs(abs(direction) - 1) < 1e-6, (a, b, key)
        u += trim[a] * direction
        v -= trim[b] * direction
        normal = direction * 1j
        main = a in BACKBONE and b in BACKBONE
        color, width = (DIM, 2.65) if main else ('currentColor', 3.1)
        stereo = bond.GetBondDir()
        if stereo == Chem.BondDir.BEGINWEDGE:
            w = normal * .135
            bonds.append(f"<path d='M{_xy(u)}L{_xy(v + w)}L{_xy(v - w)}Z' fill='{color}'/>")
        elif stereo == Chem.BondDir.BEGINDASH:
            for i in range(6):
                z = u + (v - u) * (i + .5) / 6
                w = normal * (.012 + .024 * i)
                line(z + w, z - w, color, 2.35)
        elif bond.GetBondType() == Chem.BondType.DOUBLE:
            if bond.IsInRing():
                line(u, v, color, width)
                ring = next(r for r in mol.GetRingInfo().AtomRings()
                            if idx[a] in r and idx[b] in r)
                center = sum(pos[atom_name[i]] for i in ring) / len(ring)
                inward = normal * (.17 if ((center - u) / direction).imag > 0 else -.17)
                line(u + inward + direction * .13, v + inward - direction * .13, color, width * .9)
            else:
                for sign in (-1, 1):
                    ofs = normal * (.083 * sign)
                    line(u + ofs, v + ofs, color, width * .91)
        else:
            line(u, v, color, width)

    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {WIDTH} {HEIGHT}' "
           "aria-hidden='true' text-anchor='middle' font-family='Arial,Helvetica,sans-serif' "
           "stroke-linecap='round' stroke-linejoin='round'>"
           + ''.join(bonds + labels) + '</svg>')
    ElementTree.fromstring(svg)
    return svg


def build_residues():
    """Return self-contained SVGs, with suffix 2 for the charged side chain."""
    return {k: _draw(k) for k in [*AMINO, *(a + '2' for a in ION)]}


if __name__ == '__main__':
    drawings = build_residues()
    print(f'Checked {len(drawings)} peptide residues, including ionized forms.')
