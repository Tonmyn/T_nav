// Bing 每日背景。
// 数据来源：项目内 /api/bing（EdgeOne 上的边缘函数），拿不到时退回 302 图片服务，
// 两者都失败就保持皮肤自带的纯色，不出现破图。

const CACHE_KEY = 'tnav.bing'
const FALLBACK_IMAGE = 'https://bing.ee123.net/img/'

function today() {
  return new Date().toISOString().slice(0, 10)
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    return data && data.date === today() ? data : null
  } catch {
    return null
  }
}

function writeCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data))
  } catch {
    /* ignore */
  }
}

export async function loadBingBackground() {
  const cached = readCache()
  if (cached?.url) return cached

  try {
    const res = await fetch('/api/bing', { headers: { Accept: 'application/json' } })
    if (res.ok) {
      const data = await res.json()
      if (data?.url) {
        const payload = { ...data, date: today() }
        writeCache(payload)
        return payload
      }
    }
  } catch {
    /* 忽略，走兜底 */
  }

  return { url: FALLBACK_IMAGE, title: '', copyright: '', fallback: true }
}
