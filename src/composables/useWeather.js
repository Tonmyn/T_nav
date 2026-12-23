/**
 * 右上角天气：由边缘函数 /api/weather 代取，Key 只存在于环境变量。
 *
 * 体验目标：像日期一样“打开就有”。
 * - 上次成功的结果写入 localStorage（跨标签页共享），启动时同步读取并立即显示；
 * - 缓存 1 小时内直接使用，不重复请求；
 * - 超过 1 小时：先显示旧值，再后台刷新；
 * - 首次访问或接口失败：隐藏，不影响页面。
 */
import { ref } from 'vue'

const CACHE_KEY = 'tnav:weather:v4'
const CACHE_TTL = 60 * 60 * 1000

/** 同步读取缓存，启动阶段即可拿到 */
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data || !data.text) return null
    return data
  } catch {
    return null
  }
}

function writeCache(payload) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...payload, time: Date.now() }))
  } catch {
    /* 隐私模式下可能不可写，忽略 */
  }
}

export function useWeather() {
  const text = ref('')
  const icon = ref('')

  /** 把缓存值应用到界面 */
  function apply(data) {
    text.value = data.text || ''
    icon.value = data.icon || ''
  }

  async function refresh() {
    try {
      const response = await fetch('/api/weather', { cache: 'no-store' })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const result = await response.json()
      if (!result.success || !result.data) throw new Error(result.error || '天气不可用')

      const { city, condition, temp, icon: iconUrl } = result.data
      const value = [city, condition, temp != null ? `${temp}°C` : ''].filter(Boolean).join(' ')
      if (!value) throw new Error('天气数据为空')

      const payload = { text: value, icon: iconUrl || '' }
      apply(payload)
      // 中文城市名缺失时不写缓存，下次访问重试（不展示英文地名）
      if (city && /[\u4e00-\u9fa5]/.test(city)) writeCache(payload)
    } catch {
      // 已有缓存时保留旧值；没有则保持隐藏
    }
  }

  // 启动：先同步显示缓存（如果是新鲜缓存就不再请求）
  const cached = readCache()
  if (cached) {
    apply(cached)
    if (Date.now() - (cached.time || 0) > CACHE_TTL) refresh()
  } else {
    refresh()
  }

  return { text, icon }
}
