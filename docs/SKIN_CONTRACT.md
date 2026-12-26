# HEC 皮肤契约速查表（Skin Contract）

基于 `SkinStore.java`、`skin.js` 与 `control.js` 整理的一页式声明式皮肤契约。

## 1. 打包与安全规则（同 `SkinStore.java`）

| 规则项 | 约束 |
| --- | --- |
| `id` 格式 | `^[a-zA-Z0-9_-]{1,40}$`，且不可与内置皮肤重名（不区分大小写：`default`、`light`、`oled`、`barista`、`rose`） |
| 必填字段 | `skin.json` 必须位于根目录（或唯一顶层子目录内），必填 `id`、`name` |
| 后缀白名单 | `.json` `.css` `.html` `.svg` `.png` `.jpg` `.jpeg` `.webp` `.woff2` `.woff` `.ttf` `.otf`（**严禁 `.js`/`.mjs`**） |
| 路径安全 | 仅相对路径，禁止 `/` 或 `\` 开头、禁止 `..`、禁止 `\`，解压后须落在皮肤目录内 |
| 体积与数量 | 单文件 ≤ **2 MB**，解压总大小 ≤ **8 MB**，总文件数 ≤ **60**（自动忽略 `__MACOSX/` 与 `.DS_Store`） |
| `homeHtml` 消毒 | 禁止 `<script> <iframe> <object> <embed> <link> <style> <meta> <base> <form> <noscript> <template> <svg> <math> <foreignobject> <set> <animate> <animatemotion> <animatetransform> <use> <feimage>`、禁止 `on*`/`id`/`srcdoc` 属性、禁止 `javascript:` / `vbscript:` / `data:` 危险 URL（含 `poster`） |

## 2. `skin.json` 清单与 `canvas` 键

顶层字段：`id`*、`name`*、`nameEn`、`version`、`author`、`description`、`colorScheme` (`dark`|`light`)、`themeColor`、`designW` (默认 `1280`)、`designH` (默认 `800`)、`themeCss`、`homeHtml`、`homeCss`、`standbyHtml`、`standbyCss`、`minAppVer`、`preview`、`canvas`。

> **封面规范（在线皮肤弹窗展示）**：建议在皮肤根目录提供 `preview.webp`（兼容 `preview.png`），**16:10 横屏**，建议分辨率 `960×600` 或 `1280×800`，建议体积 **≤ 120 KB**（硬上限 512 KB，仅允许 `.webp`/`.png` 且校验图片文件头）。`skin.json` 可选显式声明 `"preview": "preview.webp"`；未声明时构建器会自动探测根目录 `preview.webp` / `preview.png`，上传为 `<id>-preview.webp`（或 `.png`）资产，并在 `skins.json` 对应条目自动写入 `preview`（`https://dl.hec.fan/file/hec/skins/<id>-preview.webp`）与 `previewFallback`（GitHub Release 备用源）字段。缺失封面时校验器仅输出温和 warning，不阻断旧皮肤。

`canvas` 可选覆盖项（未填项自动继承 `DEFAULT_CANVAS`）：
- **曲线色（12）**：`raw` `raw2` `decaid` `target` `cmd` `press` `press2` `mflow` `temp` `vec` `vecdn` `weight`
- **主图 chrome（8）**：`grid` `axis` `halo` `bandTxt` `nowLine` `nowTxt` `stepAltA` `stepAltB`
- **弹窗迷你图（3）**：`popGrid` `popSplit` `popAxis`
- **编辑器图表（4）**：`edtGrid` `edtSplit` `edtHandle` `edtHandleStroke`
- **回放图表（2）**：`replayGrid` `replayAxis`
- **阶段胶囊 `phasePill`（6 组 `[bg, fg]`）**：`stage1` `stage2` `stage3` `dumping` `soak` `idle`

## 3. 数据绑定字段（`data-hec-bind` / `data-hec-show` / `data-hec-hide`）

`publishSkinState()` 发布以下 **34** 个状态键（25 文本 + 9 布尔，`null`/`undefined` 在 `data-hec-bind` 中渲染为 `—`）：

- **连接与机态**：`state`（机态文案）、`stateRaw`（原始机态如 `idle`/`espresso`）、`connState`（`idle`/`ok`/`err` 等）、`connLabel`（主机地址或「未连接」）、`sleepLabel`（「休眠」/「唤醒」）
- **曲线与目标**：`algMode`（控制模式）、`curveName`（曲线名）、`curveTag`（曲线摘要）、`targetTemp`（目标温度 `92.0`）、`targetWeight`（目标液重 `36.0`）、`fav1Name` / `fav2Name`（常用 1/2 曲线名，空位返回「空位」）、`fav1Empty` / `fav2Empty`（布尔，是否为空位）、`activeFav`（整数 `0` / `1` / `2`，当前选中是否命中常用 1/2）
- **实时遥测**：`time`（计时 `0:00.0`）、`weight`（秤重）、`flow`（杯流/均值）、`pressure`（压力）、`temp`（混合温度）、`mflow`（机流）、`phase`（阶段名）、`trendAng`（趋势倾角如 `12°`）、`waterMm`（水位如 `42.5 mm`）
- **磨豆机与智萃**：`grinderName`、`grinderGap`、`grinderUnit`、`grinderRpm`、`equipLabel`（「智萃已开启」/「开启智萃」）、`equipTool`（当前识别萃取工具名）
- **布尔显隐（适合 `data-hec-show` / `data-hec-hide`）**：`isHx`、`extracting`、`locked`、`asleep`、`connected`、`hasGrinder`、`takeover`、`equipOn`、`hasEquipTool`

> 文案国际化：支持 `data-i18n="<key>"` 与 `data-i18n-title="<key>"`，挂载 `homeHtml` 时自动翻译。

## 4. 交互动作（`data-hec-action`，共 21 个）

| 分类 | 动作名 | 说明 |
| --- | --- | --- |
| 曲线 | `pick-curve` / `select-fav-1` / `select-fav-2` / `new-curve` / `edit-curve` / `import-curve-share` | 打开选曲线弹窗 / 一键切换常用 1 / 一键切换常用 2 / 新建曲线 / 编辑当前曲线 / 分享码下载曲线 |
| 温度拨盘 | `temp-up` / `temp-down` / `temp-keypad` | 温度 + / - / 弹出数字键盘 |
| 液重拨盘 | `weight-up` / `weight-down` / `weight-keypad` | 液重 + / - / 弹出数字键盘（HX 模式下锁定提示） |
| 智萃 | `equip-open` / `equip-toggle` / `equip-tools` | 开启并打开智萃弹窗 / 切换智萃开或关 / 打开萃取工具档案列表 |
| 控制与系统 | `tare` / `conn` / `alg-mode` / `sleep` / `grinder` / `review-score` / `settings` / `mode-replay` | 秤去皮 / 连接地址 / 切换控制模式 / 休眠唤醒 / 磨豆机开关 / 最近杯末评分 / 打开设置 / 切到回放模式 |

## 5. 宿主插槽（`data-hec-slot`，共 4 个）

将宿主复合节点（保留 Canvas 与事件监听）迁入 `homeHtml`：
- `data-hec-slot="charts"`：迁入 `#boxFlow`、`#boxPress`、`#boxMerge`
- `data-hec-slot="takeover"`：迁入 `#takeoverBanner`
- `data-hec-slot="grinder"`：迁入 `#cardGrinder`
- `data-hec-slot="bean"`：迁入 `#cardBean`

## 6. 根状态属性（写入 `#skinHome`，共 8 个）

供 `home.css` 用属性选择器切换样式（如 `#skinHome[data-hec-extracting="1"]`）：
- `data-hec-state`（`stateRaw || 'idle'`）
- `data-hec-conn`（`connState || 'idle'`）
- `data-hec-hx`（`1` / `0`）
- `data-hec-extracting`（`1` / `0`）
- `data-hec-locked`（`1` / `0`）
- `data-hec-weight-locked`（`1` / `0`，`locked || isHx`）
- `data-hec-asleep`（`1` / `0`）
- `data-hec-equip`（`1` / `0`，智萃开关状态）
- `data-hec-active-fav`（`0` / `1` / `2`，当前选中曲线命中的常用位）
- `data-hec-fav1-empty` / `data-hec-fav2-empty`（`1` / `0`，常用 1/2 是否为空位）

同时写入以下无单位数值 CSS 自定义属性（供纯 CSS 指针表盘与进度条使用，非数值时自动移除）：
- `--hec-num-ready`（恒为 `1`，用于兼容旧版宿主降级）
- `--hec-num-pressure` / `--hec-num-mflow` / `--hec-num-flow` / `--hec-num-temp` / `--hec-num-weight` / `--hec-num-target-weight` / `--hec-num-target-temp`

## 7. 自定义待机页契约（`standbyHtml` / `standbyCss` / `minAppVer`）

可选覆盖全屏纯黑待机覆盖层（`#skinStandby`），未声明或加载/消毒为空时自动回落内置黑底 `HEC` + 时钟日期待机页：
- **样式挂载**：`standbyCss` 挂载于独立 `<link id="hecSkinStandbyCss">`，仅在待机页可见期间生效。
- **消毒规则**：与 `homeHtml` 同款（禁脚本/`<svg>`/`<math>`/`id`/`on*`/危险 URL）；**禁止 `data-hec-slot`、忽略 `data-hec-action`**（待机页单点固定返回首页并防穿透）。
- **待机绑定白名单（11 键，用于 `data-hec-bind`）**：`clock`、`clockHm`、`clockSec`、`date`、`weekday`、`state`、`stateRaw`、`asleep`、`connected`、`temp`、`waterMm`。
- **兼容版本声明**：`minAppVer`（格式如 `"1.71"` 或 `"1.71.0"`），随 `skins.json` 透传供客户端拦截不兼容安装；同时 `skins.json` 自动透传 `hasCustomStandby`。

## 8. 校验与打包命令

```bash
node HyperExController/tools/skin-kit/validate-skin.mjs <skin-dir-or-zip> [--pack <out.zip>]
```
