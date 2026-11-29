import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { mockData } from '@/mock/navigation_data'

import { SKIN_LIST, DEFAULT_SKIN } from '@/skins/manifests'

const MODES = [
  { id: 'auto', name: '跟随系统' },
  { id: 'light', name: '浅色' },
  { id: 'dark', name: '深色' },
]

const K = { skin: 'tnav.skin', palette: 'tnav.palette', mode: 'tnav.mode', bg: 'tnav.bg' }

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
const skinIds = SKIN_LIST.map((s) => s.id)
const metaOf = (id) => SKIN_LIST.find((s) => s.id === id) || DEFAULT_SKIN

// 兼容旧数据：以前 theme.skin 存的是配色名（flat/glass/ink/paper）
const legacyPalette = ['flat', 'glass', 'ink', 'paper'].includes(defaults.skin) ? defaults.skin : ''
const defaultLayout = skinIds.includes(defaults.skin) ? defaults.skin : DEFAULT_SKIN?.id || 'default'

const storedSkin = read(K.skin, '')
const initialSkin = skinIds.includes(storedSkin) ? storedSkin : defaultLayout
const initialMeta = metaOf(initialSkin)

const validPalette = (meta, value) => (meta.palettes || []).some((p) => p.id === value)
const fallbackPalette = (meta) => meta.defaultPalette || meta.palettes?.[0]?.id || ''

const storedPalette = read(K.palette, '')
const initialPalette = validPalette(initialMeta, storedPalette)
  ? storedPalette
  : validPalette(initialMeta, storedSkin)
    ? storedSkin
    : validPalette(initialMeta, defaults.palette)
      ? defaults.palette
      : validPalette(initialMeta, legacyPalette)
        ? legacyPalette
        : fallbackPalette(initialMeta)

export const skin = ref(initialSkin)
export const palette = ref(initialPalette)
export const mode = ref(read(K.mode, defaults.mode || 'auto'))
export const background = ref(read(K.bg, defaults.background || 'bing'))

const systemDark = ref(false)
let mql = null

const skinMeta = computed(() => metaOf(skin.value))
const palettes = computed(() => skinMeta.value?.palettes || [])
const supportsMode = computed(() => skinMeta.value?.supportsMode !== false)
const effectiveMode = computed(() => (supportsMode.value ? mode.value : 'light'))
const isDark = computed(() =>
  effectiveMode.value === 'auto' ? systemDark.value : effectiveMode.value === 'dark',
)

function apply() {
  const root = document.documentElement
  root.dataset.skin = skin.value
  root.dataset.palette = palette.value
  root.dataset.mode = isDark.value ? 'dark' : 'light'
  root.style.colorScheme = isDark.value ? 'dark' : 'light'
}

// 换皮肤时校正配色：新皮肤没有当前配色就回落到它的默认配色
watch(skin, () => {
  const meta = metaOf(skin.value)
  if (!validPalette(meta, palette.value)) palette.value = fallbackPalette(meta)
  apply()
})

watch([palette, mode], () => {
  write(K.skin, skin.value)
  write(K.palette, palette.value)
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
    if (!supportsMode.value) return
    mode.value = isDark.value ? 'light' : 'dark'
  }

  return {
    skin,
    palette,
    mode,
    background,
    isDark,
    skins: SKIN_LIST,
    skinMeta,
    palettes,
    supportsMode,
    modes: MODES,
    toggleMode,
    apply,
  }
}
