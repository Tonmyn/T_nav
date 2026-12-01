/**
 * 皮肤清单（仅 JSON）：供管理后台下拉框使用。
 * 单独抽出来是为了避免后台与皮肤组件之间形成循环依赖。
 */
// 皮肤清单（只读 skin.json，不引入 Layout 组件，供后台等轻量场景使用）
const manifests = import.meta.glob('./*/skin.json', { eager: true })

export const SKIN_LIST = Object.entries(manifests)
  .map(([path, mod]) => {
    const dir = path.split('/')[1]
    const meta = mod.default || {}
    return {
      dir,
      ...meta,
      palettes: Array.isArray(meta.palettes) && meta.palettes.length ? meta.palettes : [],
      supportsMode: meta.supportsMode !== false,
      backgrounds: Array.isArray(meta.backgrounds) ? meta.backgrounds : [],
    }
  })
  .sort((a, b) => (a.id === 'default' ? -1 : b.id === 'default' ? 1 : String(a.name).localeCompare(String(b.name))))

export const DEFAULT_SKIN = SKIN_LIST.find((s) => s.id === 'default') || SKIN_LIST[0]

// 兼容旧引用：所有皮肤的配色并集（后台已改用单皮肤列表）
export const PALETTE_LIST = SKIN_LIST.flatMap((s) => s.palettes)
