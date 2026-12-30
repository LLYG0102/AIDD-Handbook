"""Offline functional-group cards and local RDKit substructure queries.

The patterns describe motifs, not mutually exclusive compound classes.
SMILES shows a single example; matches can include additional substituents.
Class references: Moss, Smith & Tavernier, Pure Appl. Chem. 67 (1995),
1307–1375, https://doi.org/10.1351/pac199567081307.
"""

from rdkit import Chem


_IUPAC = 'https://iupac.qmul.ac.uk/class/'
_OPEN = 'https://openstax.org/books/organic-chemistry/pages/'
_UCLA = 'https://www.chem.ucla.edu/~harding/IGOC/A/'
_SOURCES = {
    'O': _IUPAC + 'alcoh.html',
    'N': _IUPAC + 'oneN.html',
    'NN': _IUPAC + 'nNs.html',
    'S': _IUPAC + 'SSeTe.html',
    'chain': _IUPAC + 'hydro.html',
    'ring': _IUPAC + 'rings.html',
    'carbonyl': _IUPAC + 'aldke.html',
    'acid': _IUPAC + 'carba.html',
    'peptide': _OPEN + '26-4-peptides-and-proteins',
    'thiols': _OPEN + '18-7-thiols-and-sulfides',
    'aromatic': _OPEN + '15-5-aromatic-heterocycles-pyridine-and-pyrrole',
    'heteroN': _OPEN + '24-9-heterocyclic-amines',
    'rings': 'https://may.chem.uh.edu/teach-files/Heterocycles.pdf#page=2',
    'urea': 'https://www.ebi.ac.uk/chebi/CHEBI:16199',
    'guanidine': 'https://www.ebi.ac.uk/chebi/CHEBI:48551',
    'acetal': 'https://goldbook.iupac.org/terms/view/A00062/html',
    'arylX': _UCLA + 'aryl_halide.html',
    'alkylX': _UCLA + 'alkyl_halide.html',
}

# Exclude amides, amidines and their sulfur counterparts from the amine
# patterns. Each query accepts a free base and its directly protonated form.
def _amine(n):
    core = f'[$([NX3H{3-n}+0]),$([NX4H{4-n}+]);!$(N-C=[N,O,S])]'
    return core + '(-[#6])' * (n-1) + '-[#6]'


# Formyl or carbon-substituted carbonyl: discriminate from urea/carbonates.
_ACYL = '[CX3;H1,$(C-[#6])](=[OX1])'
_NONACYL = '[#6;!$([#6]=[O,N,S])]'
_CYCLE = '[' + ','.join('$(%s)' % ('[CX4]1' + '[CX4]' * (n-1) + '1')
                        for n in range(3, 9)) + ']'

# key, Chinese name, English name, search terms, representative SMILES,
# SMARTS, recognition cue, short explanation, source code, related entries
_CARDS = {
    '含氧': [
        ('alcohol', '醇羟基', 'Alcohol', '羟基 伯醇 仲醇 叔醇 乙醇 OH hydroxyl',
         'CCO', '[CX4]-[OX2H1]', '饱和碳上连有 –OH',
         '先看羟基旁的碳。乙醇的羟基连在饱和碳上，苯酚的羟基直接连在芳环上。', 'O', 'phenol ether thiol'),
        ('phenol', '酚', 'Phenol', '酚羟基 苯酚 酚盐 phenolate ArOH',
         'Oc1ccccc1', '[c;$(c1ccccc1)]-[OX2H1,O-]', '苯环上的碳直接连接羟基',
         '苯酚的氧直接连在苯环上。苯甲醇中间多一个亚甲基，属于醇。图鉴也标出酚氧负离子。', 'O', 'alcohol phenyl ether'),
        ('ether', '醚', 'Ether', '醚键 二甲醚 甲氧基 烷氧基 环醚 ROR',
         'COC', _NONACYL + '-[OX2H0]-' + _NONACYL, '两个碳通过一个氧相连',
         '二甲醚的氧两侧各连一个甲基。若氧的一侧直接连接酰基，则要进一步辨认酯等结构。', 'O', 'alcohol ester epoxide'),
        ('epoxide', '环氧基', 'Epoxide', '环氧乙烷 环氧化物 三元环醚 oxirane',
         'C1CO1', '[OX2]1[CX4][CX4]1', '三元环内有一个氧和两个饱和碳',
         '环氧乙烷是最简单的例子。数环原子时把氧也算进去，两个碳之间还有一根单键。', 'O', 'ether cyclo'),
        ('acetal', '缩醛', 'Acetal', '缩酮 二甲氧基甲烷 ketal',
         'COCOC', _NONACYL + '-[OX2]-[CX4;!$(C(-O)(-O)-[!#6])]-[OX2]-' + _NONACYL,
         '同一饱和碳连接两个 –OR',
         '两个氧都继续连到碳。若其中一个变为 –OH，则要区分半缩醛。这里把缩酮也归入广义缩醛。', 'acetal', 'ether aldehyde ketone'),
    ],
    '含氮': [
        ('amine', '伯胺', 'Primary amine', '一级胺 氨基 乙胺 氨基团 NH2',
         'CCN', _amine(1), '中性形式为 R–NH₂',
         '伯胺氮直接连一个碳和两个氢。乙酰胺也有 –NH₂，但其氮连在羰基碳上，属于酰胺。', 'N', 'secamine amn amd'),
        ('secamine', '仲胺', 'Secondary amine', '二级胺 二甲胺 NH',
         'CNC', _amine(2), '中性形式为 R₂NH',
         '数氮直接相连的碳。二甲胺有两个甲基和一个 N–H，两个碳也可以属于同一个环。', 'N', 'amine amn pyrrol'),
        ('amn', '叔胺', 'Tertiary amine', '三级胺 三甲胺 三甲基铵 叔胺盐 NR3',
         'CN(C)C', _amine(3), '中性形式为 R₃N',
         '中性叔胺氮连三个碳，没有 N–H。质子化后氮多连一个氢，仍只有三个碳取代基。', 'N', 'secamine quat amd'),
        ('quat', '季铵', 'Quaternary ammonium', '季铵盐 四甲基铵 四级铵 NR4+',
         'C[N+](C)(C)C', '[NX4+](-[#6])(-[#6])(-[#6])-[#6]', '带正电的氮直接连四个碳',
         '季铵氮的四个位置都连着碳。质子化叔胺也带正电，但有一个位置连氢。', 'N', 'amn secamine'),
        ('gua', '胍基', 'Guanidino group', '胍 胍鎓 胍盐 精氨酸 guanidine guanidinium',
         'NC(=N)N', '[NX3]-[CX3](=[NX2,NX3+])-[NX3]', '中心碳直接连接三个氮',
         '中性胍常写作 HN=C(NH₂)₂。把中心的 C=NH 换成 C=O，得到的是脲的骨架。', 'guanidine', 'amidine urea'),
        ('amidine', '脒基', 'Amidine', '脒 乙脒 羧脒 amidinium',
         'CC(=N)N', '[CX3;H1,$(C-[#6])](=[NX2,NX3+])-[NX3]', '同一碳上有 C=N 和 C–N',
         '乙脒的中心碳连两个氮和一个甲基。胍的相应位置有三个氮，酰胺则含 C=O。', 'NN', 'gua amd'),
        ('nitrile', '氰基', 'Nitrile', '腈 腈基 乙腈 碳氮三键 cyano CN C#N',
         'CC#N', '[#6]-[CX2]#[NX1]', 'R–C≡N，三键末端为氮',
         '沿骨架向外看，先遇到碳，再遇到三键末端的氮。若三键两端都是碳，则是炔键。', 'N', 'alkyne nitro'),
        ('nitro', '硝基', 'Nitro group', '硝基甲烷 硝基化合物 NO2',
         'C[N+](=O)[O-]', '[#6]-[N+](=[OX1])-[O-]', '碳连接 –NO₂ 的氮',
         '常用结构式在氮上标正电，在一个氧上标负电。硝酸酯中碳与氮之间另有一个氧。', 'N', 'nitrile amine'),
    ],
    '含硫': [
        ('thiol', '巯基', 'Thiol', '硫醇 乙硫醇 半胱氨酸 thiolate sulfhydryl SH',
         'CCS', _NONACYL + '-[SX2H1,SX1-]', '碳连接 –SH 或 –S⁻',
         '半胱氨酸的游离侧链末端是巯基。两个半胱氨酸形成二硫键后，连接处可看到 S–S。', 'thiols', 'disulfide sulfide alcohol'),
        ('sulfide', '硫醚', 'Thioether', '二甲硫醚 甲硫基 硫代醚 sulfide',
         'CSC', _NONACYL + '-[SX2H0+0]-' + _NONACYL, '两个碳以 C–S–C 相连',
         '硫醚的二价硫两侧各连一个碳。若硫上还直接连有氧，可进一步辨认亚砜或砜。', 'S', 'sulfoxide sulfone ether'),
        ('disulfide', '二硫键', 'Disulfide', '二硫化物 二硫桥 胱氨酸 二甲基二硫 disulphide S-S',
         'CSSC', '[#6]-[SX2]-[SX2]-[#6]', '两个硫以单键直接相连',
         '从一个碳沿骨架走到另一个碳，中间经过两个相邻的硫。蛋白质的二硫桥常连接两个半胱氨酸残基。', 'thiols', 'thiol sulfide'),
        ('sulfoxide', '亚砜', 'Sulfoxide', '二甲基亚砜 DMSO sulphoxide',
         'CS(C)=O', '[#6]-[SX3](~[OX1])-[#6]', '硫直接连两个碳和一个氧',
         '二甲基亚砜中的两个甲基共享同一个硫。数硫上直接连接的氧，可以区分亚砜和砜。', 'S', 'sulfide sulfone'),
        ('sulfone', '砜', 'Sulfone', '二甲基砜 磺酰基 sulphone sulfonyl',
         'CS(C)(=O)=O', '[#6]-[SX4](=O)(=O)-[#6]', '两个碳夹着 –S(=O)₂–',
         '硫连接两个氧和两个碳。若有一侧由碳换成氮，就要考虑磺酰胺。', 'S', 'sulfoxide sul'),
        ('sul', '磺酰胺', 'Sulfonamide', '甲磺酰胺 磺酰氨基 磺胺 sulphonamide SO2NH2',
         'CS(N)(=O)=O', '[#6]-[SX4](=O)(=O)-[#7]', '磺酰基与氮直接相连',
         '先找到带两个氧的硫，再确认 S–N 键。普通羧酰胺的氮直接连接羰基碳。', 'S', 'sulfone amd'),
    ],
    '羰基': [
        ('coo', '羧酸', 'Carboxylic acid', '羧基 乙酸 乙酸根 羧酸根 羧酸盐 carboxylate COOH COO-',
         'CC(=O)O', _ACYL + '-[OX2H1,OX1-]', '同一碳连有 =O 和 –OH',
         '乙酸的羟基氧直接连到羰基碳。失去该质子后成为乙酸根，两种形式都计入这里。', 'acid', 'ester amd alcohol'),
        ('amd', '酰胺', 'Amide', '羧酰胺 肽键 酰胺键 乙酰胺 peptide carboxamide CONH',
         'CC(N)=O', _ACYL + '-[NX3]', '羰基碳与氮直接相连',
         '在肽链中，前一个残基的羰基碳和后一个残基的氮以酰胺键相连，这根键就是肽键。', 'peptide', 'amine urea lactam'),
        ('ester', '羧酸酯', 'Carboxylic ester', '酯基 酯键 乙酸乙酯 酯 COO ester',
         'CC(=O)OCC', _ACYL + '-[OX2]-' + _NONACYL, '羰基碳连接 –O–C',
         '乙酸乙酯的羰基与乙基之间隔着一个氧。羧酸的对应位置是 –OH，醚键两侧则没有这个羰基。', 'acid', 'coo ether lactone'),
        ('aldehyde', '醛基', 'Aldehyde', '乙醛 醛 甲酰基 CHO formyl',
         'CC=O', '[CX3;H2,$([CH]-[#6])]=[OX1]', '醛的羰基碳直接连氢',
         '乙醛的羰基碳连一个甲基和一个氢。甲醛的羰基碳连两个氢。', 'carbonyl', 'ketone coo acetal'),
        ('ketone', '酮羰基', 'Ketone', '酮基 酮 丙酮 carbonyl',
         'CC(=O)C', '[#6]-[CX3](=[OX1])-[#6]', '羰基碳直接连两个碳',
         '丙酮中的羰基两侧各有一个甲基。酮的羰基碳上没有直接相连的氢。', 'carbonyl', 'aldehyde amd ester'),
        ('urea', '脲基', 'Urea', '脲 尿素 瓜氨酸 脲键 carbamide',
         'NC(=O)N', '[NX3]-[CX3](=[OX1])-[NX3]', '同一个羰基连接两个氮',
         '脲的骨架可写成 N–C(=O)–N。氨基甲酸酯在对应的两个位置上分别连接氮和氧。', 'urea', 'gua carbamate amd'),
        ('carbamate', '氨基甲酸酯', 'Carbamate', '氨基甲酸乙酯 氨酯 urethane',
         'CCOC(N)=O', '[NX3]-[CX3](=[OX1])-[OX2]-' + _NONACYL, '羰基两侧分别是氮和氧',
         '沿着 N–C(=O)–O–C 找到氨基甲酸酯。脲的中心羰基两侧都是氮。', 'N', 'urea ester amd'),
        ('lactone', '内酯', 'Lactone', '环酯 环状酯 γ-丁内酯 cyclic ester',
         'O=C1OCCC1', _ACYL + '@[OX2]@' + _NONACYL, '酯的 C(=O)–O 键处于环内',
         'γ-丁内酯的五元环包含羰基碳和单键氧。与羰基碳双键相连的氧在环外。', 'acid', 'ester lactam'),
        ('lactam', '内酰胺', 'Lactam', '环酰胺 环状酰胺 吡咯烷酮 cyclic amide',
         'O=C1NCCC1', _ACYL + '@[NX3]', '酰胺的 C(=O)–N 键处于环内',
         '内酰胺的羰基碳和酰胺氮都在同一环上。若羰基碳位于含氮环外，仅凭环氮被酰化还不能归为内酰胺。', 'N', 'amd lactone pyrrol'),
    ],
    '烃与卤素': [
        ('alkane', '烷基', 'Alkyl group', '烷 烷烃 甲基 乙基 异丙基 叔丁基 直链 支链 alkane',
         'CC(C)C', '[$([CX4H3;!R]),$([CX4;!R]-[CX4;!R])]', '饱和开链碳骨架',
         '甲基和乙基是简单的烷基。这里用末端甲基或两个相邻的非环饱和碳来标出这类片段。', 'chain', 'cyclo alkene alkylhal'),
        ('cyclo', '环烷基', 'Cycloalkyl group', '环烷烃 环己基 环丙基 环己烷 饱和碳环 cycloalkane',
         'C1CCCCC1', _CYCLE, '由饱和碳构成的环',
         '环己烷的六个环原子全是饱和碳。这里标出三至八元饱和碳环，环内有氮或氧的杂环另列。', 'ring', 'alkane phenyl piperidine'),
        ('alkene', '碳碳双键', 'Alkene', '烯烃 烯基 烯键 丙烯 乙烯基 vinyl C=C',
         'CC=C', '[CX3]=[CX3]', '两个碳之间有一根非芳香双键',
         '丙烯的双键连接两个碳。苯环虽可画成交替单双键，芳香键在这里单独归类。', 'chain', 'alkyne alkane phenyl'),
        ('alkyne', '碳碳三键', 'Alkyne', '炔烃 炔基 乙炔基 丙炔 ethynyl C#C',
         'CC#C', '[CX2]#[CX2]', '三键的两端都是碳',
         '丙炔中三键末端的碳连一个氢。腈也有三键，但其中一端为氮。', 'chain', 'nitrile alkene'),
        ('phenyl', '苯环', 'Benzene ring', '苯 苯基 芳香环 芳基 芳烃 phenyl benzene arene',
         'c1ccccc1', 'c1ccccc1', '六个芳香碳组成一个环',
         '沿六元环逐个数，所有位置都是碳。若其中一个位置换成氮，就是吡啶骨架。', 'ring', 'pyr cyclo phenol'),
        ('halogen', '芳基卤素', 'Aryl halide', '芳卤 芳基卤化物 卤代芳烃 氟苯 氯苯 溴苯 碘苯 haloarene ArX',
         'Fc1ccccc1', 'c-[F,Cl,Br,I]', '卤素直接连芳环碳',
         '氟苯中氟与芳环碳直接相连。苄氯的氯与芳环之间隔着 –CH₂–，归入烷基卤化物。', 'arylX', 'alkylhal phenyl'),
        ('alkylhal', '烷基卤素', 'Alkyl halide', '卤代烷 卤代烃 烷基卤化物 氯乙烷 haloalkane',
         'CCCl', '[CX4]-[F,Cl,Br,I]', '卤素直接连饱和碳',
         '判断时只看与卤素直接相连的碳。氯乙烷和苄氯的氯都连在饱和碳上。', 'alkylX', 'halogen alkane'),
    ],
    '环系': [
        ('pyrrol', '吡咯烷', 'Pyrrolidine', '四氢吡咯 脯氨酸 N-酰化吡咯烷 pyrrolidine ring',
         'N1CCCC1', '[NX3,NX4]1[CX4][CX4][CX4][CX4]1', '五元饱和环，四碳一氮',
         '看环内的五根单键。即使环氮在环外连着酰基，吡咯烷骨架仍然存在，此时氮还属于酰胺。', 'rings', 'pyrrole piperidine amd'),
        ('piperidine', '哌啶', 'Piperidine', '六氢吡啶 六元含氮环',
         'N1CCCCC1', '[NX3,NX4]1[CX4][CX4][CX4][CX4][CX4]1', '六元饱和环，五碳一氮',
         '哌啶比吡咯烷多一个环碳。与吡啶相比，两者都是六元含氮环，哌啶的环内全是单键。', 'rings', 'pyrrol pyr piperazine'),
        ('piperazine', '哌嗪', 'Piperazine', '对二氮杂环己烷 六氢吡嗪 1,4-二氮杂环己烷',
         'N1CCNCC1', '[NX3,NX4]1[CX4][CX4][NX3,NX4][CX4][CX4]1', '六元饱和环，氮在 1、4 位',
         '从一个环氮走到另一个环氮，任一方向都经过两个碳。若其中一个氮换成氧，就是吗啉骨架。', 'rings', 'morpholine piperidine'),
        ('morpholine', '吗啉', 'Morpholine', '1,4-氧氮杂环己烷 吗啉环',
         'O1CCNCC1', '[OX2]1[CX4][CX4][NX3,NX4][CX4][CX4]1', '六元饱和环，氧和氮相对',
         '氧和氮占据六元环的 1、4 位。环内氧原子的两侧都接饱和碳，局部也能看到醚键。', 'rings', 'piperazine ether'),
        ('pyrrole', '吡咯', 'Pyrrole', '芳香五元含氮环 氮杂环戊二烯',
         'c1cc[nH]c1', 'n1cccc1', '五元芳环，四碳一氮',
         '母体吡咯的氮带一个氢，孤对电子参与芳香体系。吡咯烷有相同的环原子组成，但环内全是单键。', 'aromatic', 'pyrrol indole imi'),
        ('imi', '咪唑', 'Imidazole', '咪唑鎓 组氨酸 1,3-二唑 imidazolium',
         'c1c[nH]cn1', 'n1cncc1', '五元芳环，氮在 1、3 位',
         '中性咪唑的两个氮隔着一个碳。带氢的氮将孤对电子用于芳香体系，另一个氮可接受质子。', 'heteroN', 'pyrazole pyrrole pyr'),
        ('pyrazole', '吡唑', 'Pyrazole', '邻二氮唑 1,2-二唑',
         'c1cn[nH]c1', 'n1nccc1', '五元芳环，两个氮直接相邻',
         '吡唑有一根环内 N–N 键。咪唑的两个氮之间隔着一个碳。', 'rings', 'imi pyrrole'),
        ('indole', '吲哚', 'Indole', '苯并吡咯 色氨酸 benzopyrrole',
         'c1ccc2[nH]ccc2c1', 'c1ccc2nccc2c1', '苯环与吡咯环共用一条边',
         '先找到六元苯环，再检查稠合的五元环。吲哚的氮紧邻两个环共享的一个碳。', 'rings', 'pyrrole phenyl'),
        ('pyr', '吡啶', 'Pyridine', '氮苯 吡啶鎓 吡啶环 pyridinium',
         'c1ccccn1', 'n1ccccc1', '六元芳环，五碳一氮',
         '吡啶氮的孤对电子位于环平面内，可以接受质子。吡咯氮的孤对电子则参与芳香体系。', 'aromatic', 'pyrrole pyrimidine piperidine'),
        ('pyrimidine', '嘧啶', 'Pyrimidine', '1,3-二嗪 间二氮苯',
         'n1cnccc1', 'n1cnccc1', '六元芳环，氮在 1、3 位',
         '沿较短的环路径走，两个氮之间只有一个碳。咪唑也有 1、3 位氮，但它是五元环。', 'rings', 'pyr imi'),
        ('furan', '呋喃', 'Furan', '氧杂环戊二烯 呋喃环',
         'c1ccoc1', 'o1cccc1', '五元芳环，四碳一氧',
         '呋喃的氧是环的一部分。相同环大小、相同位置改为硫时，得到噻吩骨架。', 'rings', 'thiophene pyrrole oxazole'),
        ('thiophene', '噻吩', 'Thiophene', '硫杂环戊二烯 噻吩环',
         'c1ccsc1', 's1cccc1', '五元芳环，四碳一硫',
         '噻吩的硫位于芳环内。噻唑也含有硫，但五元环内另有一个氮。', 'rings', 'thiazole furan sulfide'),
        ('thiazole', '噻唑', 'Thiazole', '1,3-噻唑 硫氮杂环',
         's1cncc1', 's1cncc1', '五元芳环，硫和氮在 1、3 位',
         '从硫出发，经过一个碳就到氮。若硫与氮直接相邻，该环应归为异噻唑。', 'rings', 'oxazole thiophene thiadiazole'),
        ('thiadiazole', '1,3,4-噻二唑', '1,3,4-Thiadiazole', '噻二唑 硫二唑 乙酰唑胺 thiadiazole',
         's1cnnc1', 's1cnnc1', '五元芳环含一个硫和两个相邻的氮',
         '以硫为 1 位，沿环依次经过碳、氮、氮、碳。两个氮直接相连，硫两侧紧邻的都是碳。', 'rings', 'thiazole pyrazole'),
        ('oxazole', '噁唑', 'Oxazole', '恶唑 1,3-噁唑 1,3-恶唑 氧氮杂环',
         'o1cncc1', 'o1cncc1', '五元芳环，氧和氮在 1、3 位',
         '氧和氮在较短的环路径上相隔一个碳。若二者直接相邻，该环应归为异噁唑。', 'rings', 'thiazole furan'),
    ],
}


def build_handbook():
    """Build a fresh, JSON-serializable dictionary. Fail early on invalid cards."""
    cards = {}
    for category, rows in _CARDS.items():
        for key, cn, en, aliases, smiles, smarts, feature, text, ref, links in rows:
            molecule, query = Chem.MolFromSmiles(smiles), Chem.MolFromSmarts(smarts)
            if key in cards or not molecule or not query or not molecule.HasSubstructMatch(query):
                raise ValueError(f'Check handbook entry {key}: {smiles} / {smarts}')
            cards[key] = dict(cn=cn, en=en, className=category, aliases=aliases,
                              smiles=smiles, smarts=smarts, feature=feature, text=text,
                              source=_SOURCES[ref], related=links.split())
    for key, row in cards.items():
        if any(k not in cards or k == key for k in row['related']):
            raise ValueError(f'Invalid handbook cross-reference from {key}')
    for key, positives, negatives in [
        ('phenol', ['Oc1ccccc1','[O-]c1ccccc1'], ['OCc1ccccc1','Oc1ccncc1','O=c1cc(O)c2ccccc2o1']),
        ('amine', ['CN','C[NH3+]'], ['CC(N)=O','CNC','CNC(=N)N']),
        ('amd', ['CC(N)=O','O=C1NCCC1'], ['NC(N)=O','NC(=O)OC']),
        ('coo', ['CC(=O)O','CC(=O)[O-]'], ['CC(=O)OC']),
        ('imi', ['c1c[nH]cn1','c1c[nH]c[nH+]1'], ['c1c[nH]nc1'])
    ]:
        q = Chem.MolFromSmarts(cards[key]['smarts'])
        for smiles in positives + negatives:
            assert Chem.MolFromSmiles(smiles).HasSubstructMatch(q) == (smiles in positives), (key, smiles)
    return cards
