"""Keyboard-accessible, atom-aligned handbook links for the residue SVGs."""
from xml.etree import ElementTree as ET

from extra_draw import D_SERIES, KEYS, PARA, _extra
from link_draw import SMILES, _link
from residues import AMINO, HEIGHT, ION, WIDTH, _molecule, _x, _y

RESIDUES = (*AMINO, *(k + '2' for k in ION), *KEYS, *SMILES)
# These names follow the existing 2D templates. No pixel coordinates are stored.
_LINK_NAMES = {
    'sar': 'PREV N CNM CA C O OXT HA HB',
    'hyp': 'PREV N CD CG OH CB CA C O OXT HA',
}
_RING = 'CG CD1 CD2 CE1 CE2 CZ'


def _positions(key):
    if key in SMILES:
        _, pts, _ = _link(key)
        if key in _LINK_NAMES:
            names = _LINK_NAMES[key].split()
        else:
            names = ['PREV', 'N', *(f'B{i}' for i in range(len(pts) - 5)), 'C', 'O', 'OXT']
        return dict(zip(names, pts, strict=True))
    return (_extra(key) if key in KEYS else _molecule(key))[2]


def _regions(key, pos):
    """Each region is (handbook ID, local Chinese name, member atom names)."""
    code = D_SERIES.get(key, key.removesuffix('2'))
    zones = []

    def add(group, title, atoms):
        zones.append((group, title, atoms.split()))

    if code == 'D':
        add('coo', '侧链羧酸根' if key == 'D2' else '侧链羧酸', 'CG OD1 OD2')
    elif code == 'E':
        add('coo', '侧链羧酸根' if key == 'E2' else '侧链羧酸', 'CD OE1 OE2')
    elif code == 'N':
        add('amd', '侧链酰胺', 'CG OD1 ND2')
    elif code == 'Q':
        add('amd', '侧链酰胺', 'CD OE1 NE2')
    elif code == 'H':
        add('imi', '咪唑鎓环' if key == 'H2' else '咪唑环', 'CG ND1 CD2 CE1 NE2')
    elif code in ('K', 'orn', 'dap', 'dab'):
        terminal = {'K': 'NZ', 'orn': 'NE', 'dap': 'NG', 'dab': 'ND'}[code]
        add('amine', '质子化的侧链伯胺' if key == 'K2' else '侧链伯胺', terminal)
    elif code == 'R':
        add('gua', '胍鎓基' if key == 'R2' else '胍基', 'NE CZ NH1 NH2')
    elif code == 'cit':
        add('urea', '脲基', 'NE CZ OZ NH2')
    elif code in ('S', 'T'):
        add('alcohol', '醇羟基', 'CB OG' if code == 'S' else 'CB OG1')
    elif code == 'C':
        add('thiol', '去质子化的巯基' if key == 'C2' else '巯基', 'CB SG')
    elif code == 'M':
        add('sulfide', '硫醚', 'CG SD CE')
    elif code == 'W':
        add('indole', '吲哚环', 'CG CD1 CD2 NE1 CE2 CE3 CZ2 CZ3 CH2')
    elif code in ('P', 'hyp'):
        add('pyrrol', '吡咯烷骨架', 'CA CB CG CD N')
        if code == 'hyp':
            add('alcohol', '环上醇羟基', 'OH')
    elif code == 'cha':
        add('cyclo', '环己基', _RING)
    elif code in ('phg', 'hph'):
        add('phenyl', '苯环', ('CB' if code == 'phg' else 'CD') + ' AR1 AR2 AR3 AR4 AR5')
    elif code in ('F', 'Y') or code in PARA:
        add('phenyl', '苯环', _RING)
        if code == 'Y':
            add('phenol', '酚氧负离子' if key == 'Y2' else '酚羟基', 'OH')
        elif code == 'f4cn':
            add('nitrile', '氰基', 'X NX')
        elif code == 'f4me':
            add('alkane', '对位甲基', 'X')
        elif code in PARA:
            add('halogen', '芳环上的' + {'F': '氟', 'Cl': '氯', 'Br': '溴'}[PARA[code]], 'X')
    if 'CNM' in pos:
        add('alkane', '氮上的甲基', 'CNM')
    if code == 'aib':
        add('alkane', '上方甲基', 'CB2')
    # Remaining carbons are the aliphatic chain, where present. Gly has H at CB.
    used = {name for _, _, atoms in zones for name in atoms}
    used.update(('N', 'PREV', 'C', 'O', 'OXT', 'CA', 'HA', 'HB'))
    if code == 'G':
        used.add('CB')
    rest = [name for name in pos if name not in used]
    if rest:
        assert all(n.startswith(('C', 'B')) for n in rest), (key, rest)
        zones.insert(0, ('alkane', '亚甲基链' if code in SMILES else '烷基片段', rest))
    # In a residue, the two amide links are at the stars, not across Cα.
    # Keep the pyrrolidine ring clickable but let the amide N take precedence.
    add('amd', '主链酰胺氮与肽键', 'N PREV')
    add('amd', '主链羰基与肽键', 'C O OXT')
    return zones


def _centers(root, pos):
    # Each renderer writes the anchor glyph first, then its H, index and charge.
    pts = {atom: [(_x(z), _y(z))] for atom, z in pos.items()}
    owner = None
    for t in root.findall('{*}text'):
        x = float(t.get('x'))
        y = float(t.get('y')) - .35 * float(t.get('font-size'))
        z = complex(x, y - (4 if t.text == '*' else 0))
        nearest = min(pts, key=lambda atom: abs(z - complex(*pts[atom][0])))
        if abs(z - complex(*pts[nearest][0])) < .1:
            owner = nearest
        else:
            assert owner and t.text in ('H', '2', '3', '+', '−'), (t.text, z)
        pts[owner].append((x, y))
    return pts


def _hull(points):
    # A padded convex outline also makes ring interiors and bonds clickable.
    padded = set()
    for x, y in points:
        for dx, dy in ((-21,-9),(-9,-21),(9,-21),(21,-9),
                       (21,9),(9,21),(-9,21),(-21,9)):
            padded.add((max(1, min(WIDTH-1, round(x+dx, 1))),
                        max(1, min(HEIGHT-1, round(y+dy, 1)))))

    def chain(seq):
        out = []
        for p in seq:
            while len(out) > 1 and _cross(out[-2], out[-1], p) <= 0:
                out.pop()
            out.append(p)
        return out[:-1]

    ordered = sorted(padded)
    return chain(ordered) + chain(reversed(ordered))


def _cross(a, b, p):
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])


def _inside(p, poly):
    return all(_cross(a, b, p) >= 0 for a, b in zip(poly, poly[1:] + poly[:1]))


def _decorate(key, svg):
    root = ET.fromstring(svg)
    if any(n.get('class') == 'hotspot' for n in root):
        return svg
    assert root.get('viewBox') == f'0 0 {WIDTH} {HEIGHT}'
    pos = _positions(key)
    pts = _centers(root, pos)
    polygons, pieces, targets = [], [], {}
    for group, name, atoms in _regions(key, pos):
        points = [pt for a in atoms for pt in pts[a]]
        poly = _hull(points)
        # Aib's upper methyl sits close to the vertical N-star bond. Keep
        # its leftmost H clickable without redirecting clicks on that bond.
        if key == 'aib' and 'N' in atoms:
            edge = round((_x(pos['N']) + min(x for x, _ in pts['CB2'])) / 2, 1)
            poly = [(min(edge, x), y) for x, y in poly]
        polygons.append((group, poly))
        targets.update((point, group) for point in points)
        d = 'M' + 'L'.join(f'{x:g},{y:g}' for x, y in poly) + 'Z'
        title = '查看' + name
        pieces.append(f"<path class='hotspot' data-group='{group}' role='button' tabindex='0' "
                      f"aria-label='{title}' title='{title}' fill='transparent' "
                      f"pointer-events='all' d='{d}'><title>{title}</title></path>")
    # Check the uppermost target at every labeled atom, charge and attached H.
    for pt, expected in targets.items():
        actual = next((g for g, poly in reversed(polygons) if _inside(pt, poly)), None)
        assert actual == expected, (key, pt, expected, actual)
    for group, poly in polygons:
        midpoint = tuple(sum(coords)/len(poly) for coords in zip(*poly))
        assert next(g for g, q in reversed(polygons) if _inside(midpoint, q)) == group, key
    svg = svg.replace("aria-hidden='true'", "role='group' aria-label='肽链内残基的官能团'", 1)
    updated = svg.replace('</svg>', ''.join(pieces) + '</svg>')
    checked = ET.fromstring(updated)
    assert len([a for a in checked if a.get('class') == 'hotspot']) == len(pieces)
    return updated


def decorate(svg_map):
    """Modify only residue drawings, leaving other handbook and drug SVGs untouched."""
    for key in RESIDUES:
        if key in svg_map:
            svg_map[key] = _decorate(key, svg_map[key])
    return svg_map


if __name__ == '__main__':
    from residues import build_residues
    from extra_draw import build_extra_drawings
    from link_draw import build_link_drawings

    drawings = build_residues() | build_extra_drawings() | build_link_drawings()
    assert len(drawings) == 62 and drawings.keys() == set(RESIDUES)
    decorate(drawings)
    assert decorate(drawings.copy()) == drawings
    print('Checked', len(drawings), 'residue SVGs and',
          sum(svg.count("class='hotspot'") for svg in drawings.values()), 'interactive regions.')
