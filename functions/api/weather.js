// GET /api/weather
// 读取环境变量 WEATHER_API_KEY，代理 WeatherAPI 当前天气。
// 返回精简结构，供前台右上角显示；未配置 Key 或请求失败时返回 success:false。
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

/**
 * 用中文 IP 归属地服务取城市名。
 * WeatherAPI 只翻译天气描述，城市名仍是英文；这里失败不影响天气本身。
 */
async function lookupChineseCity(ip) {
  if (!ip || isPrivateIp(ip)) return ''
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    const response = await fetch(`https://api.vore.top/api/IPdata?ip=${encodeURIComponent(ip)}`, {
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!response.ok) return ''
    const data = await response.json()
    const province = String(data.ipdata?.info1 || '')
    const city = String(data.ipdata?.info2 || province)
    // 直辖市没有“市”层级，直接显示直辖市名
    const municipalities = ['北京市', '上海市', '天津市', '重庆市']
    if (municipalities.includes(province)) return province.replace(/市$/, '')
    return city.replace(/[市区县]$/, '')
  } catch {
    return ''
  }
}

export default async function onRequestGet(context) {
  const key = String(context.env?.WEATHER_API_KEY || '').trim()
  if (!key) return json({ success: false, error: '未配置 WEATHER_API_KEY' })

  // EdgeOne 在 request.eo 上提供访客 IP；请求头不一定有 x-forwarded-for
  const ip = context.request?.eo?.clientIp || clientIp(context.request)
  const query = isPrivateIp(ip) ? 'auto:ip' : ip

  try {
    const url =
      `${WEATHER_API}?key=${encodeURIComponent(key)}` +
      `&q=${encodeURIComponent(query)}&lang=zh&aqi=no`
    const [response, chineseCity] = await Promise.all([
      fetch(url, { headers: { 'User-Agent': 'T-Nav' } }),
      lookupChineseCity(ip),
    ])
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    const current = data.current
    if (!current || current.temp_c == null) throw new Error('天气数据缺失')

    return json({
      success: true,
      data: {
        city: chineseCity || data.location?.name || '',
        condition: current.condition?.text || '',
        icon: current.condition?.icon ? `https:${current.condition.icon}` : '',
        temp: Math.round(current.temp_c),
      },
    })
  } catch (error) {
    return json({ success: false, error: error.message })
  }
}
