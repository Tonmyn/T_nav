/**
 * 皮肤注册表：读取 src/skins/<id>/skin.json 与 Layout.vue，
 * 组合成可渲染的组件并导出默认皮肤。
 */
// 皮肤注册表：src/skins/<皮肤>/{skin.json, Layout.vue, palettes/*.css}
import './base.css'

// 每套皮肤的配色样式随皮肤一起打包（eager，避免首屏样式闪动）
import.meta.glob('./*/palettes/*.css', { eager: true })

import { SKIN_LIST, PALETTE_LIST } from './manifests'

const layouts = import.meta.glob('./*/Layout.vue', { eager: true })

export const SKINS = SKIN_LIST.map((meta) => {
  const layout = layouts[`./${meta.dir}/Layout.vue`]
  return layout ? { ...meta, component: layout.default } : null
}).filter(Boolean)

export const DEFAULT_SKIN = SKINS.find((s) => s.id === 'default') || SKINS[0]

export const PALETTES = PALETTE_LIST
