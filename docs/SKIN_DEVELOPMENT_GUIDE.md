# HyperExController（HEC）皮肤开发完整指南

> **语言 / Language**：简体中文 | [English](SKIN_DEVELOPMENT_GUIDE.en.md)
>
> 适用版本：**HyperExController v1.7+** · 配套工作台：[studio.hec.fan](https://studio.hec.fan) · 契约速查：[SKIN_CONTRACT.md](SKIN_CONTRACT.md) · JSON Schema：[skin.schema.json](../skin.schema.json)

---

## 1. 架构概览与设计原则

HEC 采用**纯声明式、零脚本（Zero-JS）**的皮肤架构。所有自定义皮肤均在安全沙箱内运行，既支持低门槛换色，也支持深度重构控制首页布局，同时绝不干扰咖啡机控制律与真机通信链路。

### 1.1 两种开发模式

| 层次 | 所需文件 | 能力范围 | 适合场景 |
| --- | --- | --- | --- |
| **Level 1：主题配色皮肤** | `skin.json` + `theme.css` | 全局 UI 配色、字体、圆角/阴影/边框、所有 Canvas 曲线与阶段胶囊配色 | 快速换肤（如暗色琥珀、浅色日间、OLED 纯黑、柔光玻璃） |
| **Level 2：自定义首页皮肤** | `skin.json` + `theme.css` + `home.html` + `home.css` | 除全局换色外，完全重构「控制模式」主界面排版，复用实时数据、按钮动作与宿主图表 | 吧台大屏、极简紧凑屏、竖屏/异形屏专属布局 |

### 1.2 安全与容错机制

- **严禁脚本**：ZIP 导入、在线安装、局域网热重载及资源拦截层均仅放行声明式静态资源白名单，彻底禁止 `.js` / `.mjs`；`home.html` 挂载前经 `DOMParser` 消毒，剥离脚本标签、内联事件与危险 URL。
- **独立资产通道**：外部皮肤解压后存放在 App 私有目录 `files/skins/<id>/`，通过 WebView `shouldInterceptRequest` 映射至 `https://appassets.androidplatform.net/skins/<id>/...`。
- **3 秒启动安全期防锁死**：自定义皮肤启动后有 3 秒安全观察期（`hec_skin_boot_pending`）。若期间发生未捕获异常或页面未完成启动即崩溃，下次打开会自动回退到 `default` 默认皮肤，不会锁死 App。

---

## 2. 目录结构与 `skin.json` 清单规范

### 2.1 推荐目录结构

```text
my-skin/
├── skin.json          # 必填：皮肤清单与 Canvas 调色板
├── theme.css          # 推荐：全局主题样式（作用于全部页面与弹窗）
├── home.html          # 可选：自定义控制首页 HTML 片段（仅 Level 2）
├── home.css           # 可选：自定义首页专用样式（仅在 homeHtml 生效时加载）
├── preview.webp       # 推荐：16:10 在线皮肤封面图（960x600 或 1280x800，≤120KB，兼容 preview.png）
└── assets/            # 可选：图片、SVG 图标或自定义字体（.webp/.png/.svg/.woff2 等）
    ├── bg.webp
    └── custom-font.woff2
```

> 打包为 ZIP 时，既可以直接压缩目录内文件（`skin.json` 位于 ZIP 根目录），也可以压缩整个 `my-skin/` 文件夹（允许套一层唯一顶层子目录）。系统自动忽略 `__MACOSX/` 和 `.DS_Store`。

### 2.2 `skin.json` 完整字段说明

可在编辑器中关联 [`skin.schema.json`](../skin.schema.json) 获取字段补全与校验。

| 字段 | 类型 | 必填 | 默认值 | 说明 |
| --- | --- | :---: | --- | --- |
| `id` | `string` | **是** | — | 唯一标识，正则 `^[a-zA-Z0-9_-]{1,40}$`。不可与内置 ID 重名（不区分大小写：`default`、`light`、`oled`、`barista`、`rose`） |
| `name` | `string` | **是** | — | 中文/默认显示名称 |
| `nameEn` | `string` | 否 | 同 `name` | 英文界面下的显示名称 |
| `version` | `string` | 否 | `"1.0.0"` | 语义化版本号 |
| `author` | `string` | 否 | — | 作者名 |
| `description` | `string` | 否 | — | 简短描述 |
| `colorScheme` | `"dark" \| "light"` | 否 | `"dark"` | 写入根元素 `color-scheme`，影响原生滚动条与表单控件配色 |
| `themeColor` | `string` | 否 | `"#121418"` | 更新 `<meta name="theme-color">` |
| `designW` | `number` | 否 | `1280` | 视口基准设计宽度（px），驱动 `window.__hecViewport.setDesign()` |
| `designH` | `number` | 否 | `800` | 视口基准设计高度（px） |
| `themeCss` | `string` | 否 | `""` | 全局主题 CSS 相对路径（如 `"theme.css"`） |
| `homeHtml` | `string` | 否 | `""` | 自定义首页 HTML 相对路径（如 `"home.html"`） |
| `homeCss` | `string` | 否 | `""` | 自定义首页 CSS 相对路径（如 `"home.css"`） |
| `standbyHtml` | `string` | 否 | `""` | 可选：自定义待机页 HTML 相对路径（如 `"standby.html"`），消毒同 `homeHtml`，禁 `data-hec-slot`、忽略 `data-hec-action` |
| `standbyCss` | `string` | 否 | `""` | 可选：自定义待机页 CSS 相对路径（如 `"standby.css"`），仅待机页可见时挂载 `#hecSkinStandbyCss` |
| `minAppVer` | `string` | 否 | — | 可选：皮肤所需最低 HEC 版本（如 `"1.71"` 或 `"1.71.0"`），随 `skins.json` 透传 |
| `preview` | `string` | 否 | 自动探测 `preview.webp` / `preview.png` | 16:10 封面图相对路径（仅限 `.webp`/`.png`，建议 `960×600` 或 `1280×800`、≤120KB，硬上限 512KB），用于 HEC 在线皮肤弹窗展示 |
| `assets` | `string[]` | 否 | `[]` | **局域网热重载专用**：若皮肤引用了额外字体/图片（如 `["assets/bg.webp"]`），需在此列出相对路径以便热重载一并拉取 |
| `canvas` | `object` | 否 | `DEFAULT_CANVAS` | 覆盖 Canvas 图表颜色（未填项自动继承默认值） |

### 2.3 `canvas` 调色板完整键表

`canvas` 会与 `DEFAULT_CANVAS` 合并（`phasePill` 单独合并），挂载在 `window.HecTheme` 供主图、弹窗迷你图、曲线编辑器与回放图使用：

<details>
<summary>点击展开全部 29 个配色键 + 6 组阶段胶囊默认值</summary>

#### 曲线主色（12 键）
| 键名 | 默认值 | 用途 |
| --- | --- | --- |
| `raw` | `#63d89b` | 主原始杯流 / 压力曲线 |
| `raw2` | `#ffffff` | 次原始曲线 |
| `decaid` | `#c77dff` | 计算杯流 / Decaid 参考曲线 |
| `target` | `#f0c75e` | 目标曲线 |
| `cmd` | `#e8833a` | 指令流速曲线 |
| `press` | `#63d89b` | 压力曲线 |
| `press2` | `#63d89b` | 次压力曲线 |
| `mflow` | `#6ea8fe` | 机流（机器流速）曲线 |
| `temp` | `#f2a0aa` | 温度曲线 |
| `vec` | `#8fd7ff` | 上升趋势向量 |
| `vecdn` | `#e9c276` | 下降趋势向量 |
| `weight` | `#ffffff` | 液重曲线 |

#### 主图 Chrome 与辅助线（8 键）
| 键名 | 默认值 | 用途 |
| --- | --- | --- |
| `grid` | `#232830` | 主图网格线 |
| `axis` | `#7d8592` | 主图坐标轴文字 |
| `halo` | `#171a1f` | 曲线标签描边/光晕底色（建议与图表背景色一致） |
| `bandTxt` | `rgba(232,234,238,.45)` | 阶段色带文字 |
| `nowLine` | `rgba(232,234,238,.35)` | 当前时刻竖线 |
| `nowTxt` | `#b7bfcc` | 当前时刻文字 |
| `stepAltA` | `rgba(110,168,254,.07)` | 阶段交替底色 A |
| `stepAltB` | `rgba(232,234,238,.05)` | 阶段交替底色 B |

#### 弹窗 / 编辑器 / 回放图（9 键）
| 键名 | 默认值 | 用途 |
| --- | --- | --- |
| `popGrid` / `popSplit` / `popAxis` | `rgba(255,255,255,0.06)` / `rgba(255,255,255,0.11)` / `#6c7483` | 选曲线弹窗迷你图网格、分割线、坐标轴 |
| `edtGrid` / `edtSplit` | `rgba(255,255,255,0.07)` / `rgba(255,255,255,0.14)` | 曲线编辑器网格与分割线 |
| `edtHandle` / `edtHandleStroke` | `#e8eaee` / `#121418` | 曲线编辑器拖拽手柄填充与描边 |
| `replayGrid` / `replayAxis` | `#2b3038` / `#7d8592` | 回放模式图表网格与坐标轴 |

#### 阶段胶囊 `phasePill`（6 组 `[背景色, 文字色]`）
- `stage1`: `["#20304d", "#9cc0ff"]`
- `stage2`: `["#3d2c17", "#f5c078"]`
- `stage3`: `["#173a2a", "#8fe0b0"]`
- `dumping`: `["#3d1d22", "#f2a0aa"]`
- `soak`: `["#322040", "#d5a8f5"]`
- `idle`: `["#2a2f37", "#cfd5de"]`

</details>

---

## 3. CSS 样式开发指南（`theme.css`）

### 3.1 宿主 `:root` CSS 变量

宿主 `index.html` 定义了以下 17 个核心 CSS 变量：

```css
:root {
  --tech: 'Orbitron', 'Segoe UI', ui-monospace, monospace;
  --bg: #121418;          /* 全局页面背景 */
  --bg-header: #171a1f;   /* 顶栏背景 */
  --bg-surface: #14171c;  /* 侧栏/次级面板背景 */
  --bg-card: #191d23;     /* 卡片背景 */
  --bg-input: #0e1116;    /* 输入框/下拉按钮背景 */
  --bg-chart: #171a1f;    /* 图表容器背景 */
  --border: #262a31;      /* 主边框 */
  --border-soft: #20242b; /* 次级弱边框 */
  --text: #e8eaee;        /* 主文字 */
  --text-sub: #c6ccd6;    /* 次级文字 */
  --text-mute: #8b93a1;   /* 弱化提示文字 */
  --text-dim: #6b7380;    /* 最弱文字 */
  --btn-bg: #2a2f37;      /* 默认按钮背景 */
  --btn-fg: #cfd5de;      /* 默认按钮文字 */
  --accent: #e8833a;      /* 强调色 */
  --accent-ink: #1a1208;  /* 强调色按钮上的文字色 */
}
```

### 3.2 选择器写法与热重载兼容（重要）

1. **同时覆盖组件选择器**：宿主部分组件在默认样式中使用了具体色值，因此仅覆盖 `:root` 变量不会改完所有顶栏胶囊、卡片、按钮与弹窗。完整换色请同步覆盖核心选择器，可参考内置范例 [`studio/skins/light/theme.css`](../studio/skins/light/theme.css) 与 [`studio/skins/rose/theme.css`](../studio/skins/rose/theme.css)。
2. **兼容局域网热重载 `_dev_live`**：
   - 使用 App 局域网热重载时，皮肤会写入 `_dev_live` 槽位，根元素属性为 `<html data-skin="_dev_live">`。
   - 切换皮肤时宿主会自动卸载旧 `<link id="hecSkinCss">`，建议在 `theme.css` 中同时匹配正式 `id` 与 `_dev_live`（或直接写 `:root`）：
   ```css
   :root[data-skin="my-skin"],
   :root[data-skin="_dev_live"] {
     --bg: #14110e;
     --accent: #f5b841;
   }
   ```

### 3.3 Android WebView 渲染性能规范（必读）

> [!CAUTION]
> 以下规则来自真实平板实测（HEC v1.6 专项修复），违反会导致**实时曲线空白**或**杯末动画严重掉帧**：
> 1. **严禁**在图表容器（`.chartbox`、`.hec-chartbox`、`.events`、`.transport`）上使用 `backdrop-filter`：Android WebView 会把硬件加速 2D Canvas 拉入合成层导致画布空白。
> 2. **严禁**在高频刷新区域（`header`、`.card`、`.hec-cards .card`、`.dial`、`.hecbox`）与全屏遮罩（`.modal-dim`、`.arm-dim`）上使用 `backdrop-filter`：8Hz 遥测刷新叠加多个模糊层会导致掉帧与杯末倒计时延迟。
> 3. **禁止**在 `body` 上使用 `background-attachment: fixed`。
> 4. 仅允许在**静态弹窗/下拉面板**（如 `.modal`、`.modedrop-panel`）使用轻量 `backdrop-filter`，建议 ≤ `blur(10px)`。

---

## 4. 自定义首页布局指南（`home.html` + `home.css`）

当 `skin.json` 声明了 `homeHtml` 时，HEC 在「控制模式」下会隐藏默认侧栏与主视图（`#controlAside`、`#controlView`、`#sideToggle`），给 `<body>` 添加 `.skin-custom-home`，并将消毒后的 `home.html` 挂载到 `#skinHome`。切到「回放模式」时自动恢复宿主原生视图并归还插槽节点。

### 4.1 实时数据绑定（`data-hec-bind` / `data-hec-show` / `data-hec-hide`）

宿主 `publishSkinState()` 会持续推送 **34 个状态键**（`null`/`undefined` 在 `data-hec-bind` 中自动渲染为 `—`）：

#### 文本绑定（25 个，用于 `data-hec-bind="<key>"`）

| 分类 | 字段键 | 说明 / 示例 |
| --- | --- | --- |
| **连接与机态** | `state` / `stateRaw` | 机态展示文案 / 原始机态（如 `idle`、`espresso`、`sleeping`） |
| | `connState` / `connLabel` | 连接状态（`idle`/`ok`/`err`）/ 主机地址或「未连接」 |
| | `sleepLabel` | 动态文案「休眠」或「唤醒」 |
| **曲线与目标** | `algMode` | 当前控制模式名称 |
| | `curveName` / `curveTag` | 当前曲线名 / 曲线参数摘要 |
| | `targetTemp` / `targetWeight` | 目标温度（如 `92.0`）/ 目标液重（如 `36.0`） |
| **实时遥测** | `time` / `phase` | 萃取计时（`0:00.0`）/ 当前阶段名 |
| | `weight` / `flow` | 秤重（g）/ 杯流或杯末均值（g/s） |
| | `pressure` / `temp` / `mflow` | 压力（bar）/ 混合温度（°C）/ 机流（ml/s） |
| | `trendAng` / `waterMm` | 趋势倾角（如 `12°`）/ 水箱水位（如 `42.5 mm`） |
| **磨豆机与智萃** | `grinderName` / `grinderGap` / `grinderUnit` / `grinderRpm` | 磨豆机名称 / 研磨度数值 / 单位（如 `um`）/ 转速 |
| | `equipLabel` / `equipTool` | 智萃开关文案（「智萃已开启」/「开启智萃」）/ 当前识别的萃取工具名 |

#### 布尔显隐（9 个，用于 `data-hec-show="<key>"` 或 `data-hec-hide="<key>"`）

`isHx`、`extracting`、`locked`、`asleep`、`connected`、`hasGrinder`、`takeover`、`equipOn`、`hasEquipTool`。

```html
<!-- 仅在 HX 模式下显示控制模式切换按钮 -->
<button type="button" data-hec-action="alg-mode" data-hec-show="isHx">
  <span data-i18n="控制模式">控制模式</span>
  <b data-hec-bind="algMode">—</b>
</button>
```

### 4.2 交互动作（`data-hec-action`，共 21 个）

| 分类 | 动作名 | 行为说明 |
| --- | --- | --- |
| **曲线管理** | `pick-curve` / `new-curve` / `edit-curve` / `import-curve-share` | 打开选曲线弹窗 / 新建曲线 / 编辑当前曲线 / 分享码下载曲线 |
| **温度拨盘** | `temp-up` / `temp-down` / `temp-keypad` | 目标温度 + / − / 弹出数字键盘 |
| **液重拨盘** | `weight-up` / `weight-down` / `weight-keypad` | 目标液重 + / − / 弹出数字键盘（HX 模式下自动锁定提示） |
| **智萃** | `equip-open` / `equip-toggle` / `equip-tools` | 开启并打开智萃弹窗 / 切换智萃开或关 / 打开萃取工具档案列表 |
| **控制与系统** | `tare` / `conn` / `alg-mode` / `sleep` / `grinder` / `review-score` / `settings` / `mode-replay` | 秤去皮 / 连接地址 / 切换控制模式 / 休眠唤醒 / 磨豆机开关 / 最近杯末评分 / 打开设置 / 切换回放模式 |

### 4.3 宿主复合插槽（`data-hec-slot`，共 3 个）

将宿主原生复合节点（保留 Canvas 实例与事件监听）整体迁入自定义布局：

| 插槽名 | 迁入的宿主节点 | 使用建议 |
| --- | --- | --- |
| `data-hec-slot="charts"` | `#boxFlow`、`#boxPress`、`#boxMerge` | 设为 `display: flex` / `grid` 且 `min-height: 0`，保证 Canvas 自适应撑开 |
| `data-hec-slot="takeover"` | `#takeoverBanner` | 放在图表上方，显示 HX 接管横幅 |
| `data-hec-slot="grinder"` | `#cardGrinder` | 需要复用宿主完整磨豆机卡片时使用 |

### 4.4 根状态属性与 CSS 状态联动（共 8 个）

`#skinHome` 根容器会自动同步以下属性，方便 `home.css` 纯 CSS 响应状态变化：

- `data-hec-state`（`stateRaw || 'idle'`）
- `data-hec-conn`（`connState || 'idle'`）
- `data-hec-hx`（`"1"` / `"0"`）
- `data-hec-extracting`（`"1"` / `"0"`）
- `data-hec-locked`（`"1"` / `"0"`）
- `data-hec-weight-locked`（`"1"` / `"0"`，`locked || isHx`）
- `data-hec-asleep`（`"1"` / `"0"`）
- `data-hec-equip`（`"1"` / `"0"`，智萃开关状态）

```css
#skinHome[data-hec-extracting="1"] .my-timer { color: var(--accent); }
#skinHome[data-hec-locked="1"] .my-dial-btn { opacity: .45; pointer-events: none; }
#skinHome[data-hec-weight-locked="1"] .my-weight-dial { opacity: .45; }
```

### 4.5 国际化与 HTML 安全消毒规则

- **国际化**：在静态文案节点上添加 `data-i18n="<中文键名>"` 或 `data-i18n-title="<中文键名>"`，挂载与切换语言时自动翻译。
- **HTML 消毒黑名单**（静默移除，CI 校验直接报错）：
  - 禁用标签：`<script>`、`<iframe>`、`<object>`、`<embed>`、`<link>`、`<style>`、`<meta>`、`<base>`、`<form>`、`<noscript>`、`<template>`、`<svg>`、`<math>`、`<foreignobject>`、`<set>`、`<animate>`、`<animatemotion>`、`<animatetransform>`、`<use>`、`<feimage>`。
  - 禁用属性：所有 `on*` 事件属性、`id`、`srcdoc`。
  - 禁用 URL：`href` / `src` / `xlink:href` / `action` / `formaction` / `poster` 中的 `javascript:`、`vbscript:`、`data:text/html` 等危险协议。

> 完整自定义首页参考：[`studio/skins/barista/home.html`](../studio/skins/barista/home.html) 与起步模板 [`templates/custom-home/`](../templates/custom-home/)。

### 4.6 自定义待机覆盖层（`standbyHtml` + `standbyCss`，可选）

HEC 内置 5 套纯黑 `#000000` 一体化无内缝 `HEC` + `Orbitron` 时钟日期待机页（`default` 拉丝钛铜带 20s 扫光、`light` 纯净水墨飞白、`oled` 液态冰晶玻璃、`barista` 锻造古铜黄铜、`rose` Blue Iris `#5A5B9F` 紫系霓虹磨砂肥皂泡 + 半透明白玻璃时钟）。

皮肤也可在 `skin.json` 中可选声明 `standbyHtml` / `standbyCss` 定制待机画面：
- **安全与降级**：与 `homeHtml` 共用消毒规则；禁用 `data-hec-slot`、忽略 `data-hec-action`（单点任意位置固定退出回首页并消费触摸防穿透）；未声明或加载/消毒为空时自动回落对应内置待机页（第三方无自定义待机页回落 `default` 拉丝钛铜）。
- **独立挂载与防烧屏**：仅待机页可见时挂载 `<link id="hecSkinStandbyCss">` 并运行 1 秒时钟定时器；宿主每 60 秒自动施加 `±2px` 微偏移。
- **可用绑定键（`data-hec-bind`，11 键）**：`clock`（`HH:MM:SS`）、`clockHm`（`HH:MM`）、`clockSec`（`SS`）、`date`、`weekday`、`state`、`stateRaw`、`asleep`、`connected`、`temp`、`waterMm`；同样支持 `data-i18n` / `data-i18n-title`。
- **Studio 预览**：在 `studio.hec.fan` 顶栏点击 **`Standby`** 即可一键预览（单点回上一场景），并支持 `standby.html` / `standby.css` 热重载。

---

## 5. 开发与调试工作流

### 5.1 零装机实时预览：[studio.hec.fan](https://studio.hec.fan)

1. 复制 [`templates/minimal-color/`](../templates/minimal-color/) 或 [`templates/custom-home/`](../templates/custom-home/) 到本地目录。
2. 打开 [https://studio.hec.fan](https://studio.hec.fan)，拖入或选择本地皮肤目录（支持文件夹热重载）。
3. 在顶栏切换 **待机 / 萃取中 / 接管 / 休眠 / 评分弹窗 / 报告与 AI / 智萃 / 1280×800 / 1920×1080** 实时检查效果。
4. 点击「导出 ZIP」即可生成可直接导入 HEC App 的皮肤包。

### 5.2 真机局域网热重载 + 皮肤演示模式（HEC v1.7+）

无需反复打包传 ZIP，也**无需连接咖啡机**即可在平板真机上实时调优：

1. **在电脑皮肤根目录启动本地 HTTP 服务**（与平板同一局域网）：
   ```bash
   npx serve -l 8080 .
   # 或 Python 3
   python -m http.server 8080
   ```
   > 如皮肤包含额外图片或字体，请在 `skin.json` 的 `"assets": [...]` 中列出它们的相对路径。
2. **在 HEC App 拉取热重载**：
   - 打开 **设置 → 界面设置 → 外观皮肤 → 开发者调试**。
   - 输入局域网地址（如 `http://192.168.1.10:8080`）并加载，App 会校验私有网段与白名单后原子写入 `_dev_live` 并即时刷新。
3. **开启「皮肤演示模式」**：
   - 在同一折叠区开启 **皮肤演示模式**（仅未连机时可开），App 会循环播放 32 秒轻量模拟萃取曲线驱动实时曲线与 `HecSkin.publish`，连机握手成功后自动退出还原。

---

## 6. 安全限制、本地校验与社区上架

### 6.1 硬性安全与体积限制

| 检查项 | 规则 |
| --- | --- |
| 扩展名白名单 | `.json` `.css` `.html` `.svg` `.png` `.jpg` `.jpeg` `.webp` `.woff2` `.woff` `.ttf` `.otf` |
| 路径规范 | 仅相对路径；禁止 `/` 或 `\` 开头、禁止 `..`、禁止反斜杠 `\`、禁止符号链接越界 |
| 体积与数量 | 单文件 ≤ **2 MB**；解压总大小 ≤ **8 MB**；总文件数 ≤ **60** |
| 资源完整性 | `skin.json` 中声明的 `themeCss` / `homeHtml` / `homeCss` 必须实际存在 |

### 6.2 本地校验与截图命令（Node.js ≥ 18）

```bash
# 静态校验（零第三方依赖）
node tools/validate-skin.mjs skins/<你的皮肤id>

# 校验并生成确定性 ZIP 包
node tools/validate-skin.mjs skins/<你的皮肤id> --pack dist/<你的皮肤id>.zip

# 可选：本地运行 4 场景无头截图检查（需安装 playwright）
node tools/capture-skin.mjs skins/<你的皮肤id> --out screenshots/<你的皮肤id> --studio studio
```

### 6.3 投稿上架在线皮肤库

1. Fork [ladiosupp/HEC-skins](https://github.com/ladiosupp/HEC-skins)，将皮肤放入 `skins/<id>/`（目录名必须与 `skin.json` 的 `id` 完全一致）。
2. 向 `main` 分支提交 PR（**仅修改 `skins/<id>/` 内文件**，改动其他路径会被 CI 自动拦截）。
3. `PR Skin Check` 工作流会自动执行静态校验与 4 场景无头截图（待机 / 萃取 / 弹窗 / 宽屏），并在 PR 评论区回复报告。
4. 审核合并至 `main` 后，`Release Online Skins` 自动打包并发布至 `https://dl.hec.fan/skins.json`（含 SHA256、双通道下载及 `<id>-preview.webp` 封面 `preview` / `previewFallback` URL），所有 HEC App 用户可在「在线皮肤」中一键预览与下载。

---

## 7. 常见问题排查（FAQ）

| 现象 | 常见原因与解决方法 |
| --- | --- |
| **局域网热重载后 `theme.css` 不生效** | 选择器写死了 `:root[data-skin="my-skin"]`，但热重载时根属性为 `data-skin="_dev_live"`。改为 `:root` 或同时写 `:root[data-skin="_dev_live"]`。 |
| **真机上实时曲线一片空白** | 检查 `.chartbox` / `.hec-chartbox` 或其祖先节点是否使用了 `backdrop-filter`，立即移除。 |
| **导入 ZIP 提示「不支持的文件类型」** | 压缩包内混入了 `.js`、`.md`、`.txt`、`Thumbs.db` 等非白名单文件，清理后重新打包。 |
| **启动后皮肤自动回退为「默认暗色」** | 触发了 3 秒安全期异常回退保护；先在 `studio.hec.fan` 打开浏览器控制台排查报错。 |
| **自定义首页图表高度为 0** | `data-hec-slot="charts"` 所在容器或其 Flex/Grid 父级缺少 `min-height: 0` 或明确高度。 |
| **热重载时自定义字体/图片 404** | HTTP 无法列目录，需把额外静态文件相对路径加入 `skin.json` 的 `"assets": [...]` 数组中。 |
