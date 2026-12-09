/**
 * 右上角天气：由边缘函数 /api/weather 代取，Key 只存在于环境变量。
 *
 * - 未配置 Key / Key 无效 / 网络失败时静默隐藏；
 * - 结果缓存 10 分钟，减少函数调用；
 * - 前端不接触任何 Key。
 */
import { ref } from 'vue'

const CACHE_KEY = 'tnav:weather'
const CACHE_TTL = 60 * 60 * 1000

function readCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return ''
    const { time, value } = JSON.parse(raw)
    return Date.now() - time > CACHE_TTL ? '' : value || ''
  } catch {
    return ''
  }
}

function writeCache(value) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), value }))
  } catch {
    /* 隐私模式可能不可写，忽略 */
  }
}

/** WeatherAPI 天气代码 → emoji（按世界气象组织代码分组） */
function weatherEmoji(code, isDay) {
  if ([1000].includes(code)) return isDay ? '☀️' : '🌙'
  if ([1003].includes(code)) return '⛅'
  if ([1006, 1009].includes(code)) return '☁️'
  if ([1030, 1135, 1147].includes(code)) return '🌫️'
  if ([1066, 1069, 1072, 1114, 1117, 1204, 1210, 1213, 1216, 1219, 1222, 1225, 1237, 1255, 1258, 1261, 1264].includes(code)) return '❄️'
  if ([1087, 1273, 1276, 1279, 1282].includes(code)) return '⛈️'
  if ([1063, 1150, 1153, 1168, 1171, 1180, 1183, 1186, 1189, 1192, 1195, 1198, 1201, 1207, 1240, 1243, 1246].includes(code)) return '🌧️'
  return '🌤️'
}

export function useWeather() {
  const text = ref('')

  async function load() {
    const cached = readCache()
    if (cached) {
      text.value = cached
      return
    }
    try {
      const response = await fetch('/api/weather', { cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const result = await response.json()
      if (!result.success || !result.data) throw new Error(result.error || '天气不可用')
      const { city, condition, temp, code = 0, isDay = true } = result.data
      const emoji = weatherEmoji(code, isDay)
      const value = [emoji, city, condition, temp != null ? `${temp}°C` : ''].filter(Boolean).join(' ')
      if (!value) throw new Error('天气数据为空')
      text.value = value
      writeCache(value)
    } catch {
      text.value = ''
    }
  }

  load()

  return { text }
}
