// GET /api/suggest?q=关键词
// 搜索框联想词：代理 360 搜索建议，失败回退 Baidu，避免浏览器跨域限制。
const CACHE_TTL = 5 * 60 * 1000
const CACHE_LIMIT = 300
const cache = new Map()

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // 联想词按 query 变化，允许短缓存；同一 query 5 分钟内复用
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

/** 360 搜索建议 */
async function from360(q) {
  const response = await fetchWithTimeout(
    `https://sug.so.360.cn/suggest?word=${encodeURIComponent(q)}&encodein=utf-8&encodeout=utf-8`,
    { headers: { 'User-Agent': UA, Referer: 'https://www.so.com/' } },
  )
  if (!response.ok) return []
  const data = await response.json()
  return (data.result || []).map((item) => String(item.word || '').trim()).filter(Boolean)
}

/** 百度搜索建议（备用） */
async function fromBaidu(q) {
  const response = await fetchWithTimeout(
    `https://www.baidu.com/sugrec?prod=pc&from=pc_web&wd=${encodeURIComponent(q)}`,
    { headers: { 'User-Agent': UA, Referer: 'https://www.baidu.com/' } },
  )
  if (!response.ok) return []
  const data = await response.json()
  return (data.g || []).map((item) => String(item.q || '').trim()).filter(Boolean)
}

export default async function onRequestGet(context) {
  const url = new URL(context.request.url)
  const q = String(url.searchParams.get('q') || '').trim().slice(0, 50)
  if (!q) return json({ success: true, data: [] })

  const cached = getCached(q)
  if (cached) return json({ success: true, data: cached })

  let list = []
  try {
    list = await from360(q)
  } catch {
    /* 尝试百度 */
  }
  if (!list.length) {
    try {
      list = await fromBaidu(q)
    } catch {
      /* 都失败则返回空 */
    }
  }

  const unique = [...new Set(list)].slice(0, 8)
  if (unique.length) setCached(q, unique)
  return json({ success: true, data: unique })
}
