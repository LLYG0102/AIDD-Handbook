<p align="center"><img src="site/assets/icon.svg" width="84" alt="AIDD 手册"></p>
<h1 align="center">AIDD 手册 · AIDD Handbook</h1>
<p align="center">从氨基酸侧链查到官能团，再从药物结构走进实验结合口袋。</p>
<p align="center">免费开源 · 浏览器在线版 · Apple 芯片 macOS 15+ 桌面版 · 0.9.3 公开预览</p>

**[在线使用](https://llyg0102.github.io/AIDD-Handbook/app/index.html)** · [项目官网](https://llyg0102.github.io/AIDD-Handbook/) · [伊马替尼结合口袋示例](https://llyg0102.github.io/AIDD-Handbook/app/index.html#/complex/2HYY?drug=imatinib&pocket=1)

[English](README.en.md) · [资料来源](DATA_SOURCES.md) · [第三方许可](THIRD_PARTY_NOTICES.md) · [参与贡献](CONTRIBUTING.md) · [官网与发布](docs/release.md)

AIDD 手册是一款面向药学和计算药物设计学习者的桌面速查工具。读论文时，用桌面小卡查看氨基酸的侧链 pKa 和疏水性。点开任一条目，展开窗口可以对齐结构、检索药物或旋转蛋白。内置资料无需联网，收藏、最近查阅和主题偏好保存在本机。

![氨基酸结构与侧链性质](site/assets/amino.png)

## 浏览器在线版

在项目官网选择「在线使用」，默认打开标准氨基酸简表。点顶栏「工作台」可查看最近查阅、收藏和各模块入口。Windows 用户也可以解压完整官网 ZIP，双击 `app/index.html` 离线使用。源码 ZIP 需要先[构建网站](docs/release.md)。

- 用 Ctrl / ⌘ + K 全局查找。可输入 `ymtn`、`Tyr`、`CML`、`EGFR`、`2HYY` 或 `MW < 300`。按药物名、靶点、分类树或疾病索引继续浏览。
- [结构搜索](online/structure/README.md)支持 SMILES 子结构匹配与相似性排名。在结果中选取多种药物，打开结构和属性对比。图形和 CSV 直接从浏览器导出。
- 可以分享具体条目、对比或口袋里的原子对。历史、收藏和主题保存在当前浏览器，未与桌面版同步。结构检索、生成图片和表格均在本机执行。每个复合物的蛋白坐标按需载入，外部资料链接需联网。
- [网页版源代码](online/shell.js)负责浏览器功能，药品结构与条目来自和 macOS 公开版相同的资料。当前优先适配电脑屏幕，建议宽度至少 1024 像素。

## 三条查询路线

- **从氨基酸找到药物。** 按 ⌘K 搜索 Tyr。在酪氨酸二维图上点侧链末端的羟基，进入「酚」条目，再查看带有该基团的药物。未锁定 pH 时，重新打开条目恢复到 7.4。
- **从名字或疾病找到药物。** 在药物图鉴中输入拼音首字母 `ymtn`，按回车打开伊马替尼。也可以滚动浏览全部药名，按字母定位，查看最近记录，或从疾病索引逐级浏览并选择多个药物对比。
- **从实验结构定位配体。** 搜索 `2HYY`，打开「复合物」，选择 A 链，进入结合口袋。点击 Met318 查看对应原子对。左键旋转，右键平移，滚轮缩放，双击复位。

| 官能团与环系 | 药物结构与相关资料 |
| --- | --- |
| [![药化手册](site/assets/groups.png)](site/assets/groups.png) | [![伊马替尼](site/assets/drug.png)](site/assets/drug.png) |

![2HYY 局部结合口袋与候选相互作用](site/assets/complex.png)

## 公开版的范围

| 模块 | 收录 |
| --- | --- |
| 氨基酸 | 20 种标准、35 种扩展条目，7 种标准侧链有电离模型 |
| 药化手册 | 50 个基团和环系，可从二维图跳转 |
| 药物与疾病 | 713 个药物结构，73 个学习专题。说明书通过 DailyMed 原文入口查找 |
| 实验结构 | 300 种药物关联 318 个 PDB 条目，提供 324 个本地结合口袋 |

**仅供教学与科研检索。** 疾病关联并不等于获批适应证。公开版不含中文制剂用量摘要。离线资料可能不准确或过时，请勿据此诊断、选药或调整剂量。虚线代表符合几何条件的候选接触，不能证明成键和亲和力。[如何解读结构](docs/structure-data.md)

## 本地构建

当前提供源码 ZIP，需自行编译。需要 Apple 芯片 Mac、macOS 15 以上（含 15）、Xcode 命令行工具及原生 Python 3.13。先用 `xcode-select --install` 安装缺少的开发工具，解压源码后在含 `build.sh` 的目录执行：

```bash
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install --only-binary=:all: -r requirements.txt
bash build.sh
open build/AIDDHandbook.app
```

首次安装依赖需要联网。常规构建使用仓库内的资料，成品运行无需 Python。应用使用本机临时签名，尚未进行 Apple 公证。没有 Windows 或 Intel Mac 安装包。公开版使用独立的偏好设置，便于和本地完整版共存。

## 数据与贡献

原创软件及网站代码按 [MIT](LICENSE) 开源。wwPDB 档案数据适用 CC0 1.0。ChEBI data is from [ChEBI, EMBL-EBI](https://www.ebi.ac.uk/chebi/) (release 258, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))，项目筛选、规范化并重绘了结构。Biopython 署名及疏水性标度许可见[氨基酸资料](docs/chemistry-sources.md)。PubChem、DailyMed 由美国国家医学图书馆（NLM）提供，NLM 未为本项目背书。

欢迎通过 Issues 报告界面或资料问题。请附版本、分子编号和公开出处，避免提交个人病历、私人资料或未发表的研究数据。
