// GET /api/meta?url=https://example.com
// 抓取目标页面的 <title> 与 favicon，供后台「获取」按钮自动填充
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
}

export async function onRequestOptions() {
  return new Response(null, { headers: CORS })
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS })
}

function isPrivateHost(hostname) {
  const h = hostname.toLowerCase()
  if (h === 'localhost' || h.endsWith('.local')) return true
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h)) return true
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true
  if (/^169\.254\./.test(h)) return true
  if (h === '::1' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true
  return false
}

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
}

function pickIcon(html, baseUrl) {
  const links = (html.match(/<link\b[^>]*>/gi) || []).filter((tag) =>
    /rel\s*=\s*["']?[^"'>]*icon/i.test(tag) && !/mask-icon/i.test(tag),
  )
  let best = { score: -1, url: '' }
  for (const tag of links) {
    const href = tag.match(/href\s*=\s*["']([^"']+)["']/i)?.[1]
    if (!href) continue
    let url
    try {
      url = new URL(href, baseUrl).href
    } catch {
      continue
    }
    let score = 0
    if (/apple-touch/i.test(tag)) score += 300
    if (/\.svg(\?|$)/i.test(url)) score += 1000
    const sizes = tag.match(/sizes\s*=\s*["']([^"']+)["']/i)?.[1]
    const dim = sizes && sizes.match(/(\d+)/)
    if (dim) score += Number(dim[1])
    if (score > best.score) best = { score, url }
  }
  return best.url
}

export async function onRequestGet(context) {
  const { request } = context
  const raw = new URL(request.url).searchParams.get('url')
  if (!raw) return json({ success: false, error: '缺少 url 参数' }, 400)

  let target
  try {
    target = new URL(raw.startsWith('http') ? raw : `https://${raw}`)
  } catch {
    return json({ success: false, error: 'url 格式不正确' }, 400)
  }
  if (!/^https?:$/.test(target.protocol) || isPrivateHost(target.hostname)) {
    return json({ success: false, error: '该地址不允许抓取' }, 400)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(target.href, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    })
    const html = (await res.text()).slice(0, 400_000)

    const title = decodeEntities(
      (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim(),
    ).slice(0, 60)
    const icon = pickIcon(html, target.href) || `https://favicon.im/${target.hostname}?larger=true`

    return json({ success: true, data: { title, icon, host: target.hostname, status: res.status } })
  } catch (error) {
    const fallback = `https://favicon.im/${target.hostname}?larger=true`
    return json({
      success: true,
      data: { title: '', icon: fallback, host: target.hostname, warning: error.message },
    })
  } finally {
    clearTimeout(timer)
  }
}
