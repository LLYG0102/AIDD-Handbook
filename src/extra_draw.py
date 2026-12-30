"""Neutral noncanonical peptide residues on the fixed AIDD Handbook backbone."""
from xml.etree import ElementTree

from rdkit import Chem

from residues import (BACKBONE, DIM, HEIGHT, PALETTE, WIDTH, _molecule, _x, _xy,
                      _y, vector)

PARA = {'f4f': 'F', 'f4cl': 'Cl', 'f4br': 'Br', 'f4me': 'C', 'f4cn': 'C'}
D_SERIES = {
    'dph': 'F', 'dal': 'A', 'dse': 'S', 'dth': 'T', 'dva': 'V',
    'dle': 'L', 'dil': 'I', 'dly': 'K', 'dgl': 'E', 'dtr': 'W',
    'dty': 'Y', 'dpr': 'P',
}
# Atoms following Cβ for unbranched neutral side chains.
ALKYL = {
    'orn': 'CCN', 'nle': 'CCC', 'nva': 'CC',
    'abu': 'C', 'dap': 'N', 'dab': 'CN',
}
KEYS = (*PARA, 'dph', 'dal', 'nma', 'aib', 'tle',
        'orn', 'cit', 'nle', 'nva', 'abu', 'dap', 'dab', 'hph', 'cha', 'phg',
        'dse', 'dth', 'dva', 'dle', 'dil', 'dly', 'dgl', 'dtr', 'dty', 'dpr')


def _extra(key):
    if key not in KEYS:
        raise KeyError(key)
    base = 'F' if key in PARA or key == 'cha' else D_SERIES.get(key, 'A')
    base = {'tle': 'V', 'cit': 'R'}.get(key, base)
    template, idx, p = _molecule(base)
    m = Chem.RWMol(template)

    def add(name, symbol, source, angle, order=Chem.BondType.SINGLE):
        idx[name] = m.AddAtom(Chem.Atom(symbol))
        m.AddBond(idx[source], idx[name], order)
        p[name] = p[source] + vector(angle)

    alpha = m.GetAtomWithIdx(idx['CA'])
    for bond in m.GetBonds():
        bond.SetBondDir(Chem.BondDir.NONE)
    if key in PARA:
        # The same para vector as the phenol in Tyr. The nitrile is linear.
        add('X', PARA[key], 'CZ', 40)
        if key == 'f4cn':
            add('NX', 'N', 'X', 40, Chem.BondType.TRIPLE)
    elif key in D_SERIES:
        alpha.InvertChirality()
        if base in 'IT':
            m.GetAtomWithIdx(idx['CB']).InvertChirality()
    elif key in ALKYL:
        source = 'CB'
        for i, symbol in enumerate(ALKYL[key]):
            name = symbol + 'GDE'[i]
            add(name, symbol, source, 30 if i % 2 == 0 else 90)
            source = name
    elif key == 'cit':
        # Replace only the imino nitrogen of the neutral Arg template.
        m.ReplaceAtom(idx['NH1'], Chem.Atom('O'))
        idx['OZ'] = idx.pop('NH1')
        p['OZ'] = p.pop('NH1')
    elif key == 'cha':
        for b in m.GetBonds():
            if b.IsInRing():
                b.SetBondType(Chem.BondType.SINGLE)
    elif key in ('phg', 'hph'):
        # Phenylglycine has no methylene spacer. Homophenylalanine has two.
        start = 'CB'
        if key == 'hph':
            add('CG', 'C', 'CB', 30)
            add('CD', 'C', 'CG', 90)
            start = 'CD'
        source = start
        for step in range(5):
            nxt = f'AR{step+1}'
            order = Chem.BondType.SINGLE if step % 2 else Chem.BondType.DOUBLE
            add(nxt, 'C', source, 30 + 60 * step, order)
            source = nxt
        m.AddBond(idx[source], idx[start], Chem.BondType.SINGLE)
    elif key == 'nma':
        add('CNM', 'C', 'N', 143)
    elif key == 'aib':
        alpha.SetChiralTag(Chem.ChiralType.CHI_UNSPECIFIED)
        m.ReplaceAtom(idx['HA'], Chem.Atom('C'))
        idx['CB2'] = idx.pop('HA')
        p.pop('HA')
        p['CB2'] = vector(-83)
    elif key == 'tle':
        p['CG1'], p['CG2'] = p['CB'] - 1, p['CB'] + 1
        add('CG3', 'C', 'CB', 90)
    Chem.SanitizeMol(m)
    Chem.Kekulize(m, clearAromaticFlags=True)
    assert len(idx) == m.GetNumAtoms() and p.keys() == idx.keys()
    assert Chem.GetFormalCharge(m) == 0
    conf = m.GetConformer()
    for name, point in p.items():
        conf.SetAtomPosition(idx[name], (point.real, -point.imag, 0))
    if key != 'aib':
        Chem.WedgeBond(m.GetBondBetweenAtoms(idx['CA'], idx['HA']), idx['CA'], conf)
    if base in 'IT':
        other = 'CG1' if base == 'I' else 'OG1'
        Chem.WedgeBond(m.GetBondBetweenAtoms(idx['CB'], idx[other]), idx['CB'], conf)
    check = Chem.Mol(m)
    for atom in check.GetAtoms():
        atom.SetChiralTag(Chem.ChiralType.CHI_UNSPECIFIED)
    Chem.AssignChiralTypesFromBondDirs(check, replaceExistingTags=True)
    Chem.AssignStereochemistry(check, cleanIt=True, force=True)
    expected = {} if key == 'aib' else {idx['CA']: 'R' if key in D_SERIES else 'S'}
    if base in 'IT':
        expected[idx['CB']] = 'R' if base == 'I' else 'S'
    assert dict(Chem.FindMolChiralCenters(check, includeUnassigned=True, force=True)) == expected, key
    assert all(a.GetNumRadicalElectrons() == 0 and a.GetFormalCharge() == 0
               for a in check.GetAtoms()), key
    if key in D_SERIES:
        # A D template must be the exact mirror of its reference, including Cβ.
        mirror = Chem.Mol(template)
        for atom in mirror.GetAtoms():
            if atom.GetChiralTag() != Chem.ChiralType.CHI_UNSPECIFIED:
                atom.InvertChirality()
        assert Chem.MolToSmiles(Chem.RemoveHs(check)) == Chem.MolToSmiles(Chem.RemoveHs(mirror)), key
    return m, idx, p


def _draw(key):
    mol, idx, p = _extra(key)
    names = {i: n for n, i in idx.items()}
    labels, bonds, trim = [], [], {}

    def glyph(z, text, color, size=22):
        x, y = _x(z), _y(z)
        half = size * (.58 if len(text) > 1 else .415)
        assert half < x < WIDTH - half and .44 * size < y < HEIGHT - .44 * size, (key, text, x, y)
        labels.append(f"<text x='{x:.2f}' y='{y + size * .35:.2f}' font-size='{size}' "
                      f"font-weight='600' fill='{color}'>{text}</text>")

    for name, i in idx.items():
        atom = mol.GetAtomWithIdx(i)
        sym, nh, z = atom.GetSymbol(), atom.GetTotalNumHs(), p[name]
        if sym == 'C' and nh != 3:
            trim[name] = 0.
            continue
        if sym == '*':
            trim[name] = .2
            glyph(z + .1j, '*', DIM, 27)
            continue
        color = DIM if name == 'HA' else PALETTE.get(sym, 'var(--accent,currentColor)')
        trim[name] = .365 if len(sym) > 1 else .315
        glyph(z, sym, color)
        left = name in ('N', 'CB2', 'CNM') or z.real < -.1 or (key == 'cit' and name == 'NH2')
        if nh == 1:
            glyph(z + (-.425 if left else .425), 'H', color)
        elif nh in (2, 3):
            if left:
                glyph(z - .665, 'H', color)
                glyph(z - .365 + .145j, str(nh), color, 15)
            else:
                glyph(z + .425, 'H', color)
                glyph(z + .74 + .145j, str(nh), color, 15)
        else:
            assert nh == 0

    def line(u, v, color, width):
        for z in (u, v):
            assert 2 <= _x(z) <= WIDTH - 2 and 2 <= _y(z) <= HEIGHT - 2
        bonds.append(f"<path d='M{_xy(u)}L{_xy(v)}' stroke='{color}' stroke-width='{width}'/>")

    for b in mol.GetBonds():
        a, c = names[b.GetBeginAtomIdx()], names[b.GetEndAtomIdx()]
        d = p[c] - p[a]
        assert abs(abs(d) - 1) < 1e-6, (key, a, c)
        u, v = p[a] + trim[a] * d, p[c] - trim[c] * d
        n = d * 1j
        color, width = (DIM, 2.65) if a in BACKBONE and c in BACKBONE else ('currentColor', 3.1)
        style, order = b.GetBondDir(), b.GetBondType()
        if style == Chem.BondDir.BEGINWEDGE:
            w = n * .135
            bonds.append(f"<path d='M{_xy(u)}L{_xy(v + w)}L{_xy(v - w)}Z' fill='{color}'/>")
        elif style == Chem.BondDir.BEGINDASH:
            for i in range(6):
                z = u + (v - u) * (i + .5) / 6
                w = n * (.012 + .024 * i)
                line(z + w, z - w, color, 2.35)
        elif order == Chem.BondType.TRIPLE:
            for amp in (-.125, 0, .125):
                line(u + amp * n, v + amp * n, color, 2.65)
        elif order == Chem.BondType.DOUBLE and b.IsInRing():
            line(u, v, color, width)
            ring = next(r for r in mol.GetRingInfo().AtomRings()
                        if idx[a] in r and idx[c] in r)
            center = sum(p[names[i]] for i in ring) / len(ring)
            inward = n * (.17 if ((center - u) / d).imag > 0 else -.17)
            line(u + inward + d * .13, v + inward - d * .13, color, width * .9)
        elif order == Chem.BondType.DOUBLE:
            for amp in (-.083, .083):
                line(u + amp * n, v + amp * n, color, width * .91)
        else:
            line(u, v, color, width)
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {WIDTH} {HEIGHT}' "
           "aria-hidden='true' text-anchor='middle' font-family='Arial,Helvetica,sans-serif' "
           "stroke-linecap='round' stroke-linejoin='round'>" +
           ''.join(bonds + labels) + '</svg>')
    ElementTree.fromstring(svg)
    return svg


def build_extra_drawings():
    return {key: _draw(key) for key in KEYS}


if __name__ == '__main__':
    for name in build_extra_drawings():
        print(name, Chem.MolToSmiles(Chem.RemoveHs(_extra(name)[0])))
