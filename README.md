# T-Nav

> 一个部署在 **EdgeOne Makers** 上的网址导航站：分类卡片 + 多引擎搜索 + 多套皮肤 + Bing 每日壁纸。
> 所有链接数据保存在仓库内的一个 JSON 文件里，可通过管理后台维护，也可以直接手改。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Vue](https://img.shields.io/badge/Vue-3.5-4FC08D?logo=vue.js)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite)](https://vitejs.dev/)
[![EdgeOne Makers](https://img.shields.io/badge/Deploy-EdgeOne%20Makers-006EFF)](https://pages.edgeone.ai/)

## 功能

- **分类卡片** —— 全屏背景、居中标题、分类卡片，每卡 8 列图标网格（桌面 8 / 平板 4 / 手机 3）
- **多引擎搜索** —— 引擎切换 + 大搜索框
- **搜索联想（可选）** —— 后台开关，默认关闭，统一由服务端代理获取联想词
- **右上角天气（可选）** —— 配置 `WEATHER_API_KEY` 后显示中文城市、天气与 API 图标
- **皮肤体系** —— 皮肤决定布局（默认 / 紧凑），配色决定颜色（极简 / 玻璃 / 暗夜 / 纸墨），支持明暗与跟随系统
- **皮肤可扩展** —— 每套皮肤是 `src/skins/<id>/` 下的独立目录，复制即可新增
- **Bing 每日壁纸** —— 每天自动更换，可切纯色或自定义图片
- **网页一言** —— 副标题从 `public/quotes.txt` 随机取一句，每次刷新都会变
- **管理后台 `/admin`** —— 分类与链接增删改、拖拽排序、图标获取，保存后提交到仓库并触发部署
- **数据可手改** —— 链接、图标、注释都在 [`data/nav.json`](data/nav.json)，不写代码也能维护
- **图标来源灵活** —— 本地文件、网络地址、自动获取，或留空使用默认 emoji
- **响应式** —— 桌面、平板、手机

## 给 AI 助手

仓库根目录提供 [`AGENTS.md`](AGENTS.md)，说明项目结构、数据模型、图标规范、缓存策略与安全边界。fork 后把它交给 AI 助手，并提供仅有该仓库写权限的 GitHub Token，即可让助手代为维护数据与页面。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | Vue 3 + Vite |
| 托管 | EdgeOne Makers（静态资源 + 边缘函数） |
| 数据 | 仓库内 `data/nav.json`（无数据库） |
| 后台 | `/admin`，通过 GitHub API 提交数据变更 |

## 快速开始

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 构建前会先执行数据校验
```

## 数据

```
data/nav.json      # 分类、链接、图标、注释、搜索引擎、皮肤默认值
data/README.md     # 字段说明
public/sitelogo/   # 本地图标
```

构建时把 `nav.json` 打包进产物，访客不访问 GitHub；仓库同时承担数据源与版本历史。

## 部署

部署流程、环境变量、域名与排错见 **[Wiki：部署到 EdgeOne Makers](../../wiki/Deploy-EdgeOne-Makers)**。
数据字段与维护方式见 **[Wiki：数据维护](../../wiki/Data-Maintenance)**。

## 目录结构

```
├── data/nav.json                # 唯一数据源
├── public/sitelogo/             # 本地图标
├── src/
│   ├── views/                   # 首页、管理后台
│   ├── components/              # 后台编辑器组件
│   ├── skins/                  # 皮肤：每个文件夹一套（skin.json + Layout.vue + palettes/）
│   ├── mock/navigation_data.js  # 读取 nav.json 并补全内部字段
│   ├── apis/useGitHubAPI.js     # 后台读写仓库内的 nav.json
│   └── utils/                   # 通用工具（url / list / file）
├── functions/                   # 边缘函数：GitHub 写回、标题/图标抓取、Bing 壁纸
├── tools/check-nav-data.mjs     # 数据校验脚本
└── edgeone.json                 # 构建配置
```

## 来源与许可

- 本项目 fork 自 [mao_nav](https://github.com/maodeyu180/mao_nav)（MIT），沿用其工程结构、管理后台、GitHub 写回与部署方式。
- 首页布局与交互参考 [LyLme Spage](https://gitee.com/LyLme/lylme_spage)（仅参考界面形态，未复用其服务端代码）。
- 部分代码由 DSH（DeepSeek Harness）生成。
- 本项目以 [MIT](LICENSE) 发布，保留上游版权声明。

## 致谢

- [mao_nav](https://github.com/maodeyu180/mao_nav)
- [LyLme Spage](https://gitee.com/LyLme/lylme_spage)
- [EdgeOne Makers](https://pages.edgeone.ai/)

<details>
<summary>项目背景（可选阅读）</summary>

这个项目用于替换一套自建的 PHP 导航站（LyLme Spage + MySQL）。替换时保留原有的使用习惯：全屏壁纸、居中大标题、引擎药丸 + 大搜索框、分类白卡八列网格、右上角日期时钟；同时新增两项能力：多套皮肤切换、Bing 每日壁纸。

技术上刻意避开数据库：数据是一个 JSON 文件，放在仓库里，既能让不写代码的人直接维护，也天然带有版本历史，迁移时不受平台约束。

</details>
