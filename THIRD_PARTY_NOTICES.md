# 公开预览版 · 第三方资料

原创代码和网站代码使用 [MIT 许可](LICENSE)。数据、引用资料及第三方许可另列，软件许可不改变其权利归属。见[数据清单](DATA_SOURCES.md)。

* 在线版的结构检索使用 @rdkit/rdkit 2026.9.3。源自 RDKit MinimalLib 发布包，包含加载器和 Base64 封装的 WebAssembly 模块，遵循 [BSD-3-Clause 许可](online/structure/LICENSE.rdkit.txt)。检索引擎仅在使用结构搜索时加载。
* 蛋白坐标、化学组分和口袋图来自 [wwPDB](https://www.wwpdb.org/about/usage-policies) 档案，适用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。检索服务包括 [RCSB PDB](https://www.rcsb.org/pages/policies) 与 [PDBe](https://www.ebi.ac.uk/pdbe/)。见 [Berman et al., 2000](https://doi.org/10.1093/nar/28.1.235)。界面和官网用项目代码绘制三维图形。首页案例为 [2HYY](https://www.rcsb.org/structure/2HYY)，原研究 [Cowan-Jacob et al., 2007](https://doi.org/10.1107/S0907444906047287)。使用具体条目时请保留 PDB ID、数据服务及原始论文信息。
* 侧链数据、Biopython 署名及 BSD-3-Clause 全文见[氨基酸与药化手册说明](docs/chemistry-sources.md)。教材、论文、ChEBI 词条和第三方网站链接用于核对，链接目标受各自条款约束。
* PubChem 与 DailyMed 由美国国家医学图书馆（NLM）提供。离线资料可能过时、不完整或有误，NLM 未为本项目背书。[NLM 条件](https://www.nlm.nih.gov/databases/download.html)和 [NCBI 政策](https://www.ncbi.nlm.nih.gov/home/about/policies/)要求逐项考虑贡献者权利。公开版不分发标签正文、译文、中文制剂摘要、产品图或原始映射表。
* WHO Collaborating Centre for Drug Statistics Methodology，Oslo, Norway 的 [ATC/DDD 使用条件](https://atcddd.fhi.no/copyright_disclaimer/)限制改编和商业复制分发。本版不提供 ATC 数据集。目录是项目自有的学习导航。
* 构建工具由用户安装，含 [Python](https://docs.python.org/3/license.html)、[RDKit](https://github.com/rdkit/rdkit/blob/master/license.txt)、[NumPy](https://numpy.org/doc/stable/license.html)、[Pillow](https://github.com/python-pillow/Pillow/blob/11.3.0/LICENSE) 及可选 [CairoSVG](https://cairosvg.org/)。这些包不随应用分发。候选接触的距离筛选参考 [ProLIF](https://prolif.readthedocs.io/en/stable/_modules/prolif/interactions/interactions.html) 与 [PLIP](https://github.com/pharmai/plip/blob/master/plip/basic/config.py)，不包含两者代码或分析结果。

## ChEBI 结构归属

ChEBI data is from [ChEBI, EMBL-EBI](https://www.ebi.ac.uk/chebi/) — release 258 (2026-12-17), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Structures were selected by Standard InChIKey and formula, normalized and redrawn. RDKit produced the descriptors and conformers. No endorsement is implied.

具体项目在 `atlas_structures.json` 的 `source` 字段以 `CHEBI:` 标示记录号，点击应用内结构来源可回查。署名适用于所选条目及相应的结构图与缓存。相关使用须保留署名、许可链接和改动说明。详见 [ChEBI 授权页](https://www.ebi.ac.uk/chebi/about#licensing) 与 [EMBL-EBI 使用条件](https://www.ebi.ac.uk/about/terms-of-use/)。
