# HEC 皮肤契约速查表（Skin Contract）

基于 `SkinStore.java`、`skin.js` 与 `control.js` 整理的一页式声明式皮肤契约。完整开发教程请参阅：[中文完整教程](SKIN_DEVELOPMENT_GUIDE.md) | [English Guide](SKIN_DEVELOPMENT_GUIDE.en.md)。

## 1. 打包与安全规则（同 `SkinStore.java`）

| 规则项 | 约束 |
| --- | --- |
| `id` 格式 | `^[a-zA-Z0-9_-]{1,40}$`，且不可与内置皮肤重名（不区分大小写：`default`、`light`、`oled`、`barista`、`rose`） |
| 必填字段 | `skin.json` 必须位于根目录（或唯一顶层子目录内），必填 `id`、`name` |
| 后缀白名单 | `.json` `.css` `.html` `.svg` `.png` `.jpg` `.jpeg` `.webp` `.woff2` `.woff` `.ttf` `.otf`（**严禁 `.js`/`.mjs`**） |
| 路径安全 | 仅相对路径，禁止 `/` 或 `\` 开头、禁止 `..`、禁止 `\`，解压后须落在皮肤目录内 |
| 体积与数量 | 单文件 ≤ **2 MB**，解压总大小 ≤ **8 MB**，总文件数 ≤ **60**（自动忽略 `__MACOSX/` 与 `.DS_Store`） |
| `homeHtml` 消毒 | 禁止 `<script> <iframe> <object> <embed> <link> <style> <meta> <base> <form> <noscript> <template>`、禁止 `on*` 事件属性、禁止 `javascript:` / `vbscript:` / `data:text/html` URL |

## 2. `skin.json` 清单与 `canvas` 键

顶层字段：`id`*、`name`*、`nameEn`、`version`、`author`、`description`、`colorScheme` (`dark`|`light`)、`themeColor`、`designW` (默认 `1280`)、`designH` (默认 `800`)、`themeCss`、`homeHtml`、`homeCss`、`assets`（局域网热重载拉取额外字体/图片时的相对路径数组）、`canvas`。

`canvas` 可选覆盖项（未填项自动继承 `DEFAULT_CANVAS`）：
- **曲线色（12）**：`raw` `raw2` `decaid` `target` `cmd` `press` `press2` `mflow` `temp` `vec` `vecdn` `weight`
- **主图 chrome（8）**：`grid` `axis` `halo` `bandTxt` `nowLine` `nowTxt` `stepAltA` `stepAltB`
- **弹窗迷你图（3）**：`popGrid` `popSplit` `popAxis`
- **编辑器图表（4）**：`edtGrid` `edtSplit` `edtHandle` `edtHandleStroke`
- **回放图表（2）**：`replayGrid` `replayAxis`
- **阶段胶囊 `phasePill`（6 组 `[bg, fg]`）**：`stage1` `stage2` `stage3` `dumping` `soak` `idle`

## 3. 数据绑定字段（`data-hec-bind` / `data-hec-show` / `data-hec-hide`）

`publishSkinState()` 发布以下 **30** 个状态键（23 文本 + 7 布尔，`null`/`undefined` 在 `data-hec-bind` 中渲染为 `—`）：

- **连接与机态**：`state`（机态文案）、`stateRaw`（原始机态如 `idle`/`espresso`）、`connState`（`idle`/`ok`/`err` 等）、`connLabel`（主机地址或「未连接」）、`sleepLabel`（「休眠」/「唤醒」）
- **曲线与目标**：`algMode`（控制模式）、`curveName`（曲线名）、`curveTag`（曲线摘要）、`targetTemp`（目标温度 `92.0`）、`targetWeight`（目标液重 `36.0`）
- **实时遥测**：`time`（计时 `0:00.0`）、`weight`（秤重）、`flow`（杯流/均值）、`pressure`（压力）、`temp`（混合温度）、`mflow`（机流）、`phase`（阶段名）、`trendAng`（趋势倾角如 `12°`）、`waterMm`（水位如 `42.5 mm`）
- **磨豆机**：`grinderName`、`grinderGap`、`grinderUnit`、`grinderRpm`
- **布尔显隐（适合 `data-hec-show` / `data-hec-hide`）**：`isHx`、`extracting`、`locked`、`asleep`、`connected`、`hasGrinder`、`takeover`

> 文案国际化：支持 `data-i18n="<key>"` 与 `data-i18n-title="<key>"`，挂载 `homeHtml` 时自动翻译。

## 4. 交互动作（`data-hec-action`，共 16 个）

| 分类 | 动作名 | 说明 |
| --- | --- | --- |
| 曲线 | `pick-curve` / `new-curve` / `edit-curve` | 打开选曲线弹窗 / 新建曲线 / 编辑当前曲线 |
| 温度拨盘 | `temp-up` / `temp-down` / `temp-keypad` | 温度 + / - / 弹出数字键盘 |
| 液重拨盘 | `weight-up` / `weight-down` / `weight-keypad` | 液重 + / - / 弹出数字键盘（HX 模式下锁定提示） |
| 控制与系统 | `tare` / `conn` / `alg-mode` / `sleep` / `grinder` / `settings` / `mode-replay` | 秤去皮 / 连接地址 / 切换控制模式 / 休眠唤醒 / 磨豆机开关 / 打开设置 / 切到回放模式 |

## 5. 宿主插槽（`data-hec-slot`，共 3 个）

将宿主复合节点（保留 Canvas 与事件监听）迁入 `homeHtml`：
- `data-hec-slot="charts"`：迁入 `#boxFlow`、`#boxPress`、`#boxMerge`
- `data-hec-slot="takeover"`：迁入 `#takeoverBanner`
- `data-hec-slot="grinder"`：迁入 `#cardGrinder`

## 6. 根状态属性（写入 `#skinHome`，共 7 个）

供 `home.css` 用属性选择器切换样式（如 `#skinHome[data-hec-extracting="1"]`）：
- `data-hec-state`（`stateRaw || 'idle'`）
- `data-hec-conn`（`connState || 'idle'`）
- `data-hec-hx`（`1` / `0`）
- `data-hec-extracting`（`1` / `0`）
- `data-hec-locked`（`1` / `0`）
- `data-hec-weight-locked`（`1` / `0`，`locked || isHx`）
- `data-hec-asleep`（`1` / `0`）

## 7. 校验与打包命令

```bash
node tools/validate-skin.mjs <skin-dir-or-zip> [--pack <out.zip>]
```

## 8. 渲染性能与热重载注意事项

- **Android WebView `backdrop-filter` 禁忌**：严禁在图表容器（`.chartbox` / `.hec-chartbox`）、8Hz 刷新卡片/顶栏及全屏遮罩（`.modal-dim` / `.arm-dim`）上使用 `backdrop-filter`，禁止在 `body` 上使用 `background-attachment: fixed`。
- **局域网热重载 `_dev_live`**：使用 App「开发者调试」局域网热重载时，`data-skin` 会变为 `_dev_live`；建议 `theme.css` 使用 `:root` 或同时写 `:root[data-skin="<id>"], :root[data-skin="_dev_live"]`。
