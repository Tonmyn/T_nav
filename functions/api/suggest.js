// GET /api/suggest?engine=baidu&q=关键词
// 搜索框联想词：按当前搜索引擎拉取对应服务，避免跨引擎混用。
const CACHE_TTL = 5 * 60 * 1000
const CACHE_LIMIT = 300
const cache = new Map()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  })
}

function getCached(key) {
  const item = cache.get(key)
  if (!item) return null
  if (Date.now() > item.expires) {
    cache.delete(key)
    return null
  }
  return item.data
}

function setCached(key, data) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value)
  cache.set(key, { data, expires: Date.now() + CACHE_TTL })
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 3500) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/** 解析 osjson / Firefox 风格 JSON：[query, [suggestions]] */
function parseSuggestArray(data) {
  if (!Array.isArray(data)) return []
  const list = Array.isArray(data[1]) ? data[1] : []
  return list.map((item) => String(item || '').trim()).filter(Boolean)
}

async function fromBaidu(q) {
  // 优先 sugrec（UTF-8 JSON）
  try {
    const response = await fetchWithTimeout(
      `https://www.baidu.com/sugrec?prod=pc&from=pc_web&wd=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': UA, Referer: 'https://www.baidu.com/' } },
    )
    if (response.ok) {
      const data = await response.json()
      const list = (data.g || []).map((item) => String(item.q || '').trim()).filter(Boolean)
      if (list.length) return list
    }
  } catch {
    /* 尝试 JSONP */
  }
  try {
    const response = await fetchWithTimeout(
      `https://suggestion.baidu.com/su?wd=${encodeURIComponent(q)}&ie=utf-8&oe=utf-8&cb=cb`,
      { headers: { 'User-Agent': UA, Referer: 'https://www.baidu.com/' } },
    )
    if (!response.ok) return []
    const text = await response.text()
    const match = text.match(/s:(\[[\s\S]*?\])/)
    return match ? JSON.parse(match[1]).map((s) => String(s).trim()).filter(Boolean) : []
  } catch {
    return []
  }
}

async function fromBing(q) {
  try {
    const response = await fetchWithTimeout(
      `https://api.bing.com/osjson.aspx?query=${encodeURIComponent(q)}&market=zh-CN`,
      { headers: { 'User-Agent': UA } },
    )
    if (!response.ok) return []
    return parseSuggestArray(await response.json())
  } catch {
    return []
  }
}

async function fromGoogle(q) {
  try {
    const response = await fetchWithTimeout(
      `https://suggestqueries.google.com/complete/search?client=firefox&hl=zh-CN&q=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': UA } },
    )
    if (!response.ok) return []
    return parseSuggestArray(await response.json())
  } catch {
    return []
  }
}

async function fromSogou(q) {
  try {
    const response = await fetchWithTimeout(
      `https://www.sogou.com/suggnew/ajajjson?key=${encodeURIComponent(q)}&type=web&encodein=utf-8&encodeout=utf-8`,
      { headers: { 'User-Agent': UA, Referer: 'https://www.sogou.com/' } },
    )
    if (!response.ok) return []
    const text = await response.text()
    // 常见返回为 JSON 数组根节点：["词1","词2"]
    const data = JSON.parse(text)
    return Array.isArray(data) ? data.map((s) => String(s).trim()).filter(Boolean) : []
  } catch {
    return []
  }
}

async function fromBili(q) {
  try {
    const response = await fetchWithTimeout(
      `https://s.search.bilibili.com/main/suggest?term=${encodeURIComponent(q)}`,
      { headers: { 'User-Agent': UA, Referer: 'https://search.bilibili.com/' } },
    )
    if (!response.ok) return []
    const data = await response.json()
    const tags = data.result?.tag || []
    return tags.map((item) => String(item.value || item.term || '').trim()).filter(Boolean)
  } catch {
    return []
  }
}

async function from360(q) {
  try {
    const response = await fetchWithTimeout(
      `https://sug.so.360.cn/suggest?word=${encodeURIComponent(q)}&encodein=utf-8&encodeout=utf-8`,
      { headers: { 'User-Agent': UA, Referer: 'https://www.so.com/' } },
    )
    if (!response.ok) return []
    const data = await response.json()
    return (data.result || []).map((item) => String(item.word || '').trim()).filter(Boolean)
  } catch {
    return []
  }
}

/** 按引擎分发；未知引擎回退 360，明确不支持的直接返回空 */
async function suggestFor(engine, q) {
  switch (String(engine || '').toLowerCase()) {
    case 'baidu':
      return fromBaidu(q)
    case 'bing':
      return fromBing(q)
    case 'google':
      return fromGoogle(q)
    case 'sogou':
      return fromSogou(q)
    case 'bili':
    case 'bilibili':
      return fromBili(q)
    case 'zhihu':
    case 'weibo':
    case 'fanyi':
      return []
    case '360':
    case 'so':
      return from360(q)
    default:
      return from360(q)
  }
}

export default async function onRequestGet(context) {
  const url = new URL(context.request.url)
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 50)
  const engine = String(url.searchParams.get('engine') || 'baidu').trim().slice(0, 30)
  if (!q) return json({ success: true, data: [], engine })

  const cacheKey = `${engine}:${q}`
  const cached = getCached(cacheKey)
  if (cached) return json({ success: true, data: cached, engine })

  const list = await suggestFor(engine, q)
  const unique = [...new Set(list)].slice(0, 8)
  if (unique.length) setCached(cacheKey, unique)
  return json({ success: true, data: unique, engine })
}
