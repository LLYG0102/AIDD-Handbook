# 氨基酸和药化手册的来源

核对日期为 2026-12-30。下文分别说明数值、结构、说明文字和检索链接的处理方式。标度的版权声明和再分发条件附在本页末尾，请在源代码与应用中一起保留。

## 55 种氨基酸

| 数据 | 来源及处理方法 |
| --- | --- |
| 20 种标准氨基酸 | [library.js](../src/library.js) 按项目中的侧链分组组织名称、缩写和关联项。 |
| 7 个侧链 pKa | Asp、Glu、His、Cys、Tyr、Lys 采用 [Thurlkill 等，2006](https://doi.org/10.1110/ps.051840806) 的封端五肽实验，温度 25 °C，KCl 浓度 0.1 M。Arg 胍基采用 [Fitch 等，2015](https://doi.org/10.1002/pro.2647) 的测量结果。逐项对照原文摘要中的数值，项目自行实现电离比例估算。 |
| 20 个疏水性指数 | [Kyte 与 Doolittle，1982](https://doi.org/10.1016/0022-2836%2882%2990515-0) 提出标度。公开版采用 [Biopython 1.85 的 ProtParamData.kd](https://github.com/biopython/biopython/blob/biopython-185/Bio/SeqUtils/ProtParamData.py#L1-L18) 数据，逐个字母核对 20 项，保留项目的排列。该文件允许选择 BSD-3-Clause。 |
| 35 种扩展条目 | 保留 [PubChem](https://pubchem.ncbi.nlm.nih.gov/) 的 CID 供跳转。各 CID 的 InChIKey 通过 [PUG REST](https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest) 与本地游离分子的 RDKit 计算结果逐项核对，35 项全部相符。核对只覆盖所指结构，未验证全部别名及用途。 |

pKa 记录限于上述实验报告中的单项测量事实。包内没有论文原表、摘要或译文。有关事实与表达的区分可参阅[美国版权局说明](https://www.copyright.gov/help/faq/faq-protect.html)。不同国家和地区的保护范围可能有差别。实际蛋白环境可能改变电离平衡。扩展条目未录入同口径的侧链 pKa 和疏水性指数。

PubChem 由美国国家医学图书馆（NLM）下属的 NCBI 提供。链接对应的在线记录可能更新，离线信息可能有误或过时。NLM 未认可或推荐本项目。公开版扩展氨基酸条目只保存指向 PubChem 的标识符，不收录其网页、图片或提供方注释。参阅 [NLM 数据使用条件](https://www.nlm.nih.gov/databases/download.html)。

## 50 张药化卡片

[handbook.py](../src/handbook.py) 为每个片段保留示例 SMILES、匹配用 SMARTS、中文识别提示与参考链接。卡片依据局部成键方式讲解，按项目的六组分类和交叉引用组织。构建时，程序检查 50 个示例能否命中对应规则，另对容易混淆的结构做正负例检查。一个分子可同时命中多个规则。

- 官能团名称可向 [IUPAC 化合物类别词汇表](https://doi.org/10.1351/pac199567081307) 和 [Gold Book](https://doi.org/10.1351/goldbook.A00062) 核对。
- 其他参考入口包括 [ChEBI 的脲](https://www.ebi.ac.uk/chebi/CHEBI:16199) 与[胍基](https://www.ebi.ac.uk/chebi/CHEBI:48551)、[OpenStax 有机化学](https://openstax.org/details/books/organic-chemistry)、[UCLA 术语表](https://www.chem.ucla.edu/~harding/IGOC/A/aryl_halide.html) 和[休斯敦大学杂环讲义](https://may.chem.uh.edu/teach-files/Heterocycles.pdf#page=2)。包内提供核对链接，未嵌入这些教材或网站的正文、插图和 PDF。
- 比较示例引用的三项实验结构为 [4G0C](https://www.rcsb.org/structure/4G0C)、[4PH9](https://www.rcsb.org/structure/4PH9) 和 [1IEP](https://www.rcsb.org/structure/1IEP)。请从条目查看实验原文。

## 结构和图像如何生成

[models.py](../src/models.py) 按残基编码或结构式建立游离分子，生成封端肽段的示意构象。二维图由本地绘图代码构建。分子式和摩尔质量按游离形式计算。药化卡片的六组对照、三种配体及其他卡片按结构式绘制，构建过程不再读取旧的 `fragments.json` 图像缓存。计算构象用于观察连接和立体关系，实验坐标的来源另见[结构说明](structure-data.md)。

## Biopython 1.85 许可附录

以下条款适用于上述疏水性标度列。保留[源文件署名](https://github.com/biopython/biopython/blob/biopython-185/Bio/SeqUtils/ProtParamData.py#L1-L4)与项目所选的 [BSD 3-Clause 许可](https://github.com/biopython/biopython/blob/biopython-185/LICENSE.rst#L35-L62)。应用运行及构建均不需安装 Biopython。

```text
Copyright 2003 Yair Benita. All rights reserved.

BSD 3-Clause License

Copyright (c) 1999-2024, The Biopython Contributors
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors
   may be used to endorse or promote products derived from this software
   without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
