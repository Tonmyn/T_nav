# AGENTS.md — 项目操作说明（面向 AI 助手）

本文件说明如何安全、正确地修改与维护本项目。任何人 fork 仓库后，把本文件交给 AI 助手，并提供一个仅有该仓库写权限的 GitHub Token，助手即可按此说明代为操作。

> 若你（AI）是本仓库的新接手者：先通读本文件，再用 `git log --oneline -5`、`data/nav.json` 与 `src/skins/` 了解当前状态，然后才开始改动。


## 0. 接手 5 步（AI 上岗检查）

新接手仓库时，先完成这五步再动手改业务数据：

1. **克隆仓库**：`git clone <仓库地址>`，切到默认分支（本章以 `master` 为例）；
2. **读说明书与数据**：通读本文件，浏览 `data/nav.json` 的顶层结构与 `src/skins/` 目录；
3. **装依赖**：`npm ci`（需要 Node 22 左右；没有 Node 环境可跳过，但会失去本地验证能力）；
4. **验证基线**：`npm run check:data && npm run build`，确认当前代码可构建；
5. **验证写权限**：`git commit --allow-empty -m "chore: 验证写权限" && git push`，推送成功说明 Token 可用；随后可保留该空提交或 `git reset --hard HEAD~1` 撤销。

五步都通过后，就可以按第 12 节的常见任务开始改数据。

常见失败：

| 现象 | 原因 |
| --- | --- |
| `401 / 403` | Token 没有该仓库的 `Contents: Read and write`，或仓库范围选错 |
| `npm ci` 失败 | Node 版本过低/过高，或网络无法访问 npm registry |
| `check:data` 报错 | `data/nav.json` 本身有语法问题，先修数据再改别的 |
| `build` 失败 | 缺少依赖或代码有语法错误，先解决构建再提交 |

## 1. 项目概览

| 项 | 内容 |
| --- | --- |
| 类型 | Vue 3 + Vite 单页应用（SPA） |
| 数据 | 单一文件 `data/nav.json`，后台通过 GitHub API 写回 |
| 部署 | 腾讯云 EdgeOne Makers，push 后自动构建，输出 `dist/` |
| 分支 | `master`（以仓库实际默认分支为准） |
| 后台 | `/admin`，密码来自环境变量 `ADMIN_PASSWORD` |
| 文档 | 仓库 wiki：部署、数据维护、皮肤开发、常见问题 |

## 2. 目录结构

```
data/nav.json            全站数据（唯一的链接数据源）
public/sitelogo/         本地图标（提交进仓库，走 CDN 缓存）
public/quotes.txt        随机一言语料，一行一句
public/logo.png          站点 logo（可被 nav.json 的 logo 覆盖）
src/skins/<id>/          皮肤：skin.json + Layout.vue + palettes/
src/components/admin/    管理后台
src/utils/               通用工具：url / list / file
src/views/               路由页面（首页壳、关于页、后台壳）
functions/api/           边缘函数：github（写回）、meta（抓取标题图标）、verify、bing
tools/check-nav-data.mjs 数据校验（prebuild 自动执行）
edgeone.json             构建配置 + 响应头缓存策略
```

## 3. 数据模型（data/nav.json）

### 3.1 顶层字段

| 字段 | 说明 |
| --- | --- |
| `title` | 站点标题 |
| `description` | 副标题（随机一言关闭时显示） |
| `footer` | 页脚文字，支持少量 HTML（`<br>` 换行、`<a href>` 链接） |
| `search` | 默认搜索引擎的 `id` |
| `target` | `_self`（默认，本页跳转）或 `_blank` |
| `theme` | `{ skin, palette, mode, background }` |
| `logo` | 标签页图标路径，如 `logo.png` |
| `beian` | 备案号，显示在页脚 |
| `seoDescription` / `seoKeywords` | 搜索引擎元信息，留空回退 |
| `about` | 关于页正文，一行一段 |
| `heroTitle` | 首页大标题 |
| `suggest` | 是否开启搜索联想（`true` 开启，缺省关闭） |
| `engines[]` | 搜索引擎 |
| `menu[]` | 顶部菜单 |
| `categories[]` | 分类与链接 |

### 3.2 数组与默认值语义

- `categories`、`sites`、`engines`、`menu` 的**数组顺序即显示顺序**，没有 `order` 字段。
- 字段留空表示“使用默认值”，保存时**不写回**：`color` 不写则用皮肤默认色；`enabled` 不写视为显示；`target` 不写为 `_self`。
- 图标留空有兜底：链接用默认 emoji 🔗，分类用 📁；**搜索引擎图标必填**。

### 3.3 图标字段

`icon` 支持三种写法：

1. 本地路径 `sitelogo/xxx.png`（文件在 `public/sitelogo/`）；
2. 网络地址 `https://...`；
3. 留空（仅链接/分类允许）。

## 4. 图标规范

### 4.1 尺寸优先级

1. 方形矢量（SVG）——任意缩放都清晰；
2. 方形位图 ≥64px（128px 最佳）；
3. 32px 位图（可用，但不放大显示）；
4. 16px 仅作最后手段。

**不要**把宽幅 logo 塞进方形图标框；也不要为了“有图”而使用低分辨率截图。

### 4.2 缓存规则（重要）

`edgeone.json` 为 `/sitelogo/*` 与 `/assets/*` 设置了 `max-age=31536000, immutable`。因此：

- **替换图标必须使用新文件名**（如 `foo_v2.png`、`<时间戳>.png`），否则浏览器与 CDN 会继续使用旧文件；
- 后台上传图标会自动生成带时间戳的新文件名，这是推荐做法；
- 只有原地覆盖同名文件时才需要手动刷新 CDN 缓存。


### 4.3 替换步骤

1. 下载目标图标（方形，≥64px，优先 SVG）；
2. 以**新文件名**保存到 `public/sitelogo/`（如 `mail163_180.png`）；
3. 更新 `data/nav.json` 对应条目的 `icon`；
4. 运行 `npm run check:data` 与 `npm run build`；
5. 确认旧文件无引用后删除；
6. 提交推送，等待 EdgeOne 构建完成。

> 后台上传图标会自动生成带时间戳的文件名，属于同一思路；不要覆盖同名文件。

### 4.4 抓取图标的注意事项

- 站点页面声明的 `<link rel=icon>` 可能是相对路径、多尺寸 ICO 或 SVG，需解析后取最大者；
- 部分站点按请求方返回不同资源（例如同一 SVG 地址可能返回黑色或品牌色），抓取后应校验颜色与内容；
- 有反爬的站点（如百度网盘）静态请求拿不到图标，可让用户提供官方 CDN 地址或在后台手动上传。

## 5. 皮肤

- 每个皮肤是 `src/skins/<id>/` 下的**自包含目录**：`skin.json`（元信息、配色列表、是否支持明暗）+ `Layout.vue`（首页布局）+ `palettes/*.css`；
- 构建时自动发现，无需修改 `src/skins/index.js`；
- 判断标准：只改颜色是“配色”，布局或组件形态变化才是“皮肤”；
- 管理后台、数据层不受皮肤影响，后台固定浅色。

新增皮肤的最小步骤：复制 `src/skins/default` → 改 `skin.json` 的 `id`/`name` → 改 `Layout.vue` 与配色 → `npm run dev` 预览 → `npm run build` 验证。

## 6. 管理后台

- 入口 `/admin`，登录密码来自环境变量 `ADMIN_PASSWORD`；
- 保存 = 通过 `/api/github` 调用 GitHub Contents API 提交一次或多次 commit，随后 EdgeOne 自动构建（约 1 分钟）；
- 图标上传是**延迟提交**：选图与确定只存在于内存，点击“保存到仓库”时才上传文件并写入 `nav.json`；
- 后台代码在 `src/components/admin/`，样式与前台皮肤隔离，不要引入皮肤变量。

## 7. 云函数

| 文件 | 运行时 | 用途 |
| --- | --- | --- |
| `functions/api/github.js` | Edge | 读写仓库文件、上传图标 |
| `functions/api/meta.js` | Edge | 抓取目标站点的标题与图标 |
| `functions/api/verify.js` | Edge | 校验后台登录态 |
| `functions/api/bing.js` | Edge | 代理 Bing 每日壁纸 |
| `functions/api/weather.js` | Edge | 读取 `WEATHER_API_KEY`，代理天气 |
| `functions/api/suggest.js` | Edge | 搜索联想词（统一取自 360） |

说明：

- EdgeOne 有两类函数目录：`functions/`（Edge Runtime，边缘节点、毫秒级冷启动）与 `cloud-functions/`（Node/Python/Go，云端服务器，冷启动约百毫秒）；
- **同名路由以 `functions/` 为准**，所以同一接口不要在两处重复实现，否则后者永远不会执行；
- 当前所有接口都在 Edge Runtime，依赖 Web 标准 API；若将来需要 Node 专有能力（如 `crypto`、文件系统），再单独放入 `cloud-functions/`；
- 天气为可选功能：在环境变量中配置 `WEATHER_API_KEY`（WeatherAPI）后自动显示，未配置或无效时隐藏；Key 不会进入前端；
  - 定位用 `request.eo.geo` 经纬度；中文城市名优先坐标反查，失败依次尝试国内 IP 库，再失败沿用 24 小时城市缓存；仍取不到时不显示城市名，不回退英文；
  - 浏览器 `localStorage` 缓存 1 小时（打开即显示），服务端按坐标缓存 1 小时，中文城市名缓存 24 小时；
- 搜索联想为可选功能：后台「站点设置 → 搜索联想」开关（`nav.json` 的 `suggest: true`），默认关闭；关闭时前端不请求 `/api/suggest`；
  - `/api/suggest` 统一代理 360 搜索建议，按关键词缓存 5 分钟，最多 8 条；不按引擎分源，避免多接口反爬维护成本；
  - 联想词与当前搜索引擎无关，拿不到时下拉不出现；
- 修改函数后需重新部署；涉及环境变量的改动必须在 EdgeOne 控制台完成，且要重新部署才生效。

## 8. 本地开发与验证

```bash
npm ci          # 安装依赖
npm run dev     # 本地开发
npm run build   # 构建（prebuild 会自动跑数据校验）
npm run preview # 预览构建产物
npm run check:data  # 单独校验 data/nav.json
```

改动前建议先做本地验证，尤其是视觉与布局改动：

1. 用 `npm run preview` 起本地服务；
2. 用浏览器或无头 CDP 打开页面，截图并读取 `getBoundingClientRect` 等数据；
3. 确认无误后再提交，避免把错误直接推到线上。

管理后台的本地验证需要模拟 `/api/github` 返回真实 `nav.json`（可用浏览器请求拦截），否则后台停留在登录或错误页。

## 9. 部署与缓存

- 推送 `master` 后 EdgeOne 自动构建，通常 1–3 分钟；
- 构建失败先看部署日志，最常见原因是 `data/nav.json` 语法错误（`check:data` 会指出行号）；
- `edgeone.json` 的 `headers` 控制缓存：`/sitelogo/*`、`/assets/*` 为一年 immutable；`logo.png`、`favicon.ico` 为 `no-cache`，便于随时更新；
- 验证线上是否已更新：对比 `index.html` 引用的资源哈希，或直接检查目标文件是否为新内容。

## 10. 安全边界

- 仓库当前为**公开仓库**：不得写入密码、Token、私密链接等敏感信息；
- GitHub Token 使用 fine-grained 类型，仅授权目标仓库的 `Contents: Read and write`；
- Token 只通过环境变量或运行环境注入，**不得**写入仓库、提交历史、日志或对话输出；
- 后台密码与 Token 不放进任何前端可见的变量（不要加 `VITE_` 前缀）；
- 执行删除、批量替换、强推等高风险操作前，先向仓库所有者确认。

## 11. Git 协作

- 推送前先 `git pull --rebase`，避免覆盖他人在后台保存的数据；
- 合并 `data/nav.json` 冲突时以上一版为基线逐字段比对，不要整文件覆盖；
- 提交信息使用中文，格式建议 `类型(范围): 说明`，例如 `fix(icons): 修正酷狗图标为 50px 版本`；
- 不要提交 `node_modules/`、`dist/`、本地截图与临时脚本。

## 12. 常见任务

| 任务 | 做法 |
| --- | --- |
| 增加链接 | 在对应 `categories[].sites` 中追加对象，或通过后台“链接管理”新增 |
| 调整顺序 | 移动数组元素，后台提供置顶/上移/下移/置底 |
| 替换图标 | 上传新文件并使用新文件名，更新 `icon` 字段 |
| 修改默认搜索引擎 | 改 `search` 为某个 `engines[].id` |
| 更换皮肤/配色 | 改 `theme.skin` / `theme.palette`，配色必须在皮肤声明的列表中 |
| 关闭随机一言 | 后台“站点设置”取消勾选，或数据中置为关闭 |
| 新增搜索引擎 | 追加 `engines` 项，`url` 用 `%s` 代表搜索词，图标必填 |

## 13. 已知限制

- 静态站的图标与页面依赖构建，修改后需要等待一次部署（约 1 分钟），不像 PHP 站点即时生效；
- `immutable` 缓存意味着同名文件更新不会自动生效，必须以新文件名发布；
- 部分站点（反爬或仅提供 16px）无法自动抓取高清图标，需要人工提供图片；
- `data/nav.json` 是唯一数据源，后台与手动编辑同时进行时以最后一次提交为准。

## 14. 交付检查清单

- [ ] `npm run check:data` 通过
- [ ] `npm run build` 通过
- [ ] 视觉改动已本地截图确认
- [ ] 未提交任何密钥、Token、私密数据
- [ ] 图标使用新文件名（避免缓存）
- [ ] 提交信息清晰，推送后确认部署成功
