# 参与 AIDD 手册

感谢你帮助改进免费的桌面分子速查工具。界面问题、资料纠错和功能建议都有对应的 Issue 表单。提交前请移除个人病历、处方、凭据、私人文件路径和未公开数据。

## 提交资料

1. 写清条目名、版本、字段和复现过程。实验坐标相关问题请附 PDB ID、配体、链、编号和相应的原始文献。
2. 说明来源、链接、版本、记录 ID、再分发许可和实际改动。区分实验事实、计算模型和教学归纳。没有明确再分发依据的原文、译文、表格、制剂图片或临床内容只提交核查入口。
3. 修改药物时同时检查结构、中文通用名、分组、搜索、关联和截图。请查看[数据说明](DATA_SOURCES.md)和[第三方许可](THIRD_PARTY_NOTICES.md)。请勿将数据来源的网页或 API 直接打包。
4. 代码贡献按 MIT 许可提交。请注明新增依赖和它们的许可证。

## 本地测试

按 [README](README.md) 准备 Swift、Python 3.13 与依赖，再用 Node.js 24 运行测试。

```bash
bash build.sh
node tests/check-data.mjs
node tests/check-complexes.mjs
node tests/check-labels.mjs
node tests/check-pocket.mjs
codesign --verify --strict --verbose build/AIDDHandbook.app
```

若更新了 2HYY 坐标或渲染算法，运行 `python scripts/site_model.py` 刷新首页模型，核对 A 链标注、STI、候选接触和页面署名。截图请直接取自公开版，移除个人记录。网站和源码包检查见[发布说明](docs/release.md)。

提交前对照清单，分别检查待提交文件和未追踪文件。新增源码请先确认许可、来源和必要性，再把文件名加入 `scripts/source-files.txt`，每行一个相对路径并按 `LC_ALL=C` 排序。请说明实际运行过哪些测试，哪些环境还没有验证。
