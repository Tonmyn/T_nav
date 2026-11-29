// 皮肤注册表：每款皮肤一个目录（base.css 提供默认令牌）
import './base.css'
import './glass/skin.css'
import './flat/skin.css'
import './ink/skin.css'
import './paper/skin.css'

export const SKINS = [
  { id: 'glass', name: '玻璃', desc: '半透明卡片 + 背景毛玻璃' },
  { id: 'flat', name: '极简', desc: '纯白卡片、细边框、无阴影' },
  { id: 'ink', name: '暗夜', desc: '深色底，夜里看不刺眼' },
  { id: 'paper', name: '纸墨', desc: '米色底、低饱和、护眼' },
]
