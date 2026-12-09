/**
 * 右上角天气：由边缘函数 /api/weather 代取，Key 只存在于环境变量。
 *
 * - 未配置 Key / Key 无效 / 网络失败时静默隐藏；
 * - 结果缓存 1 小时，减少函数调用；
 * - 前端不接触任何 Key。
 */
import { ref } from 'vue'

const CACHE_KEY = 'tnav:weather:v2'
const CACHE_TTL = 60 * 60 * 1000

function readCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const { time, value } = JSON.parse(raw)
    return Date.now() - time > CACHE_TTL ? null : value || null
  } catch {
    return null
  }
}

function writeCache(value) {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ time: Date.now(), value }))
  } catch {
    /* 隐私模式可能不可写，忽略 */
  }
}

export function useWeather() {
  const text = ref('')
  const icon = ref('')

  async function load() {
    const cached = readCache()
    if (cached) {
      text.value = cached.text || ''
      icon.value = cached.icon || ''
      return
    }
    try {
      const response = await fetch('/api/weather', { cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const result = await response.json()
      if (!result.success || !result.data) throw new Error(result.error || '天气不可用')
      const { city, condition, temp, icon: iconUrl } = result.data
      const value = [city, condition, temp != null ? `${temp}°C` : ''].filter(Boolean).join(' ')
      if (!value) throw new Error('天气数据为空')
      text.value = value
      icon.value = iconUrl || ''
      // 城市名仍是英文时说明中文归属地暂时失败，不写缓存，下次访问重试
      if (/[\u4e00-\u9fa5]/.test(value)) {
        writeCache({ text: value, icon: icon.value })
      }
    } catch {
      text.value = ''
      icon.value = ''
    }
  }

  load()

  return { text, icon }
}
