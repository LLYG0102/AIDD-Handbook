# 项目网站与源码发布

将这个公开源码目录作为独立仓库。建议仓库名为 `AIDD-Handbook`。首次发布前，请确认代码贡献权属，检查[第三方声明](../THIRD_PARTY_NOTICES.md)、数据字段、许可范围、公开截图及 Git 作者邮箱。只提交白名单中的文件，保留隐藏的 `.github` 目录。切勿将其他开发副本、整个桌面目录、上游下载文件或签名材料推送到远端。

## 本地预览

已经下载完整站点 ZIP 的用户可直接解压，在浏览器中打开 `index.html` 或 `app/index.html`。在线查阅无需 Python、Node.js、数据库、账号或密钥。

从源码重建时，先按 [README](../README.md) 在 macOS 上安装 Python 3.13、依赖和 Xcode 命令行工具。网站生成器复用桌面端的二维绘图和 Swift 拼音转换。激活虚拟环境后，在项目根目录运行以下命令。

```bash
python3.13 scripts/package_site.py
open dist/website/index.html
cd dist
shasum -a 256 -c *.sha256
```

`dist/website` 可直接离线预览。源码 ZIP 是给开发者的构建包。官网 ZIP 是独立静态站点，包含同一份源码下载和校验文件，解压后从 `index.html` 打开。站点模板位于 `site/`，本地模板的下载指向相邻的 `dist/`。请勿单独部署模板。先完成[构建和测试](../CONTRIBUTING.md)，再运行打包命令。上游核对使用[锁定的结构来源](../src/structure_sources.json)及 `src/verify_sources.py`。

开发时运行 `python3.13 scripts/build_web.py` 生成 `site/app/`，可以复用本地公开版构建缓存。正式打包会强制从源数据重新生成。勿手改 `site/app/` 与 `dist/website/`。所有新增源文件都须登记到 `scripts/source-files.txt` 中。

浏览器验证时请分别测试解压后的文件和 HTTP 站点。可在 `dist/website` 内执行 `python3.13 -m http.server 8080 --bind 127.0.0.1`，打开 [本机预览](http://127.0.0.1:8080/app/index.html)。在线地址使用 URL 片段，支持子目录部署。检查搜索、历史、主题、结构检索、导出、对比和口袋链接刷新。选择网站托管服务时保留脚本和 Worker 的同源访问、JavaScript MIME 类型以及 WebAssembly 执行支持。

可选的端到端测试需要 Node.js、Playwright 和 Chromium。在已安装 Playwright 的开发环境中运行 `node tests/check-browser.cjs`。也可以把解压后的官网目录作为第一个参数，或设置 `AIDD_CHROMIUM` 指向已有的 Chromium 程序。测试从官网点击进入在线版，检查本地导航、拼音搜索、收藏、口袋定位、结构匹配、对比与导出。它会检查页面没有向外部发起 HTTP 请求。

## GitHub Pages

使用 GitHub Free 的公共仓库与默认 `github.io` 域名即可免费托管本项目。标准运行器在公共仓库免费。无需自购服务器或域名。自选独立域名另付注册和续费。GitHub Pages 发布站点上限为 1 GB，每月软带宽限制 100 GB。下载量增大后，可以将大文件迁到 GitHub Releases。详见 [Pages 计划](https://docs.github.com/zh/pages/getting-started-with-github-pages/what-is-github-pages)、[限制](https://docs.github.com/zh/pages/getting-started-with-github-pages/github-pages-limits)及 [Actions 计费](https://docs.github.com/zh/billing/concepts/product-billing/github-actions)。

1. 先核对文件。初次从 ZIP 建立本地仓库时，可运行下列命令。已有仓库请跳过初始化。

```bash
git init -b main
git add --pathspec-from-file=scripts/source-files.txt
git diff --cached --check
git ls-files | LC_ALL=C sort | diff -u scripts/source-files.txt -
```

2. 确认公开范围后提交到自己的空白公共仓库的 `main` 分支。检查 GitHub Actions 的 **macOS build and data checks** 是否通过。
3. 选择 **Settings → Pages → Build and deployment → Source → GitHub Actions**。选择 **Actions → Publish project website → Run workflow → main**。工作流只响应手动触发，普通提交不会自动部署。
4. 完成后从工作流的部署输出访问实际地址。默认规则为 `https://<owner>.github.io/<repository>/`。上线时页头按钮会指向实际的 GitHub 仓库。检查中英文切换、手机布局、口袋视图、隐私说明和源码下载。记录版本、提交号、校验值与页面地址。
5. 若使用 Releases，将源码 ZIP 和同名 SHA-256 文件作为附件，注明平台、依赖、内容范围和本地签名状态。GitHub 自动生成的源码归档与项目打包脚本的 ZIP 元数据不同，请分别校验。

## 更新

改动数据先补原始记录和使用条件，再更新构象、骨架、截图和数字。修改 `VERSION` 时同时更新构建号、双语 README、更新记录和网站的版本及下载文件名。重新测试并打包，从同一已核对提交运行网站发布工作流。源码更新后需要重新编译。项目暂未集成应用内自动更新。
