# 从分子到实验坐标

分子二维图由 RDKit 绘制，分子量、cLogP、TPSA、氢键供体与受体数按所示形式计算。三维计算构象由 ETKDGv3 与 MMFF 优化得到，不能代替晶体结构。未指定的立体中心不能由展示构象确定。

## 来源与处理

公开版的 713 条结构记录中，385 条来自 [wwPDB CCD](https://www.wwpdb.org/about/usage-policies)（CC0 1.0）。其余 328 条来自 [ChEBI, EMBL-EBI](https://www.ebi.ac.uk/chebi/) 第 258 版（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。从原始标识筛选结构，按分子式与完整 Standard InChIKey 复核，以 RDKit 规范化、计算性质、生成三维构象和重绘。QDN、QI9 省略桥头氮的立体标签，保留指定的碳手性中心和完整 Standard InChIKey。构象展示不确定立体中心时仅代表一个例子。

ChEBI 原始结构状态分为 CHECKED 260 项、OK 45 项和 SUBMITTED 23 项。后者在结构入口另作提示。这些状态描述上游记录，不表明临床审校程度。PubChem CID 仅作外链标识。按键名查阅 [结构与逐项编号](../src/atlas_structures.json)、[上游版本与 SHA-256](../src/structure_sources.json) 和[验证程序](../src/verify_sources.py)。

若要独立核对，按来源文件清单准备同版 components.cif.gz、structures.tsv.gz、structure_registry.tsv.gz，放入 data-cache/upstream 目录。在安装依赖后运行 `python -B src/verify_sources.py data-cache/upstream`。在线地址可能已换版，版本不符时程序会中止。原始下载文件不随包分发。普通构建不需要它们。

## 从完整蛋白到局部口袋

完整视图显示结构文件首个实验模型里可以追踪的蛋白链。官网只显示人 ABL 激酶域 A 链和配体，切到口袋时只渲染部分邻近残基。以 [2HYY](https://www.rcsb.org/structure/2HYY) 为例，配体 STI 位于 A 链 600。为便于定位，概览将配体绘于主链之前。局部视图中 Met318 与配体的 2.94 Å 是两个重原子间的距离，虚线仅表示候选接触。请结合[原论文](https://doi.org/10.1107/S0907444906047287)核查。

- **完整蛋白**　[protein_traces.py](../src/protein_traces.py) 读取 PDB 首个模型中有 Cα 坐标的蛋白链，用 Cα 和可用的羰基氧确定卡通带走向，按 [HELIX、SHEET](https://www.wwpdb.org/documentation/file-format-content/format33/sect5.html) 标记二级结构。遇到链终止、缺失 Cα 或主链连接不连续时分段，保留作者编号和插入码。可单独查看某条链，所选配体按原坐标叠绘。视图不补缺口，不生成晶体对称拷贝或[生物学组装体](https://pdb101.rcsb.org/learn/guide-to-understanding-pdb-data/biological-assemblies)。
- **局部口袋**　[pockets.py](../src/pockets.py) 选取一个配体实例，保留最近重原子距配体不超过 4.2 Å 的常规氨基酸和锌，省略水、氢和其他辅因子。近邻视图按距离和投影分布选取少量邻居，表面模式显示局部范德华球面。配体分层绘制，距离取自三维坐标。**最近距离与满足相互作用条件的原子对距离可能不同。**

### 如何阅读相互作用

[contacts.py](../src/contacts.py) 将原始 PDB 的原子名、元素和坐标与口袋逐一核对。配体按 CCD 重原子连接图、氢数和非芳香键级匹配，用 RDKit 的 Lipinski 规则判定供受体，蛋白按主链和侧链原子名分类。每个残基的每类接触仅列最近的合格原子对。

| 类型 | 本版筛选条件 | 记录数 |
| --- | --- | --- |
| 候选氢键 | N/O 供受体互补，距离 2.3–3.5 Å。两端各自与相连重原子形成的夹角均 ≥90° | 714 |
| 疏水接触 | 两个仅邻接碳或氢的碳原子，相距 3.2–4.0 Å | 1,332 |
| 锌近邻 | 配体 N、O 或 S 距 Zn 1.7–2.8 Å | 8 |

氢键与锌近邻的距离上限参考 [ProLIF](https://prolif.readthedocs.io/en/stable/_modules/prolif/interactions/interactions.html)，疏水接触上限参考 [PLIP](https://github.com/pharmai/plip/blob/master/plip/basic/config.py)。本项目仅按重原子筛选，没有拟合氢的位置，也未枚举质子化与互变异构状态。缺失原子、组氨酸状态和水桥都可能影响判读。**连线仅表示几何候选，不能证明成键或亲和力。** 本版 7 个口袋无候选，仍可查看近邻。

## 维护缓存

从项目根目录运行。修改 SMILES 时用 `python -B src/atlas_models.py` 补齐计算构象，家族模板变化时运行 `python -B src/scaffolds.py`。更新实验资料时请在新目录下载，避免复用不同版本的文件。

```bash
CACHE_DIR=data-cache/pdb-new
python -B src/refresh_pockets.py "$CACHE_DIR"
# 检查失败下载、版本及覆盖范围，再用同一批文件依次重建三份缓存
python -B src/pockets.py "$CACHE_DIR"
python -B src/protein_traces.py "$CACHE_DIR"
python -B src/contacts.py "$CACHE_DIR"
node tests/check-complexes.mjs
node tests/check-labels.mjs
node tests/check-pocket.mjs
bash build.sh
node tests/check-data.mjs
```

常规构建无需下载。[prepare.py](../src/prepare.py) 将 `pockets.json.gz` 和 `contacts.json.gz` 合入本地化学数据，[complex_assets.py](../src/complex_assets.py) 将 `protein_traces.json.gz` 按 PDB ID 拆分为 `traces/<pid>.js`，打开结构时按需加载。`check-complexes.mjs` 检查全景与口袋的坐标对应关系和候选原子对，`check-pocket.mjs` 检查取景与刚性变换，`check-data.mjs` 核对构建后的数据关联。实验模型质量与生物学意义仍需回查原文。
