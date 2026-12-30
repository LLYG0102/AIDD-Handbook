# 浏览器结构检索

在「结构搜索」粘贴单行 SMILES，按 Enter。点击吲哚、阿司匹林或伊马替尼示例也可以直接检索。按钮可以在子结构命中和全部药物的相似度排序间切换。向下滚动可继续浏览。点击结果查看药物，使用「＋」把条目加入对比。

## 检索口径

- 输入按 RDKit 的分子 SMILES 解析。子结构使用 `get_substruct_match`，开启 `useChirality`。结果图仅标记每个命中的一种匹配方式。输入未指定立体构型时不会自动推断。暂不支持 SMARTS。单次输入限制为 512 个字符、160 个解析后的原子。
- 相似性采用考虑手性的 Morgan 位指纹，半径 2、长度 2048 位。Tanimoto 系数为共同置位数除以并集置位数。计算使用原始精度，界面显示三位小数。两种检索都按系数降序排列，同分优先展示规范 SMILES 相同的条目。只有规范 SMILES 相同才显示「相同结构」。
- 盐、质子化、互变异构及未指定立体中心都可能改变命中和排序。这里不自动去盐或枚举不同形式。结构接近不代表药效相同。
- 查询只在当前页面使用。引擎不把输入写入链接、历史记录或持久存储，不发送到服务器。应用的药物历史由独立功能处理。首次检索会加载同站引擎。HTTP(S) 站点通过独立 Worker 计算，直接双击本地网页时改为在主线程分批计算。

## 依赖与核对

结构引擎使用官方 [RDKit MinimalLib / RDKit.js](https://github.com/rdkit/rdkit/tree/Release_2026_09_3/Code/MinimalLib)，固定 [@rdkit/rdkit 2026.9.3](https://registry.npmjs.org/@rdkit/rdkit/-/rdkit-2026.9.3.tgz)。随包保留 [BSD-3-Clause 许可证全文](LICENSE.rdkit.txt)及[原始声明](https://github.com/rdkit/rdkit/blob/Release_2026_09_3/license.txt)。

`vendor/RDKit_minimal.js` 是发行包的加载器。`vendor/wasm.js` 保存从同一包的 `dist/RDKit_minimal.wasm` 原始字节转换的 Base64，供离线预览使用。运行时按需解码，未更改二进制内容。

| 文件 | 校验值 |
| --- | --- |
| npm 包完整性 | `sha512-95tRQOv/ouVdi132vuLJGiTFhBWkfCM3bTANHWd6l7cBroilbkNfrfpaKiSMuiELy2i98TF1gRnlBTaedbXXqw==` |
| JS 加载器 SHA-256 | `e6ba26be4e7c14935fade921d7576cb9a4f81741ad7575cc3e69435bf9330ed8` |
| 解码后 WASM SHA-256 | `64836395649f16aa1247341f0ec6b2fabb023fd86f2e6a70744559c472e38dfb` |

在源码根目录使用 Node.js 24 运行 `node online/structure/check.mjs`，离线核对依赖、错误输入、零命中、吲哚匹配数、高亮绘图和伊马替尼相似度排名。更新结构库版本或药物集合后请先独立复核相应基准。
