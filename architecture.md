# architecture.md

这份文档记录 wanderlazy 当前的技术架构，供以后维护/改需求时快速理解代码是怎么跑起来的。
配色、字体这类视觉规范在 [README.md](README.md)，项目行为规则（中文回复、日期轴居中等）在 [CLAUDE.md](CLAUDE.md)，这里不重复。

## 技术选型

纯静态站点，**没有构建步骤、没有框架**。内容是 `trips/*.json`，代码是浏览器原生 ES 模块（`js/main.js` 为入口）。因为要用 `fetch` 读数据，本地预览必须起 HTTP 服务器。

## 增减内容（只改 JSON）

**新增一趟旅行**：在 `trips/` 复制一个 JSON 改内容（`id` 要唯一），把文件名（不带 `.json`）写进 `trips/index.json`。足迹页的国家、城市、次数、天数会自动计算。

**一趟旅行的字段**：`id / title / startDate / endDate / year / travellerCount / route / photo / countries / cities`，外加：

- `days[]` — `date / number / city / shortTitle / title / summary / tags / blocks`
- `expenses[]` — 花销类目：`id / name / color / details[]`（`title / note / amount / quantity / suffix`）
- `companion.groups[]` — 随行页的文件夹
- `guides[]` — 旧攻略内容，目前页面未使用

**行程积木 `days[].blocks`**：按数组顺序显示，删掉一项就不显示。

| type | 字段 |
| --- | --- |
| `hotel` | `name`、`address`（没有住宿就不写这块） |
| `timeline` | `items[]`：`time / title / note` |
| `note` | `text`，可选 `image`、`imageAlt` |

**随行文件夹 `companion.groups[]`**：都有 `id / name / en / note / type`。

| type | 内容 |
| --- | --- |
| `major-transport` | `items[]`：`date / time / service / route` |
| `stays` | 从每天的 `hotel` 积木自动汇总 |
| `checklist` | `items[]`：`id / title / note`；可选 `reference`（`stays`、`travel-days`、`notes`） |

清单进度按 `items[].id` 存在浏览器里，改 id 会丢失勾选。

## 新增一种积木

在 `js/blocks/` 写一个 `render*(block)` 函数返回 HTML，在 `js/blocks/index.js` 的 `BLOCKS` 里登记。

## 运行时架构

单一 `state`（`js/state.js`）+ 状态变化后整页重渲染（`main.js` 的 `render()`）。点击事件只在 `root` 上委托一次，按 `data-action` 分发；新增交互时在元素上加 `data-action`，再到 `main.js` 加分支。弹窗和看图（`js/ui/overlays.js`）直接挂在 `body` 上，不走 `render()`。

## 样式约定（`css/style.css`）

CSS 按页面分区，用注释隔开（直接搜 `/* ===== */` 能跳到对应区块）：`Nav` → `Footprints` → `Shared: page head / trip picker` → `Itinerary` → `Spending` → `Guide` → `Modals` → `Mobile`（移动端断点 `max-width: 860px` 统一放在最后，不要把移动端样式散落着写在各个分区里）。

### 命名

class 名前缀基本对应所在页面：`scr-*`（大部分共享/行程页）、`fw-*` / `tl-*`（足迹页胶片墙/时间轴）、`spend-*`（花销页）、`scr-guide-*`（攻略页）。新加页面/模块时延续这个前缀习惯，方便一眼看出样式属于哪个模块。

### 关键 CSS 变量（定义在 `:root`）

`--bg` `--ink` `--card` `--red` `--teal` `--mustard` `--gold` `--muted` `--forest`，具体色值和用途见 [README.md](README.md#配色)。

### 数字排版

正文衬线字体（`--font-body`，Tinos）本身数字就是横平竖直对齐的，正文里出现的数字不需要额外处理。`.num` 现在只用在「多个数字需要上下对齐成表格感」的场合（日期轨道、金额列表），装饰性数字（统计印章、年份标题）用 `.num-hand`（手写体数字）。日期、金额这类要求精确易读的数字**不要**用 `.num-hand`。详见 [README.md](README.md#字体)。

### 已知的坑（踩过的都在这）

- **`all: unset` 的自定义 `<button>` 不会自动撑满容器宽度** —— 这是表单控件的固有行为，不是 `all: unset` 的锅。凡是用 `all: unset` 重置过的按钮类组件（`.scr-daystub`、`.spend-card`、`.tl-film-card` 等），只要想让它占满父容器宽度，必须显式写 `width: 100%`，不能指望默认行为。
- **CSS Grid 默认 `align-items: stretch`**：一个 grid item 内容变长（比如攻略卡片展开），同一行的其它 item 会被拉伸到同样高度。凡是「卡片展开不应该影响其它卡片高度」的 grid 布局，要显式加 `align-items: start`。
- **`clip-path` 会裁掉所有子元素的渲染，包括绝对定位、超出边界的子元素**：比如行程总览卡左上角的绿色胶带（`.scr-journal-tape`）如果和撕边裁剪用在同一个元素上，胶带会被一起裁掉。正确做法是拆成两层——外层普通 `<div>` 放胶带（不裁剪），内层 `.scr-journal-surface` 单独套 `clip-path`。
- **撕边 clip-path 用规律的正弦波会显得像印花，不像真实撕痕**：现在 `.scr-journal-surface, .scr-hotel, .scr-timeline-card, .scr-sticky` 共用的 `clip-path: url(#wave-clip)` 是 `index.html` 里一段内联 `<svg><clipPath clipPathUnits="objectBoundingBox">` 定义的平滑贝塞尔曲线（只在上下两边起伏，左右保持直边），用的是 SVG `path`，不是 CSS `polygon()` 折线。如果以后要调整撕边形状，改 `index.html` 里那段 `<path d="...">`，别退回去用大量点位的 `polygon()`，密集点位在放大看时会有很明显的机械重复感。
- **绝对定位元素会被父级 flex 布局的 `align-items: center` 忽略**：`position: absolute` 的子元素脱离了正常文档流，不参与 flex 对齐计算，需要垂直居中的话要手动 `top: 50%; transform: translateY(-50%);`。
- **`-webkit-tap-highlight-color` 不会被 `all: unset` 重置**（它是非标准属性），已经在全局 `*` 选择器里统一设成 `rgba(0,0,0,0)` 兜底，新加全局重置规则时注意别漏了这条覆盖掉。
- **CSS 选择器优先级坑**：曾经出现过 `.scr-daystub b { font-family: Georgia, serif; }`（元素+类选择器）静默覆盖掉 `.num` 类（纯类选择器，优先级更低）的情况，导致数字对不齐还不报错。给元素同时加了工具类（`.num`）又想保持某个特殊样式时，检查有没有更高优先级的选择器在暗中覆盖。
- **本地用 `file://` 直接打开 `index.html` 预览时，浏览器预览工具可能返回缓存的静态快照**，改完 CSS/JS 刷新看不到最新效果。本地验证请用 `.claude/launch.json` 里的 `wanderlazy-dev` 配置起一个真实的 HTTP 服务器（`python3 -m http.server`），而不是直接双击打开文件。

## 本地开发

项目根目录同级的 `.claude/launch.json`（在 `wanderlazy` 文件夹外面一层）配了本地开发服务器：

```json
{
  "configurations": [
    { "name": "wanderlazy-dev", "runtimeExecutable": "python3", "runtimeArgs": ["-m", "http.server", "4321", "-d", "wanderlazy"], "port": 4321 }
  ]
}
```

用 Claude Code 的浏览器预览工具启动 `wanderlazy-dev` 即可在 `http://localhost:4321` 看到实时效果。没有这个工具的话，手动在 `wanderlazy` 目录下跑 `python3 -m http.server 4321`，或 README 里提到的任意静态服务器。

## 部署

- 仓库：`https://github.com/XAL0128/wanderlazy`，`main` 分支，GitHub Pages 直接从 `main` 根目录自动构建部署，`git push` 之后一般几十秒到几分钟内生效。
- 线上地址：`https://xal0128.github.io/wanderlazy/`
- GitHub Pages 的 CDN 有缓存（`max-age=600` 左右），刚推送完立刻访问有时还会看到旧版本，属于正常现象，等缓存过期或强制刷新即可，不代表部署失败。

## 待办 / 已知未完成事项

- 「攻略」页（`renderGuide()`）目前内容固定是「行前准备 / 交通指南 / 美食推荐」三张卡片，视觉和内容都比较单薄，已经过多轮设计探索但还没定稿，暂缓。
- `trips/*.json` 里 `guides` 的 `image`（插画大图）字段目前没有被 `renderGuide()` 使用，是完全没用上的素材，攻略页重做时可以考虑利用起来。
