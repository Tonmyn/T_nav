#!/usr/bin/env node
// 数据体检：node tools/check-nav-data.mjs [文件路径]
// 目的：手改 nav.json 之后，提交前先把低级错误拦住（语法/字段/URL）。
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const file = process.argv[2] || 'data/nav.json';
const errors = [];
const warns = [];

function lineOf(text, pos) {
  return text.slice(0, pos).split('\n').length;
}

let raw;
try {
  raw = readFileSync(file, 'utf8');
} catch (e) {
  console.error(`✗ 读不到文件：${file}`);
  process.exit(1);
}

let data;
try {
  data = JSON.parse(raw);
} catch (e) {
  const m = /position (\d+)/.exec(e.message);
  const pos = m ? Number(m[1]) : 0;
  console.error(`✗ JSON 语法错误：第 ${lineOf(raw, pos)} 行附近\n  ${e.message}`);
  process.exit(1);
}

const isStr = (v) => typeof v === 'string' && v.trim() !== '';

if (!isStr(data.title)) errors.push('顶层 title 必填且不能为空');
if (!Array.isArray(data.categories) || data.categories.length === 0) errors.push('categories 必须是非空数组');

const seenCat = new Set();
(data.categories || []).forEach((cat, ci) => {
  const where = `categories[${ci}]`;
  if (!isStr(cat.name)) errors.push(`${where}.name 必填`);
  else if (seenCat.has(cat.name)) errors.push(`${where}.name 重复：${cat.name}`);
  else seenCat.add(cat.name);
  if (!Array.isArray(cat.sites)) { errors.push(`${where}.sites 必须是数组`); return; }
  const seenUrl = new Map();
  cat.sites.forEach((site, si) => {
    const at = `${where}.sites[${si}]`;
    if (!isStr(site.name)) errors.push(`${at}.name 必填`);
    if (!isStr(site.url)) errors.push(`${at}.url 必填`);
    else if (!/^https?:\/\//i.test(site.url)) errors.push(`${at}.url 必须以 http:// 或 https:// 开头：${site.url}`);
    else {
      const key = site.url.replace(/\/+$/, '').toLowerCase();
      if (seenUrl.has(key)) warns.push(`${at} 与 ${seenUrl.get(key)} 的 URL 重复（仍是允许的）`);
      else seenUrl.set(key, at);
    }
    if (site.icon != null && typeof site.icon !== 'string') errors.push(`${at}.icon 必须是字符串`);
    else if (typeof site.icon === 'string' && site.icon.trim() !== '' && !/^(https?:\/\/|data:)/i.test(site.icon)) {
      // 本地图标：相对路径按 public/ 解析，检查文件是否存在
      const local = join('public', site.icon.replace(/^\//, ''));
      if (!existsSync(local)) warns.push(`${at}.icon 本地文件不存在：public/${site.icon.replace(/^\//, '')}（会退回 favicon/首字兜底）`);
    }
    if (site.note != null && typeof site.note !== 'string') errors.push(`${at}.note 必须是字符串`);
  });
});

(data.engines || []).forEach((e, i) => {
  const at = `engines[${i}]`;
  if (!isStr(e.id)) errors.push(`${at}.id 必填`);
  if (!isStr(e.name)) errors.push(`${at}.name 必填`);
  if (!isStr(e.url)) errors.push(`${at}.url 必填`);
  else if (!e.url.includes('%s')) warns.push(`${at}.url 里没有 %s，搜索词不会被代入：${e.url}`);
});

const t = data.theme || {};
// 皮肤来自 src/skins/<id>/skin.json，配色由皮肤自己声明
import { readdirSync } from 'node:fs';
const skinsDir = new URL('../src/skins/', import.meta.url);
const SKINS = existsSync(skinsDir)
  ? readdirSync(skinsDir).filter((name) => existsSync(new URL(`${name}/skin.json`, skinsDir)))
  : [];

function skinPalettes(id) {
  try {
    const meta = JSON.parse(readFileSync(new URL(`${id}/skin.json`, skinsDir), 'utf8'));
    return (meta.palettes || []).map((p) => p.id);
  } catch {
    return [];
  }
}
const MODES = ['auto', 'light', 'dark'];
if (t.skin && !SKINS.includes(t.skin)) warns.push(`theme.skin 不是 src/skins 下的皮肤：${t.skin}（可用：${SKINS.join('/')}）`);
if (t.palette) {
  const list = skinPalettes(t.skin);
  if (list.length && !list.includes(t.palette)) {
    warns.push(`theme.palette 不在皮肤 ${t.skin} 的配色里：${t.palette}（可用：${list.join('/')}）`);
  }
}
if (t.mode && !MODES.includes(t.mode)) warns.push(`theme.mode 不在 ${MODES.join('/')} 里：${t.mode}`);

const total = (data.categories || []).reduce((n, c) => n + (c.sites?.length || 0), 0);
const noIcon = (data.categories || []).reduce((n, c) => n + (c.sites || []).filter((s) => !s.icon).length, 0);

warns.forEach((w) => console.warn(`⚠ ${w}`));
if (errors.length) {
  errors.forEach((e) => console.error(`✗ ${e}`));
  console.error(`\n共 ${errors.length} 处错误，未通过。`);
  process.exit(1);
}
console.log(`✓ 数据检查通过：${data.categories.length} 个分类 / ${total} 条链接 / ${noIcon} 条暂无图标`);
if (warns.length) console.log(`  （${warns.length} 条提醒，不影响构建）`);
