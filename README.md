# HEC Skins — HyperExController 社区皮肤仓库

HyperExController（HEC）声明式皮肤的公开开发套件、在线工作台与社区皮肤库。合并至 `main` 的皮肤会自动打包并发布至在线目录（`https://dl.hec.fan/skins.json`），供 App 内一键下载。

- **在线皮肤工作台**：[https://studio.hec.fan](https://studio.hec.fan)（零环境免装机，支持本地文件夹热重载、模拟萃取回放、校验与导出 ZIP）
- **完整开发教程**：[中文教程](docs/SKIN_DEVELOPMENT_GUIDE.md) | [English Guide](docs/SKIN_DEVELOPMENT_GUIDE.en.md)（架构、CSS 变量、WebView 性能规范、自定义首页、v1.7 局域网热重载与演示模式）
- **皮肤契约速查**：[docs/SKIN_CONTRACT.md](docs/SKIN_CONTRACT.md)
- **JSON Schema**：[skin.schema.json](skin.schema.json)（可在编辑器中关联 `skin.json` 获取补全与校验）

---

## 5 分钟上手

1. **选择起步模板**
   - 仅改配色与曲线颜色：复制 [`templates/minimal-color/`](templates/minimal-color/)
   - 自定义首页布局：复制 [`templates/custom-home/`](templates/custom-home/)
2. **修改 `skin.json`**
   - 将 `id` 改为唯一标识（`^[a-zA-Z0-9_-]{1,40}$`，不可与内置皮肤 `default`/`light`/`oled`/`barista`/`rose` 重名），并填写 `name`、`version`、`author`、`description`。
   - 若修改了 `id`，同步更新 `theme.css` 中的 `:root[data-skin="<你的id>"]` 选择器。
3. **在 [studio.hec.fan](https://studio.hec.fan) 实时预览**
   - 打开工作台，拖入你的皮肤目录（或点击加载本地目录），在顶栏切换 **待机 / 萃取中 / 弹窗评分 / 1280×800 / 1920×1080** 预览效果。
   - 点击工作台「导出 ZIP」即可生成可直接导入 HEC App 测试的皮肤包。
4. **本地校验（可选，需 Node.js ≥ 18，零第三方依赖）**
   ```bash
   node tools/validate-skin.mjs skins/<你的皮肤id>
   ```
5. **提交 PR 上架社区库**
   - 将皮肤目录放入 `skins/<你的皮肤id>/`，向本仓库 `main` 分支发起 Pull Request。

---

## PR 投稿规范

- **目录范围**：PR 仅允许新增或修改 `skins/<id>/` 内的文件，禁止改动仓库其他路径（CI 会自动拦截）。
- **命名一致**：目录名 `<id>` 必须与 `skins/<id>/skin.json` 中的 `id` 字段完全一致。
- **安全与体积限制**（与 HEC 客户端 `SkinStore.java` 严格对齐）：
  - 推荐在皮肤根目录附带 `preview.webp`（16:10 横屏，建议 `960×600` 或 `1280×800`、≤ **120 KB**，硬上限 **512 KB**，兼容 `preview.png`），供 HEC 在线皮肤弹窗展示；缺失封面仅给 warning 不阻断旧皮肤。
  - 仅允许声明式静态资源：`.json` `.css` `.html` `.svg` `.png` `.jpg` `.jpeg` `.webp` `.woff2` `.woff` `.ttf` `.otf`（**严禁 `.js` / `.mjs`**）。
  - 单文件 ≤ **2 MB**，总大小 ≤ **8 MB**，文件数 ≤ **60**。
  - `home.html` 禁止 `<script>`、`<iframe>`、`on*` 事件属性及危险 URL（详见 [docs/SKIN_CONTRACT.md](docs/SKIN_CONTRACT.md)）。
- **自动审核与发布**：
  - 提交 PR 后，CI（`PR Skin Check`）会自动执行静态校验并在无头 Chromium 中截取 4 张标准场景图（待机/萃取/弹窗/宽屏），将结果回复至 PR 评论区。
  - 维护者审核合并至 `main` 后，`Release Online Skins` 工作流会自动打包全部皮肤并同步至 `ladiosupp/HECrelease` 的 `skins` Release，几分钟内即可在 `dl.hec.fan/skins.json` 与 HEC App 中看到更新。

---

## 仓库结构

```text
HEC-skins/
├── skins/                  # 社区皮肤目录（已收录示例：minimal-amber, custom-compact）
├── templates/              # 起步模板（minimal-color, custom-home）
├── docs/
│   ├── SKIN_DEVELOPMENT_GUIDE.md    # 皮肤开发完整教程（中文）
│   ├── SKIN_DEVELOPMENT_GUIDE.en.md # Skin Development Guide (English)
│   └── SKIN_CONTRACT.md             # 一页式皮肤契约速查
├── skin.schema.json        # skin.json JSON Schema
├── studio/                 # studio.hec.fan 静态站点构建产物（Cloudflare Pages 发布目录）
├── tools/
│   ├── validate-skin.mjs   # 静态校验 + 确定性 ZIP 打包
│   ├── capture-skin.mjs    # Playwright 4 场景无头截图与运行时检查
│   └── build-catalog.mjs   # 批量打包并生成 skins.json 目录清单
└── .github/workflows/
    ├── pr-skin-check.yml   # PR 范围校验、静态校验与自动截图评论
    └── release-skins.yml   # 合并后自动发布至 HECrelease skins Release
```
