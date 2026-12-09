// GET /api/weather
// 读取环境变量 WEATHER_API_KEY，代理 WeatherAPI 当前天气。
// 返回精简结构，供前台右上角显示；未配置 Key 或请求失败时返回 success:false。
// 注意：环境变量在部署时注入，修改 WEATHER_API_KEY 后需要重新部署一次。
const WEATHER_API = 'https://api.weatherapi.com/v1/current.json'

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  // 不同访客可能来自不同城市，禁止 CDN 缓存
  'Cache-Control': 'no-store',
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
}

/** 取访客 IP：不同平台的头名称不一致，按常见顺序尝试 */
function clientIp(request) {
  const headers = request.headers
  for (const name of ['x-forwarded-for', 'x-real-ip', 'x-client-ip', 'cf-connecting-ip', 'eo-connecting-ip']) {
    const value = headers.get(name)
    if (value) return value.split(',')[0].trim()
  }
  return ''
}

/** 内网/保留地址不用于定位，回退到 auto:ip */
function isPrivateIp(ip) {
  if (!ip) return true
  if (ip === '::1' || ip.startsWith('127.') || ip.startsWith('10.')) return true
  if (ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true
  if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true
  return false
}

export default async function onRequestGet(context) {
  const key = String(context.env?.WEATHER_API_KEY || '').trim()
  if (!key) return json({ success: false, error: '未配置 WEATHER_API_KEY' })

  const ip = clientIp(context.request)
  const query = isPrivateIp(ip) ? 'auto:ip' : ip

  try {
    const url =
      `${WEATHER_API}?key=${encodeURIComponent(key)}` +
      `&q=${encodeURIComponent(query)}&lang=zh&aqi=no`
    const response = await fetch(url, { headers: { 'User-Agent': 'T-Nav' } })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    const current = data.current
    if (!current || current.temp_c == null) throw new Error('天气数据缺失')

    return json({
      success: true,
      data: {
        city: data.location?.name || '',
        condition: current.condition?.text || '',
        icon: current.condition?.icon ? `https:${current.condition.icon}` : '',
        temp: Math.round(current.temp_c),
      },
    })
  } catch (error) {
    return json({ success: false, error: error.message })
  }
}
