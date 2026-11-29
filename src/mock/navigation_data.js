/**
 * 数据入口：只认 data/nav.json（人类可手改的纯 JSON）。
 * 组件内部仍使用 mao_nav 原本的结构（id / order / description），
 * 由下面的 normalize 负责补齐，改 JSON 的人不需要关心这些内部字段。
 */
import navJson from '../../data/nav.json'
import { mockData as defaultMockData } from './mock_data.js'

const FAVICON_API = 'https://favicon.im/'
const isAssetLike = (v) => /^(https?:\/\/|sitelogo\/|\/)/i.test(String(v || '').trim())
const FALLBACK_SEARCH = ['google', 'baidu', 'bing', 'duckduckgo']

function hostOf(url) {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/** 没写 icon 时：先用 favicon 服务，最终由组件 onerror 兜底成首字 */
function resolveIcon(site) {
  if (site.icon) return site.icon
  const host = hostOf(site.url || '')
  return host ? `${FAVICON_API}${host}?larger=true` : ''
}

export function normalizeNavJson(raw) {
  const categories = (raw.categories || []).map((cat, ci) => ({
    id: cat.id || `cat-${ci + 1}`,
    name: cat.name || '未命名分类',
    emoji: cat.emoji || (cat.icon && !isAssetLike(cat.icon) ? cat.icon : ''),
    icon: cat.icon && isAssetLike(cat.icon) ? cat.icon : '',
    color: cat.color || '',
    enabled: cat.enabled !== false,
    order: ci,
    sites: (cat.sites || []).map((site, si) => ({
      id: site.id || `site-${ci + 1}-${si + 1}`,
      name: site.name || '',
      url: site.url || '',
      description: site.note ?? site.description ?? '',
      icon: site.icon || '',
      color: site.color || '',
      enabled: site.enabled !== false,
      order: si,
    })),
  }))

  return {
    title: raw.title || defaultMockData.title,
    heroTitle: raw.heroTitle || raw.title || defaultMockData.title,
    icp: raw.footer || '',
    description: raw.description || '',
    search: (() => {
      const value = typeof raw.search === 'string' ? raw.search : raw.search?.default
      return FALLBACK_SEARCH.includes(value) ? value : 'bing'
    })(),
    theme: {
      skin: raw.theme?.skin || 'default',
      palette: raw.theme?.palette || (['flat', 'glass', 'ink', 'paper'].includes(raw.theme?.skin) ? raw.theme.skin : 'flat'),
      mode: raw.theme?.mode || 'auto',
      background: raw.theme?.background || 'bing',
    },
    engines: (raw.engines || []).map((e, i) => ({
      ...e,
      id: e.id || `engine-${i + 1}`,
      color: e.color || '',
      enabled: e.enabled !== false,
      order: i,
    })),
    menu: (Array.isArray(raw.menu) ? raw.menu : []).map((m, i) => ({
      ...m,
      color: m.color || '',
      enabled: m.enabled !== false,
      order: i,
    })),
    about: raw.about || '',
    logo: raw.logo || '',
    beian: raw.beian || '',
    seoDescription: raw.seoDescription || '',
    seoKeywords: raw.seoKeywords || '',
    hitokoto: raw.hitokoto !== false,
    target: raw.target === '_blank' ? '_blank' : '_self',
    categories,
    _source: 'nav.json',
    _raw: raw,
  }
}

export const mockData = normalizeNavJson(navJson)
export const isUsingUserData = true
