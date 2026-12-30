"""Peptide attachments, including linkers whose backbones extend beyond Cα."""
from xml.etree import ElementTree

from rdkit import Chem

from residues import (DIM, HEIGHT, PALETTE, WIDTH, _positions, _x, _xy, _y,
                      vector)

SMILES = {
    'bal': '*NCCC(=O)*',
    'gab': '*NCCCC(=O)*',
    'ahx': '*NCCCCCC(=O)*',
    'sar': '*N(C)CC(=O)*',
    'hyp': '*N1C[C@H](O)C[C@H]1C(=O)*',
}
# Bond angles in SVG coordinates from the amide N to the carbonyl C.
# The Ahx chain folds once to retain the same bond length at the card width.
_LINKS = {'bal': (30, -30, 30), 'gab': (30, -30, 30, -30),
          'ahx': (30, 90, 30, -30, 30, -30)}


def _link(key):
    mol = Chem.MolFromSmiles(SMILES[key])
    if key in _LINKS:
        angles = _LINKS[key]
        nitrogen = -1.5 - .5j if key == 'ahx' else vector(-150)
        pos = [nitrogen - 1j, nitrogen]
        for angle in angles:
            pos.append(pos[-1] + vector(angle))
        carbonyl = pos[-1]
        pos.extend([carbonyl + vector(90 if angles[-1] == 30 else -90),
                    carbonyl + vector(-angles[-1])])
        # A linker has a continuous backbone, no α-side-chain stereobond.
        side = set()
        assert Chem.GetShortestPath(mol, 1, len(pos) - 3) == tuple(range(1, len(pos) - 2))
        assert all(mol.GetAtomWithIdx(i).GetTotalNumHs() == 2
                   for i in range(2, len(pos) - 3))
    elif key == 'sar':
        p = _positions('G')
        pos = [p['PREV'], p['N'], p['N'] + vector(143), p['CA'],
               p['C'], p['O'], p['OXT'], p['HA'], p['CB']]
        mol = Chem.AddHs(mol, onlyOnAtoms=[3])
        side = {2}  # N-methyl, not an alanine side chain.
    else:
        p = _positions('P')
        out = 2 * p['CG'] - p['CB'] - p['CD']
        p['OH'] = p['CG'] + out / abs(out)
        pos = [p[k] for k in ('PREV', 'N', 'CD', 'CG', 'OH', 'CB', 'CA',
                              'C', 'O', 'OXT', 'HA')]
        mol = Chem.AddHs(mol, onlyOnAtoms=[6])
        side = {2, 3, 4, 5}
    assert len(pos) == mol.GetNumAtoms()
    assert Chem.GetFormalCharge(mol) == 0
    conf = Chem.Conformer(len(pos))
    conf.Set3D(False)
    for i, z in enumerate(pos):
        conf.SetAtomPosition(i, (z.real, -z.imag, 0))
    mol.AddConformer(conf)
    if key == 'hyp':
        for i, j in ((6, 10), (3, 4)):
            Chem.WedgeBond(mol.GetBondBetweenAtoms(i, j), i, mol.GetConformer())
    # Infer the stereochemistry from the drawn wedges, including 4-OH.
    check = Chem.Mol(mol)
    for atom in check.GetAtoms():
        atom.SetChiralTag(Chem.ChiralType.CHI_UNSPECIFIED)
    Chem.AssignChiralTypesFromBondDirs(check, replaceExistingTags=True)
    Chem.AssignStereochemistry(check, cleanIt=True, force=True)
    expected = {3: 'R', 6: 'S'} if key == 'hyp' else {}
    assert dict(Chem.FindMolChiralCenters(check, force=True, includeUnassigned=True,
                                          useLegacyImplementation=False)) == expected
    assert Chem.MolToSmiles(Chem.RemoveHs(check)) == Chem.MolToSmiles(Chem.MolFromSmiles(SMILES[key]))
    return mol, pos, side


def _svg(key):
    mol, pos, side = _link(key)
    lines, labels, trim = [], [], []

    def glyph(z, text, color, size=22):
        x, y = _x(z), _y(z)
        assert .42 * size < x < WIDTH - .42 * size and .44 * size < y < HEIGHT - .44 * size
        labels.append(f"<text x='{x:.2f}' y='{y + size * .35:.2f}' font-size='{size}' "
                      f"font-weight='600' fill='{color}'>{text}</text>")

    for atom, z in zip(mol.GetAtoms(), pos):
        sym, nh = atom.GetSymbol(), atom.GetTotalNumHs()
        if sym == 'C' and nh != 3:
            trim.append(0)
        elif sym == '*':
            trim.append(.2)
            glyph(z + .1j, '*', DIM, 27)
        else:
            trim.append(.315)
            color = DIM if sym == 'H' else PALETTE[sym]
            glyph(z, sym, color)
            if nh == 1:
                glyph(z - .425, 'H', color)
            elif nh == 3:
                glyph(z - .665, 'H', color)
                glyph(z - .365 + .145j, '3', color, 15)
            else:
                assert nh == 0

    def line(u, v, color, width):
        for z in (u, v):
            assert 2 < _x(z) < WIDTH - 2 and 2 < _y(z) < HEIGHT - 2
        lines.append(f"<path d='M{_xy(u)}L{_xy(v)}' stroke='{color}' stroke-width='{width}'/>")

    for bond in mol.GetBonds():
        i, j = bond.GetBeginAtomIdx(), bond.GetEndAtomIdx()
        d = pos[j] - pos[i]
        assert abs(abs(d) - 1) < 1e-6
        u, v = pos[i] + d * trim[i], pos[j] - d * trim[j]
        color, width = ('currentColor', 3.1) if i in side or j in side else (DIM, 2.65)
        if bond.GetBondDir() == Chem.BondDir.BEGINWEDGE:
            w = .135j * d
            lines.append(f"<path d='M{_xy(u)}L{_xy(v + w)}L{_xy(v - w)}Z' fill='{color}'/>")
        elif bond.GetBondDir() == Chem.BondDir.BEGINDASH:
            for step in range(6):
                z = u + (v - u) * (step + .5) / 6
                w = d * 1j * (.012 + .024 * step)
                line(z + w, z - w, color, 2.35)
        elif bond.GetBondType() == Chem.BondType.DOUBLE:
            for offset in (-.083j * d, .083j * d):
                line(u + offset, v + offset, color, width * .91)
        else:
            line(u, v, color, width)

    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {WIDTH} {HEIGHT}' "
           "aria-hidden='true' text-anchor='middle' font-family='Arial,Helvetica,sans-serif' "
           "stroke-linecap='round' stroke-linejoin='round'>" +
           ''.join(lines + labels) + '</svg>')
    assert sum(node.text == '*' for node in ElementTree.fromstring(svg)) == 2
    return svg


def build_link_drawings():
    return {key: _svg(key) for key in SMILES}
