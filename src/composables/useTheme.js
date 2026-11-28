import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { mockData } from '@/mock/navigation_data'

const SKINS = [
  { id: 'glass', name: '玻璃', desc: '半透明卡片 + 背景毛玻璃' },
  { id: 'flat', name: '极简', desc: '纯白卡片、细边框、无阴影' },
  { id: 'ink', name: '暗夜', desc: '深色底，夜里看不刺眼' },
  { id: 'paper', name: '纸墨', desc: '米色底、低饱和、护眼' },
]

const MODES = [
  { id: 'auto', name: '跟随系统' },
  { id: 'light', name: '浅色' },
  { id: 'dark', name: '深色' },
]

const K = { skin: 'tnav.skin', mode: 'tnav.mode', bg: 'tnav.bg' }

function read(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* 隐私模式下写不进去，忽略 */
  }
}

const defaults = mockData.theme || {}

export const skin = ref(read(K.skin, defaults.skin || 'glass'))
export const mode = ref(read(K.mode, defaults.mode || 'auto'))
export const background = ref(read(K.bg, defaults.background || 'bing'))

const systemDark = ref(false)
let mql = null

const isDark = computed(() => (mode.value === 'auto' ? systemDark.value : mode.value === 'dark'))

function apply() {
  const root = document.documentElement
  root.dataset.skin = skin.value
  root.dataset.mode = isDark.value ? 'dark' : 'light'
  root.style.colorScheme = isDark.value ? 'dark' : 'light'
}

watch([skin, mode], () => {
  write(K.skin, skin.value)
  write(K.mode, mode.value)
  apply()
})

watch(background, (v) => write(K.bg, v))

export function useTheme() {
  onMounted(() => {
    mql = window.matchMedia('(prefers-color-scheme: dark)')
    systemDark.value = mql.matches
    const onChange = (e) => {
      systemDark.value = e.matches
      apply()
    }
    mql.addEventListener?.('change', onChange)
    onBeforeUnmount(() => mql?.removeEventListener?.('change', onChange))
    apply()
  })

  const toggleMode = () => {
    mode.value = isDark.value ? 'light' : 'dark'
  }

  return {
    skin,
    mode,
    background,
    isDark,
    skins: SKINS,
    modes: MODES,
    toggleMode,
    apply,
  }
}
