/**
 * 右上角天气：有 Key 才请求，失败静默隐藏。
 *
 * 数据源为 WeatherAPI 的 current 接口：
 * - `q=auto:ip` 由服务端按访客 IP 定位，不需要城市配置；
 * - `lang=zh` 返回中文天气描述；
 * - 结果缓存 10 分钟，避免每次刷新都消耗额度。
 *
 * Key 存在 data/nav.json 中，属于公开数据，建议单独申请、不要复用其他服务。
 */
import { ref, watch } from 'vue'

const CACHE_TTL = 10 * 60 * 1000
const CACHE_PREFIX = 'tnav:weather:'

function readCache(key) {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key)
    if (!raw) return ''
    const { time, value } = JSON.parse(raw)
    if (Date.now() - time > CACHE_TTL) return ''
    return value || ''
  } catch {
    return ''
  }
}

function writeCache(key, value) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ time: Date.now(), value }))
  } catch {
    /* 隐私模式下可能不可写，忽略 */
  }
}

/**
 * @param {import('vue').Ref<string>} apiKey 天气 API Key
 * @returns {{ text: import('vue').Ref<string> }}
 */
export function useWeather(apiKey) {
  const text = ref('')

  async function load(key) {
    const token = String(key || '').trim()
    if (!token) {
      text.value = ''
      return
    }

    const cached = readCache(token)
    if (cached) {
      text.value = cached
      return
    }

    try {
      const url =
        'https://api.weatherapi.com/v1/current.json' +
        `?key=${encodeURIComponent(token)}&q=auto:ip&lang=zh&aqi=no`
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const current = data.current
      if (!current || current.temp_c == null) throw new Error('天气数据缺失')

      const city = data.location?.name || ''
      const condition = current.condition?.text || ''
      const value = [city, condition, `${Math.round(current.temp_c)}°C`]
        .filter(Boolean)
        .join(' ')
      text.value = value
      writeCache(token, value)
    } catch {
      // Key 无效、额度用尽或网络不可达：不显示天气，不影响页面
      text.value = ''
    }
  }

  watch(
    () => (apiKey && 'value' in apiKey ? apiKey.value : apiKey),
    (key) => load(key),
    { immediate: true },
  )

  return { text }
}
