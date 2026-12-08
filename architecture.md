# architecture.md

这份文档记录 wanderlazy 当前的技术架构，供以后维护/改需求时快速理解代码是怎么跑起来的。
配色、字体这类视觉规范在 [README.md](README.md)，项目行为规则（中文回复、日期轴居中等）在 [CLAUDE.md](CLAUDE.md)，这里不重复。

## 技术选型

纯静态站点，**没有构建步骤、没有框架**。内容是 `trips/*.json`，代码是浏览器原生 ES 模块（`js/main.js` 为入口）。因为要用 `fetch` 读数据，本地预览必须起 HTTP 服务器。

## 增减内容（只改 JSON）

**新增一趟旅行**：用网页编辑的“新建旅行”；手动做则在 `trips/` 复制一个 JSON 改内容（`id` 要唯一），把文件名（不带 `.json`）写进 `trips/index.json`。足迹页的国家、城市、次数、天数会自动计算（只算已出发的，出发当天起计整趟；旅程列表里仍显示全部），旅程按日期倒序排。

**胶片墙** `trips/wall.json`：`photos[]` 每张 `id / src / date（YYYY-MM-DD）/ place`，和旅行无关，按 `date` 倒序显示，最新的是 NO.01。

**一趟旅行的字段**：`id / title / startDate / endDate / year / travellerCount / route / photo / countries / cities`，外加：

- `days[]` — `date / city / title / summary / tags / blocks`（按日期顺序，连续）
- `expenses[]` — 花销类目：`id / name / color / details[]`（`title / note / amount / quantity / suffix`）
- `companion.groups[]` — 随行页的文件夹

**行程积木 `days[].blocks`**：按数组顺序显示，删掉一项就不显示。

| type | 字段 |
| --- | --- |
| `transport` | 一天一块，`items[]` 每段一项：`service / time / route`，随行页自动汇总 |
| `hotel` | `name`、`address`（没有住宿就不写这块） |
| `timeline` | `items[]`：`time / title / note`；`note` 支持简单格式（`js/ui/richtext.js`）：`**加粗**`、`*斜体*`、行首 `• ` 无序项、行首 `1. ` 有序项，记号当普通字符时写 `\*` |
| `note` | `items[]` 每条一项：`text`，可选 `image`、`imageAlt`；`text` 支持和今日安排备注相同的简单格式 |

**随行页**：「大交通」和「酒店」由各天的 `transport`、`hotel` 积木自动汇总（没有内容就不显示），不要在别处重复填写。`companion.groups[]` 只写手动清单：`id / name / en / note / items[]`（`id / title`）。

清单进度按 `items[].id` 存在浏览器里，改 id 会丢失勾选。

## 新增一种积木

在 `js/blocks/` 写一个 `render*(block)` 函数返回 HTML，在 `js/blocks/index.js` 的 `BLOCKS` 里登记。

## 缓存版本号

GitHub Pages 让浏览器缓存文件约 10 分钟。**改过 `js/` 或 `css/` 后，提交前运行 `python3 scripts/bump-version.py`**，否则访问者可能拿到新旧混合的文件（例如便签空白）。只改 `trips/*.json` 不需要。改数据结构时尤其要注意。

## 编辑模式（`js/editor/`）

长按顶部标志（电脑上也可双击）进入，代码此时才加载。首次需填 GitHub 细粒度令牌（仅 `wanderlazy` 仓库，Contents 读写），存在本机 `localStorage`。

- 进入时通过 GitHub 接口读取最新的 `trips/*.json`，发布时在最新版本上套用勾选的改动并直接提交到 `main`。
- **因为网页会直接提交，在本地改项目前先 `git pull`。**
- 改动记录见 `changes.js`：每项改动记着涉及日期的 before / after，互不重叠，可单独发布；线上内容与 before 不符即视为冲突。
- 弹窗居中；发布成功后自动退出编辑模式。
- `暂存` 写草稿（`wanderlazy-draft`）；未暂存的改动另有自动备份（`wanderlazy-working`），意外关闭后可找回。
- 今日安排按所在的 Day 编辑，弹窗没有日期项；新增或改了时间后自动排序（钟点按先后，“上午”“下午”等按大致时段，认不出的排最后）。备注框（`richbox.js`，和便签内容共用）是 `contenteditable`，用 `readRich` 读回成带记号的纯文字，没改过就保留原字符串。
- **足迹页是源头**：起止日期和城市在旅行弹窗（`trip.js`）里定，行程页跟着走。行程页的时间轴弹窗（`days.js`）只改每天的城市，点输入框时列出旅行的 `cities` 供选择。
- 起止日期决定有哪些天（连续，最多 365 天），DAY 编号按顺序自动算（数据里的 `number` 字段不再使用）。新增的天默认第一个城市。改动类型 `days` 按天记录存在与否和城市，一趟旅行合成一项；应用时先于其他改动，并重算 `year`、`startDate`、`endDate`。删掉的天，其未发布改动一起丢弃；只发布依赖新日期的内容会被拦下。数据仍只记“月.日”，比 `startDate` 靠前的算下一年（`yearOf`）。改起止日期时内容跟着“月.日”走，不整体平移；只改年份时内容保留。
- 花销改动不按天记：`expense` 以类别 id 为键，`travellers` 记同行人数。`suffix` 为 `/人` 的条目合计一律按当前 `travellerCount` 计算（不看 `quantity`）。五个类别固定。
- 旅行信息改动类型 `info`（名称、国家、城市、路线、封面）；改了城市时 `route` 按填写顺序重新生成。新建 / 删除旅行是 `newtrip` / `removetrip`：没发布的新旅行，后续编辑直接并进这一项；发布时先写旅行文件再写 `index.json`，删除则反过来。新旅行的花销类别和随行清单沿用最近一趟。至少保留一趟旅行。
- 胶片墙（`wall.js`）改动类型 `photo`，`file` 固定为 `wall`。JPG 带 EXIF 拍摄日期时自动填入。
- 图片（便签、封面、胶片墙）：浏览器里缩到长边 2000px 并转 WebP（`image.js`，同时去掉原图的拍摄地点等信息）；草稿里的图片存 IndexedDB（`drafts.js`），`localStorage` 里只留编号；发布时传到 `assets/notes/` 或 `assets/photos/`（文件名为内容哈希）再写 JSON。苹果的浏览器导不出 WebP，那里不提供添加图片（用户决定不引入额外的转换组件）。仓库公开，发布过的图片即使移除，历史里仍在。
- 随行清单改动也不按天记：`checklist` 以清单 id 为键，一次改整份清单（`checklist.js`，一行一项）。名字没变的条目沿用原 id，各浏览器的勾选才保得住；勾选进度只存在各自浏览器，不发布。「大交通」「酒店」由行程汇总，随行页里不可编辑。
- 目前可编辑住宿（`stay.js`）、大交通（`leg.js`）、今日安排（`plan.js`）、便签（`note.js`）、当天总览（`overview.js`：标题、摘要、标签）、旅行（`trip.js`）、胶片墙（`wall.js`）、每日城市（`days.js`）、花销（`expense.js`：记一笔、同行人数）和随行清单。再加积木时：写一个弹窗返回 `{ 日期: 积木或 null }`，在 `changes.js` 补类型名和清单描述，渲染函数里加编辑入口。

## 运行时架构

单一 `state`（`js/state.js`）+ 状态变化后整页重渲染（`main.js` 的 `render()`）。点击事件只在 `root` 上委托一次，按 `data-action` 分发；新增交互时在元素上加 `data-action`，再到 `main.js` 加分支。弹窗和看图（`js/ui/overlays.js`）直接挂在 `body` 上，不走 `render()`。

## 样式约定（`css/style.css`）

CSS 按页面分区，用注释隔开（直接搜 `/* ===== */` 能跳到对应区块）：`Nav` → `Footprints` → `Shared: page head / trip picker` → `Itinerary` → `随行` → `Spending` → `Modals` → `Mobile` → `Editor`（页面的移动端断点 `max-width: 860px` 统一放在 `Mobile`；编辑模式的样式连同它的移动端覆盖放在最后的 `Editor`，覆盖写在 `Mobile` 里会被它盖掉）。随行页样式以 `comp-*` 开头。

### 命名

class 名前缀基本对应所在页面：`scr-*`（大部分共享/行程页）、`fw-*` / `tl-*`（足迹页胶片墙/时间轴）、`spend-*`（花销页）、`comp-*`（随行页）、`ed-*`（编辑模式）。新加页面/模块时延续这个前缀习惯，方便一眼看出样式属于哪个模块。

### 关键 CSS 变量（定义在 `:root`）

`--bg` `--ink` `--card` `--red` `--teal` `--mustard` `--gold` `--muted` `--forest`，具体色值和用途见 [README.md](README.md#配色)。

### 数字排版

正文衬线字体（`--font-body`，Tinos）本身数字就是横平竖直对齐的，正文里出现的数字不需要额外处理。`.num` 现在只用在「多个数字需要上下对齐成表格感」的场合（日期轨道、金额列表），装饰性数字（统计印章、年份标题）用 `.num-hand`（手写体数字）。日期、金额这类要求精确易读的数字**不要**用 `.num-hand`。详见 [README.md](README.md#字体)。

### 已知的坑（踩过的都在这）

- **`all: unset` 的自定义 `<button>` 不会自动撑满容器宽度** —— 这是表单控件的固有行为，不是 `all: unset` 的锅。凡是用 `all: unset` 重置过的按钮类组件（`.scr-daystub`、`.spend-card`、`.tl-film-card` 等），只要想让它占满父容器宽度，必须显式写 `width: 100%`，不能指望默认行为。
- **CSS Grid 默认 `align-items: stretch`**：一个 grid item 内容变长（比如卡片展开），同一行的其它 item 会被拉伸到同样高度。凡是「卡片展开不应该影响其它卡片高度」的 grid 布局，要显式加 `align-items: start`。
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
