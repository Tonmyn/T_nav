// GET /api/weather
// 读取环境变量 WEATHER_API_KEY，代理 WeatherAPI 当前天气。
// 返回精简结构，供前台右上角显示；未配置 Key 或请求失败时返回 success:false。
const WEATHER_API = 'https://api.weatherapi.com/v1/current.json'

// 服务端按坐标分桶缓存：同一地区 1 小时内只请求一次上游，边缘实例内存级缓存
const CACHE_TTL = 60 * 60 * 1000
const CACHE_LIMIT = 500
const weatherCache = new Map()
// 中文城市名单独缓存 24 小时：天气刷新时即使反查偶发失败，也还能沿用上次的中文城市
const CITY_CACHE_TTL = 24 * 60 * 60 * 1000
const cityCache = new Map()

function getCachedCity(key) {
  const item = cityCache.get(key)
  if (!item) return ''
  if (Date.now() > item.expires) {
    cityCache.delete(key)
    return ''
  }
  return item.city
}

function setCachedCity(key, city) {
  if (cityCache.size >= CACHE_LIMIT) cityCache.delete(cityCache.keys().next().value)
  cityCache.set(key, { city, expires: Date.now() + CITY_CACHE_TTL })
}

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  // 不同访客可能来自不同城市，禁止 CDN 缓存
  'Cache-Control': 'no-store',
}

function getCached(key) {
  const item = weatherCache.get(key)
  if (!item) return null
  if (Date.now() > item.expires) {
    weatherCache.delete(key)
    return null
  }
  return item.data
}

function setCached(key, data) {
  if (weatherCache.size >= CACHE_LIMIT) {
    // 简单淘汰最早插入的一条，避免无限增长
    const oldest = weatherCache.keys().next().value
    weatherCache.delete(oldest)
  }
  weatherCache.set(key, { data, expires: Date.now() + CACHE_TTL })
}

const SHARED_CACHE_ORIGIN = 'https://weather-cache.local/'

/** 边缘 Cache API（同一节点内跨实例共享），不可用时静默跳过 */
async function sharedGet(key) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return null
    const response = await caches.default.match(new Request(SHARED_CACHE_ORIGIN + encodeURIComponent(key)))
    return response ? await response.json() : null
  } catch {
    return null
  }
}

async function sharedSet(key, data) {
  try {
    if (typeof caches === 'undefined' || !caches.default) return
    await caches.default.put(
      new Request(SHARED_CACHE_ORIGIN + encodeURIComponent(key)),
      new Response(JSON.stringify(data), {
        headers: { 'content-type': 'application/json', 'cache-control': `max-age=${CACHE_TTL / 1000}` },
      }),
    )
  } catch {
    /* 忽略缓存写入失败 */
  }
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
 * 依次尝试国内服务，任一成功即可。
 */
async function fetchWithTimeout(url, timeoutMs = 5000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function normalizeCity(city) {
  const text = String(city || '').trim()
  if (!text || !/[\u4e00-\u9fa5]/.test(text)) return ''
  return text.replace(/[市区县]$/, '')
}

/** 用 EdgeOne 提供的经纬度反查中文城市名（不依赖访客 IP 库） */
async function lookupChineseCityByCoords(lat, lon) {
  if (lat == null || lon == null) return ''
  try {
    const response = await fetchWithTimeout(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=zh`,
    )
    if (!response.ok) return ''
    const data = await response.json()
    if (!String(data.countryCode || '').includes('CN')) return ''
    const province = String(data.principalSubdivision || '').replace(/區/g, '区')
    const city = String(data.city || data.locality || province).replace(/區/g, '区')
    const municipalities = ['北京市', '上海市', '天津市', '重庆市']
    return normalizeCity(municipalities.includes(province) ? province : city)
  } catch {
    return ''
  }
}

async function lookupChineseCity(ip) {
  if (!ip || isPrivateIp(ip)) return ''

  // 1. pconline：国内接口，响应为 GBK 编码
  try {
    const response = await fetchWithTimeout(`https://whois.pconline.com.cn/ipJson.jsp?ip=${encodeURIComponent(ip)}&json=true`)
    if (response.ok) {
      const buffer = await response.arrayBuffer()
      const text = new TextDecoder('gbk').decode(buffer)
      const json = JSON.parse(text.slice(text.indexOf('{')))
      const city = normalizeCity(json.city || json.pro)
      if (city) return city
    }
  } catch {
    /* 换下一个 */
  }

  // 2. vore：info1 省 / info2 市
  try {
    const response = await fetchWithTimeout(`https://api.vore.top/api/IPdata?ip=${encodeURIComponent(ip)}`)
    if (response.ok) {
      const data = await response.json()
      const province = String(data.ipdata?.info1 || '')
      const city = String(data.ipdata?.info2 || province)
      const municipalities = ['北京市', '上海市', '天津市', '重庆市']
      const normalized = normalizeCity(municipalities.includes(province) ? province : city)
      if (normalized) return normalized
    }
  } catch {
    /* 换下一个 */
  }

  // 3. zxinc：country 形如“中国–江苏–南京”
  try {
    const response = await fetchWithTimeout(`https://ip.zxinc.org/api.php?type=json&ip=${encodeURIComponent(ip)}`)
    if (response.ok) {
      const data = await response.json()
      const raw = String(data.data?.country || data.data?.location || '')
      const parts = raw.split(/[–\t\s]+/).filter(Boolean)
      for (const candidate of [parts[2], parts[1]]) {
        const normalized = normalizeCity(candidate)
        if (normalized) return normalized
      }
    }
  } catch {
    /* 都失败则回退英文城市名 */
  }

  return ''
}

export default async function onRequestGet(context) {
  const key = String(context.env?.WEATHER_API_KEY || '').trim()
  if (!key) return json({ success: false, error: '未配置 WEATHER_API_KEY' })

  const geo = context.request?.eo?.geo || {}
  const ip = context.request?.eo?.clientIp || clientIp(context.request)
  const hasCoords = Number.isFinite(Number(geo.latitude)) && Number.isFinite(Number(geo.longitude))

  // 同一坐标（约 1km 精度）一小时内共用一次上游请求
  // 缓存键带版本号：逻辑变更时避免命中旧结果（例如旧版缓存的英文城市名）
  const cacheKey = hasCoords
    ? `v2:geo:${Number(geo.latitude).toFixed(2)},${Number(geo.longitude).toFixed(2)}`
    : `v2:ip:${ip || 'auto'}`

  const memoryCached = getCached(cacheKey)
  if (memoryCached) {
    return json({ success: true, data: memoryCached, cached: true })
  }

  const sharedCached = await sharedGet(cacheKey)
  if (sharedCached) {
    setCached(cacheKey, sharedCached)
    return json({ success: true, data: sharedCached, cached: true })
  }

  const query = hasCoords ? `${Number(geo.latitude).toFixed(3)},${Number(geo.longitude).toFixed(3)}` : isPrivateIp(ip) ? 'auto:ip' : ip

  try {
    const url =
      `${WEATHER_API}?key=${encodeURIComponent(key)}` +
      `&q=${encodeURIComponent(query)}&lang=zh&aqi=no`
    const [response, coordsCity, ipCity] = await Promise.all([
      fetch(url, { headers: { 'User-Agent': 'T-Nav' } }),
      hasCoords ? lookupChineseCityByCoords(geo.latitude, geo.longitude) : Promise.resolve(''),
      hasCoords ? Promise.resolve('') : lookupChineseCity(ip),
    ])
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()
    const current = data.current
    if (!current || current.temp_c == null) throw new Error('天气数据缺失')

    const cityKey = `v2:${cacheKey}`
    const chineseCity = coordsCity || ipCity || getCachedCity(cityKey)
    if (coordsCity || ipCity) setCachedCity(cityKey, chineseCity)
    const payload = {
      // 只展示中文城市；反查失败且无历史缓存时留空，不退回英文地名
      city: chineseCity || '',
      condition: current.condition?.text || '',
      icon: current.condition?.icon ? `https:${current.condition.icon}` : '',
      temp: Math.round(current.temp_c),
    }
    // 中文城市名拿到才缓存；否则下次请求重新尝试反查
    if (chineseCity) {
      setCached(cacheKey, payload)
      await sharedSet(cacheKey, payload)
    }
    return json({ success: true, data: payload })
  } catch (error) {
    return json({ success: false, error: error.message })
  }
}
