<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { SKIN_LIST } from '@/skins/manifests'
import { useGitHubAPI } from '@/apis/useGitHubAPI'
import { moveToBottom, moveToTop } from '@/utils/list.js'
import { readAsDataUrl } from '@/utils/file.js'

/** 允许上传的图片扩展名（用于给新文件命名） */
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'svg']

const {
  loadCategoriesFromGitHub,
  saveCategoriesToGitHub,
  uploadBinaryFile,
  getFileContent,
  updateFileContent,
} = useGitHubAPI()

const TABS = [
  { id: 'categories', name: '分类管理' },
  { id: 'links', name: '链接管理' },
  { id: 'engines', name: '引擎管理' },
  { id: 'menu', name: '菜单管理' },
  { id: 'settings', name: '系统设置' },
]

const data = ref(null)
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const toast = ref('')
const tab = ref('categories')
const activeCatId = ref('')

const dialog = ref(null)
const form = ref({})
const pendingIcon = ref(null)
const metaLoading = ref(false)
const iconBroken = ref(false)
const logoPreview = ref('') // { path, buffer, preview }

const tint = (hex) => (hex ? { color: hex } : {})

const isAsset = (v) => /^(https?:\/\/|sitelogo\/|\/)/i.test(String(v || '').trim())

const faviconFor = (url) => {
  try {
    const host = new URL(url).hostname
    return host ? `https://favicon.im/${host}?larger=true` : ''
  } catch {
    return ''
  }
}

const iconPreviewSrc = computed(() => {
  if (dialog.value?.type === 'category' && String(form.value.emoji || '').trim()) return ''
  if (iconBroken.value) return ''
  const v = String(form.value.icon || '').trim()
  if (pendingIcon.value?.path === v) return pendingIcon.value.preview
  if (isAsset(v)) return v
  // 图标为空时不再用 favicon 兜底图做预览：避免误以为已经获取了图标
  return ''
})

const fallbackIconUrl = computed(() => {
  if (dialog.value?.type !== 'link') return ''
  if (String(form.value.icon || '').trim()) return ''
  return faviconFor(form.value.url)
})

const iconPreviewText = computed(() => {
  if (dialog.value?.type === 'category' && String(form.value.emoji || '').trim()) {
    return String(form.value.emoji).trim()
  }
  if (iconBroken.value) return '🔗'
  const v = String(form.value.icon || '').trim()
  if (iconPreviewSrc.value) return ''
  if (!v) return dialog.value?.type === 'category' ? '📁' : '🔗'
  return !isAsset(v) ? v.slice(0, 2) : '🔗'
})

function onIconPreviewError() {
  iconBroken.value = true
}

const categories = computed(() => data.value?.categories || [])
const currentCategory = computed(() => categories.value.find((c) => c.id === activeCatId.value) || categories.value[0])
const links = computed(() => currentCategory.value?.sites || [])
const engines = computed(() => data.value?.engines || [])
const menuItems = computed(() => data.value?.menu || [])

const engineOptions = computed(() => engines.value.map((e) => ({ value: e.id, label: e.name })))

const currentSkinMeta = computed(
  () => SKIN_LIST.find((s) => s.id === data.value?.theme?.skin) || SKIN_LIST[0] || {},
)
const skinPalettes = computed(() => currentSkinMeta.value.palettes || [])
const skinSupportsMode = computed(() => currentSkinMeta.value.supportsMode !== false)
const skinBackgrounds = computed(() => currentSkinMeta.value.backgrounds || [])

watch(
  () => data.value?.theme?.skin,
  () => {
    const meta = currentSkinMeta.value
    const list = meta.palettes || []
    if (!list.some((p) => p.id === data.value.theme.palette)) {
      data.value.theme.palette = meta.defaultPalette || list[0]?.id || ''
    }
  },
)

function flash(text) {
  toast.value = text
  setTimeout(() => (toast.value = ''), 2600)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const d = await loadCategoriesFromGitHub()
    if (!d) throw new Error('仓库里没有 data/nav.json')
    data.value = {
      ...d,
      engines: d.engines || [],
      menu: d.menu || [],
      theme: d.theme || { skin: 'flat', mode: 'auto', background: 'bing' },
    }
    data.value.categories = d.categories || []

    if (!activeCatId.value && data.value.categories.length) activeCatId.value = data.value.categories[0].id
  } catch (e) {
    error.value = e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    const files = data.value._pendingFiles || []
    for (const file of files) {
      await uploadBinaryFile(file.path, file.buffer, `chore: 上传图标 ${file.path.split('/').pop()}`)
    }
    if (files.length) data.value._pendingFiles = []

    await saveCategoriesToGitHub(data.value)

    flash('已提交到仓库，约 1 分钟后生效')
  } catch (e) {
    error.value = e.message || '保存失败'
  } finally {
    saving.value = false
  }
}

/* ───────── 排序 ───────── */
function move(list, index, dir) {
  const target = index + dir
  if (target < 0 || target >= list.length) return
  const [item] = list.splice(index, 1)
  list.splice(target, 0, item)
  list.forEach((it, i) => (it.order = i))
}

/* ───────── 启用开关 ───────── */
function moveEdge(list, index, position) {
  // 工具函数返回新数组，这里原地替换以保持与现有响应式数据一致
  const next = position === 'top' ? moveToTop(list, index) : moveToBottom(list, index)
  list.splice(0, list.length, ...next)
  list.forEach((it, i) => (it.order = i))
}

function toggle(item) {
  item.enabled = item.enabled === false
}

/* ───────── 编辑弹窗 ───────── */
const EMOJIS = ['🔥','⭐','💼','📚','🎨','🎮','🛠️','💻','📝','🗂️','📦','☁️','🔒','🎵','🎬','📷','🧠','🌐','🏠','✈️','💰','🛒','🤖','🔬','📊','🧰','🗄️','📱','🎓','🧭','🍀','❤️']

const TEMPLATES = {
  category: () => ({ id: `cat-${Date.now()}`, name: '', emoji: '', icon: '', color: '', enabled: true, sites: [] }),
  link: () => ({ id: `site-${Date.now()}`, name: '', url: '', icon: '', color: '', description: '', enabled: true }),
  engine: () => ({ id: `engine-${Date.now()}`, name: '', url: 'https://www.bing.com/search?q=%s', icon: '', color: '', enabled: true }),
  menu: () => ({ name: '', url: '', icon: '', color: '', enabled: true }),
}

function openNew(type) {
  dialog.value = { type, mode: 'new', target: null }
  form.value = TEMPLATES[type]()
  iconBroken.value = false
}

function openEdit(type, item) {
  dialog.value = { type, mode: 'edit', target: item }
  form.value = { ...item }
  iconBroken.value = false
}

function closeDialog() {
  dialog.value = null
  form.value = {}
  pendingIcon.value = null
}

function submitDialog() {
  const { type, mode, target } = dialog.value
  const f = form.value
  const needUrl = dialog.value.type !== 'category'
  if (!f.name?.trim() || (needUrl && !f.url?.trim())) {
    flash(needUrl ? '名称和链接都不能为空' : '名称不能为空')
    return
  }
  if (type === 'engine' && !String(f.url).includes('%s')) {
    flash('搜索地址里需要用 %s 代表搜索词')
    return
  }
  if (pendingIcon.value && form.value.icon === pendingIcon.value.path.replace(/^public\//, '')) {
    data.value._pendingFiles = data.value._pendingFiles || []
    data.value._pendingFiles.push({ path: pendingIcon.value.path, buffer: pendingIcon.value.buffer })
    pendingIcon.value = null
  }
  if (type === 'engine' && !String(f.icon || '').trim()) {
    flash('搜索引擎的图标必填：可点「获取」或手动填地址/上传')
    return
  }
  if (mode === 'edit' && target) {
    Object.assign(target, f)
  } else if (type === 'category') {
    data.value.categories.push(f)
  } else if (type === 'link') {
    if (!currentCategory.value) return
    currentCategory.value.sites = currentCategory.value.sites || []
    currentCategory.value.sites.push(f)
  } else if (type === 'engine') {
    data.value.engines.push(f)
  } else if (type === 'menu') {
    data.value.menu.push(f)
  }
  closeDialog()
  flash(mode === 'edit' ? '已修改（记得点保存）' : '已新增（记得点保存）')
}

function removeItem(list, index) {
  if (!confirm('确定删除这一项吗？保存后生效')) return
  list.splice(index, 1)
  flash('已删除（记得点保存）')
}

/** 从文件名取安全的图片扩展名，未知类型回退 png */
function safeImageExt(file) {
  const ext = (file.name.split('.').pop() || 'png').toLowerCase()
  return IMAGE_EXTS.includes(ext) ? ext : 'png'
}

async function onLogoFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const safeExt = safeImageExt(file)
  const path = `public/logo.${safeExt}`
  const [buffer, preview] = await Promise.all([file.arrayBuffer(), readAsDataUrl(file)])
  logoPreview.value = preview
  data.value._pendingFiles = data.value._pendingFiles || []
  data.value._pendingFiles.push({ path, buffer })
  data.value.logo = `logo.${safeExt}`
  flash('已选择 logo，保存时才会上传')
}

async function onIconFile(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  const safeExt = safeImageExt(file)
  const path = `public/sitelogo/${Date.now()}.${safeExt}`
  const [buffer, preview] = await Promise.all([file.arrayBuffer(), readAsDataUrl(file)])
  pendingIcon.value = { path, buffer, preview }
  form.value.icon = path.replace(/^public\//, '')
  flash('已选择图标，保存时才会上传')
}

async function fetchMeta() {
  const url = String(form.value.url || '').trim()
  if (!url) {
    flash('先填写链接')
    return
  }
  metaLoading.value = true
  try {
    const res = await fetch(`/api/meta?url=${encodeURIComponent(url)}`)
    const result = await res.json()
    if (!result.success) throw new Error(result.error || '抓取失败')
    const { title, icon } = result.data
    if (title && !String(form.value.name || '').trim()) form.value.name = title
    if (icon) {
      form.value.icon = icon
      iconBroken.value = false
    }
    flash(title || icon ? '已抓取，可自行修改' : '没抓到内容，可手填')
  } catch (e) {
    flash(`抓取失败：${e.message}`)
  } finally {
    metaLoading.value = false
  }
}

function addCategory() {
  openNew('category')
}

onMounted(load)
</script>

<template>
  <div class="console">
    <div v-if="loading" class="state">加载数据中…</div>
    <div v-else-if="error && !data" class="state error">
      <p>{{ error }}</p>
      <p class="hint">请确认已登录、仓库里存在 data/nav.json，且服务端配置了 GITHUB_TOKEN。</p>
      <button class="btn" @click="load">重试</button>
    </div>

    <template v-else-if="data">
      <div class="toolbar">
        <div class="tabs">
          <button
            v-for="t in TABS"
            :key="t.id"
            class="tab"
            :class="{ active: tab === t.id }"
            @click="tab = t.id"
          >
            {{ t.name }}
          </button>
        </div>
        <div class="actions">
          <span v-if="toast" class="toast">{{ toast }}</span>
          <span v-if="error" class="err">{{ error }}</span>
          <button class="btn primary" :disabled="saving" @click="save">
            {{ saving ? '保存中…' : '保存到仓库' }}
          </button>
        </div>
      </div>

      <!-- 分类管理 -->
      <section v-if="tab === 'categories'">
        <div class="head">
          <span>共 {{ categories.length }} 个分类</span>
          <button class="btn primary" @click="addCategory">新建分类</button>
        </div>
        <table class="table">
          <thead>
            <tr><th>排序</th><th>名称</th><th>链接数</th><th>启用</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="(cat, i) in categories" :key="cat.id">
              <td class="sort">
                <button title="置顶" :disabled="i === 0" @click="moveEdge(categories, i, 'top')">⇤</button>
                <button :disabled="i === 0" @click="move(categories, i, -1)">↑</button>
                <button :disabled="i === categories.length - 1" @click="move(categories, i, 1)">↓</button>
                <button title="置底" :disabled="i === categories.length - 1" @click="moveEdge(categories, i, 'bottom')">⇥</button>
              </td>
              <td>{{ cat.name }}</td>
              <td>{{ (cat.sites || []).length }}</td>
              <td>
                <button class="badge" :class="cat.enabled === false ? 'off' : 'on'" @click="toggle(cat)">
                  {{ cat.enabled === false ? '禁用' : '启用' }}
                </button>
              </td>
              <td>
                <button class="btn sm" @click="openEdit('category', cat)">编辑</button>
                <button class="btn sm danger" @click="removeItem(categories, i)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- 链接管理 -->
      <section v-else-if="tab === 'links'">
        <div class="chips">
          <button
            v-for="cat in categories"
            :key="cat.id"
            class="chip"
            :class="{ active: currentCategory && cat.id === currentCategory.id }"
            @click="activeCatId = cat.id"
          >
            {{ cat.name }}
          </button>
        </div>
        <div class="head">
          <span>
            当前分组：{{ currentCategory?.name || '—' }}（{{ links.length }} 条）
          </span>
          <button class="btn primary" :disabled="!currentCategory" @click="openNew('link')">新建链接</button>
        </div>
        <table class="table">
          <thead>
            <tr><th>排序</th><th>名称</th><th>链接</th><th>启用</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="(site, i) in links" :key="site.id">
              <td class="sort">
                <button title="置顶" :disabled="i === 0" @click="moveEdge(links, i, 'top')">⇤</button>
                <button :disabled="i === 0" @click="move(links, i, -1)">↑</button>
                <button :disabled="i === links.length - 1" @click="move(links, i, 1)">↓</button>
                <button title="置底" :disabled="i === links.length - 1" @click="moveEdge(links, i, 'bottom')">⇥</button>
              </td>
              <td>{{ site.name }}</td>
              <td class="url"><a :href="site.url" target="_blank" rel="noopener">{{ site.url }}</a></td>
              <td>
                <button class="badge" :class="site.enabled === false ? 'off' : 'on'" @click="toggle(site)">
                  {{ site.enabled === false ? '禁用' : '启用' }}
                </button>
              </td>
              <td>
                <button class="btn sm" @click="openEdit('link', site)">编辑</button>
                <button class="btn sm danger" @click="removeItem(links, i)">删除</button>
              </td>
            </tr>
            <tr v-if="!links.length"><td colspan="6" class="empty">这个分组还没有链接</td></tr>
          </tbody>
        </table>
      </section>

      <!-- 引擎管理 -->
      <section v-else-if="tab === 'engines'">
        <div class="head">
          <span>共 {{ engines.length }} 个搜索引擎</span>
          <button class="btn primary" @click="openNew('engine')">新建引擎</button>
        </div>
        <table class="table">
          <thead>
            <tr><th>排序</th><th>名称</th><th>搜索地址</th><th>启用</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="(engine, i) in engines" :key="engine.id">
              <td class="sort">
                <button title="置顶" :disabled="i === 0" @click="moveEdge(engines, i, 'top')">⇤</button>
                <button :disabled="i === 0" @click="move(engines, i, -1)">↑</button>
                <button :disabled="i === engines.length - 1" @click="move(engines, i, 1)">↓</button>
                <button title="置底" :disabled="i === engines.length - 1" @click="moveEdge(engines, i, 'bottom')">⇥</button>
              </td>
              <td>{{ engine.name }}</td>
              <td class="url">{{ engine.url }}</td>
              <td>
                <button class="badge" :class="engine.enabled === false ? 'off' : 'on'" @click="toggle(engine)">
                  {{ engine.enabled === false ? '禁用' : '启用' }}
                </button>
              </td>
              <td>
                <button class="btn sm" @click="openEdit('engine', engine)">编辑</button>
                <button class="btn sm danger" @click="removeItem(engines, i)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- 菜单管理 -->
      <section v-else-if="tab === 'menu'">
        <div class="head">
          <span>共 {{ menuItems.length }} 个菜单按钮</span>
          <button class="btn primary" @click="openNew('menu')">新建菜单</button>
        </div>
        <table class="table">
          <thead>
            <tr><th>排序</th><th>名称</th><th>链接</th><th>启用</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="(item, i) in menuItems" :key="`${item.name}-${i}`">
              <td class="sort">
                <button title="置顶" :disabled="i === 0" @click="moveEdge(menuItems, i, 'top')">⇤</button>
                <button :disabled="i === 0" @click="move(menuItems, i, -1)">↑</button>
                <button :disabled="i === menuItems.length - 1" @click="move(menuItems, i, 1)">↓</button>
                <button title="置底" :disabled="i === menuItems.length - 1" @click="moveEdge(menuItems, i, 'bottom')">⇥</button>
              </td>
              <td>{{ item.name }}</td>
              <td class="url">{{ item.url }}</td>
              <td>
                <button class="badge" :class="item.enabled === false ? 'off' : 'on'" @click="toggle(item)">
                  {{ item.enabled === false ? '禁用' : '启用' }}
                </button>
              </td>
              <td>
                <button class="btn sm" @click="openEdit('menu', item)">编辑</button>
                <button class="btn sm danger" @click="removeItem(menuItems, i)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- 系统设置 -->
      <section v-else class="settings">
        <div class="group">
          <h3>站点设置</h3>
          <div class="grid">
            <label>默认搜索引擎
              <select v-model="data.search">
                <option value="">（默认）</option>
                <option v-for="e in engineOptions" :key="e.value" :value="e.value">{{ e.label }}</option>
              </select>
            </label>
            <label>链接跳转方式
              <select v-model="data.target">
                <option value="_self">本页跳转（默认）</option>
                <option value="_blank">新窗口打开</option>
              </select>
            </label>
            <label>背景
              <select v-model="data.theme.background">
                <option value="bing">Bing 每日</option>
                <option value="none">纯色</option>
                <option v-for="bg in skinBackgrounds" :key="bg.id" :value="bg.id">{{ bg.name }}</option>
              </select>
            </label>
            <label class="switch-row">
              <span>
                显示随机一言
                <small class="hint">副标题取自 public/quotes.txt</small>
              </span>
              <input
                type="checkbox"
                :checked="data.hitokoto !== false"
                @change="data.hitokoto = $event.target.checked"
              />
            </label>
            <label class="switch-row">
              <span>
                搜索联想
                <small class="hint">输入时显示联想词，默认关闭</small>
              </span>
              <input
                type="checkbox"
                :checked="data.suggest === true"
                @change="data.suggest = $event.target.checked"
              />
            </label>
          </div>

          <p class="hint">天气：要开启天气功能，请在部署平台环境变量中填写 <code>WEATHER_API_KEY</code>（<a href="https://www.weatherapi.com/" target="_blank" rel="noopener">申请 Key</a>）。</p>
        </div>

        <div class="group">
          <h3>外观</h3>
          <div class="grid">
            <label>皮肤（src/skins 下的文件夹）
              <select v-model="data.theme.skin">
                <option v-for="s in SKIN_LIST" :key="s.id" :value="s.id">{{ s.name }}</option>
              </select>
            </label>
            <label>
              配色{{ skinPalettes.length > 1 ? '' : '（该皮肤仅一种）' }}
              <select v-model="data.theme.palette" :disabled="skinPalettes.length <= 1">
                <option v-for="p in skinPalettes" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </label>
            <label>
              明暗{{ skinSupportsMode ? '' : '（该皮肤不支持）' }}
              <select v-model="data.theme.mode" :disabled="!skinSupportsMode">
                <option value="auto">跟随系统</option>
                <option value="light">浅色</option>
                <option value="dark">深色</option>
              </select>
            </label>
          </div>
        </div>

        <div class="group">
          <h3>内容</h3>

          <div class="subgroup first">
            <label>
              站点 logo（浏览器标签页图标）
              <span class="icon-row">
                <span class="icon-preview">
                  <img :src="logoPreview || data.logo || '/logo.png'" alt="" referrerpolicy="no-referrer" />
                </span>
                <input v-model="data.logo" placeholder="logo.png 或 https://..." />
                <label class="upload-btn">
                  选择文件
                  <input type="file" accept="image/*" @change="onLogoFile" />
                </label>
              </span>
            </label>

            <div class="grid two">
              <label>网站标题<input v-model="data.title" /></label>
              <label>备案号<input v-model="data.beian" placeholder="例如 京ICP备00000000号" /></label>
            </div>

            <label>版权信息<input v-model="data.icp" placeholder="页脚文字，支持 HTML：br 换行、a 链接" /></label>
          </div>

          <div class="subgroup">
            <label class="textarea">
              站点描述（SEO）
              <textarea v-model="data.seoDescription" rows="3" placeholder="给搜索引擎看的站点简介，建议 80–120 字" />
            </label>

            <label class="textarea">
              站点关键词（SEO）
              <textarea v-model="data.seoKeywords" rows="2" placeholder="用英文逗号分隔，例如：导航,网址,收藏" />
            </label>
          </div>

          <div class="subgroup">
            <label class="textarea">
              关于页内容（纯文本，一行一段）
              <textarea v-model="data.about" rows="8" placeholder="写一段关于本站的介绍，会显示在 /about 页面" />
            </label>
          </div>
        </div>
      </section>
    </template>

    <!-- 编辑弹窗 -->
    <div v-if="dialog" class="overlay" @click.self="closeDialog">
      <div class="modal">
        <h3>
          {{ dialog.mode === 'edit' ? '编辑' : '新建' }}{{ { category: '分类', link: '链接', engine: '引擎', menu: '菜单' }[dialog.type] }}
        </h3>

        <label>名称 *<input v-model="form.name" /></label>
        <label v-if="dialog.type !== 'category'">
          {{ dialog.type === 'engine' ? '搜索地址 *（用 %s 代表搜索词）' : '链接 *' }}
          <span class="inline-row">
            <input v-model="form.url" />
            <button
              v-if="dialog.type === 'link'"
              type="button"
              class="btn sm"
              :disabled="metaLoading"
              @click="fetchMeta"
            >
              {{ metaLoading ? '抓取中' : '获取标题和图标' }}
            </button>
          </span>
        </label>
        <label>
          名称颜色
          <span class="color-row">
            <label class="picker-btn" :style="{ background: form.color || '#e5e7eb' }">
              <input
                type="color"
                :value="form.color || '#333333'"
                @input="form.color = $event.target.value"
              />
            </label>
            <input v-model="form.color" class="hex" placeholder="#333333，留空用默认" />
            <button v-if="form.color" class="btn sm" @click="form.color = ''">清除</button>
          </span>
        </label>

        <label v-if="dialog.type === 'category'">
          emoji（可选，显示在分类标题前）
          <input v-model="form.emoji" maxlength="4" placeholder="例如 🔥，留空则用图片图标" />
          <span class="emoji-list">
            <button
              v-for="emoji in EMOJIS"
              :key="emoji"
              type="button"
              class="emoji-btn"
              @click="form.emoji = emoji"
            >
              {{ emoji }}
            </button>
          </span>
        </label>

        <label>
          {{ dialog.type === 'category' ? '图标图片（可选，填地址或上传）' : '图标' }}
          <span class="icon-row">
            <span class="icon-preview">
              <img v-if="iconPreviewSrc" :src="iconPreviewSrc" alt="" referrerpolicy="no-referrer" @error="onIconPreviewError" />
              <i v-else>{{ iconPreviewText }}</i>
            </span>
            <input v-model="form.icon" placeholder="https://... 或 sitelogo/xxx.png，留空用 favicon" />
            <label class="upload-btn">
              选择图片
              <input type="file" accept="image/*" @change="onIconFile" />
            </label>
          </span>
          <span v-if="fallbackIconUrl" class="icon-hint">
            未设置图标，前台显示默认图标 🔗，可点「获取」自动填写。
          </span>
        </label>

        <div class="modal-actions">
          <button class="btn" @click="closeDialog">取消</button>
          <button class="btn primary" @click="submitDialog">确定</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.console {
  color-scheme: light;
  width: min(1240px, 96vw);
  margin: 0 auto;
  padding: 18px 0 48px;
  color: #1f2937;
  font-size: 14px;
}
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.tab {
  color: #1f2937;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid #e5e7eb;
  background: #fff;
  cursor: pointer;
  font-size: 13px;
}
.tab.active {
  background: #2563eb;
  border-color: #2563eb;
  color: #fff;
}
.actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.toast {
  font-size: 12px;
  color: #059669;
}
.err {
  font-size: 12px;
  color: #dc2626;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 8px 0 10px;
  color: #4b5563;
  font-size: 13px;
}
.table {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  overflow: hidden;
}
.table th,
.table td {
  padding: 10px 12px;
  text-align: left;
  border-bottom: 1px solid #f1f5f9;
  font-size: 13px;
}
.table th {
  background: #f8fafc;
  color: #64748b;
  font-weight: 600;
}
.table tr:last-child td {
  border-bottom: none;
}
.url {
  max-width: 420px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.url a {
  color: #2563eb;
}
.sort button {
  width: 24px;
  height: 24px;
  border: 1px solid #e5e7eb;
  background: #fff;
  border-radius: 5px;
  cursor: pointer;
  margin-right: 4px;
}
.sort button:disabled {
  opacity: 0.35;
  cursor: default;
}
.badge {
  border: 0;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  cursor: pointer;
}
.badge.on {
  background: #dcfce7;
  color: #15803d;
}
.badge.off {
  background: #fee2e2;
  color: #b91c1c;
}
.btn {
  border: 1px solid #d1d5db;
  background: #fff;
  border-radius: 8px;
  padding: 7px 12px;
  cursor: pointer;
  font-size: 13px;
}
.btn.primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #fff;
}
.btn.sm {
  padding: 4px 9px;
  font-size: 12px;
  margin-right: 6px;
}
.btn.danger {
  border-color: #fecaca;
  color: #b91c1c;
}
.chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.chip {
  border: 1px solid #e5e7eb;
  background: #fff;
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 12px;
  cursor: pointer;
}
.chip.active {
  background: #2563eb;
  border-color: #2563eb;
  color: #fff;
}
.dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid #d1d5db;
  margin-right: 6px;
  vertical-align: middle;
}
.empty {
  color: #94a3b8;
  text-align: center;
}
.settings {
  background: transparent;
  border: 0;
  padding: 0;
}
.settings .group {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 16px 18px 6px;
  margin-bottom: 14px;
}
.settings .group h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 14px;
  padding-bottom: 10px;
  border-bottom: 1px solid #f1f5f9;
  font-size: 14px;
  font-weight: 600;
  color: #111827;
}
.settings .group h3::before {
  content: '';
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: #2563eb;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
}
.settings .grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}
.settings .grid.two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
@media (max-width: 900px) {
  .settings .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 620px) {
  .settings .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: #4b5563;
  margin-bottom: 12px;
}
input,
select,
textarea {
  border: 1px solid #d1d5db;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 13px;
  font-family: inherit;
  color: #111827;
  background: #fff;
  resize: vertical;
  max-width: 100%;
}
textarea {
  min-height: 60px;
}
.textarea {
  margin-top: 6px;
}
.inline-row,
.color-row,
.icon-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.inline-row input,
.color-row input,
.icon-row input {
  flex: 1;
  min-width: 0;
  height: 36px;
  box-sizing: border-box;
  padding: 0 10px;
  font-size: 13px;
}
.inline-row .btn,
.color-row .picker-btn,
.icon-row .icon-preview,
.icon-row .upload-btn {
  height: 36px;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
}
.emoji-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 6px;
}
.emoji-btn {
  width: 30px;
  height: 30px;
  border: 1px solid #e5e7eb;
  border-radius: 7px;
  background: #fff;
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
}
.color-row .picker-btn {
  position: relative;
  overflow: hidden;
  width: 36px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  cursor: pointer;
}
.color-row .picker-btn input[type='color'] {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.color-row .hex {
  flex: 1;
}
.icon-row .icon-preview {
  width: 36px;
  border-radius: 9px;
  border: 1px solid #d1d5db;
  background: #fff;
  overflow: hidden;
}
.icon-row .icon-preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.icon-row .icon-preview i {
  font-style: normal;
  font-size: 18px;
  line-height: 1;
}
.icon-hint {
  margin-top: 4px;
  font-size: 12px;
  color: #94a3b8;
  word-break: break-all;
}
.upload-btn {
  height: 36px;
  box-sizing: border-box;
}
.color-row .swatch {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid #d1d5db;
  background-image: linear-gradient(45deg, #f3f4f6 25%, transparent 25%),
    linear-gradient(-45deg, #f3f4f6 25%, transparent 25%);
  flex: 0 0 auto;
}
.color-row .picker-btn {
  position: relative;
  overflow: hidden;
  width: 36px;
  height: 36px;
  margin: 0;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  cursor: pointer;
  flex: 0 0 auto;
}
.color-row .picker-btn input[type='color'] {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.color-row .hex {
  flex: 1;
}
.icon-row .icon-preview {
  width: 36px;
  height: 36px;
  margin: 0;
  border-radius: 9px;
  border: 1px solid #d1d5db;
  background: #fff;
  display: grid;
  place-items: center;
  overflow: hidden;
  flex: 0 0 auto;
}
.icon-row .icon-preview img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.icon-row .icon-preview i {
  font-style: normal;
  font-size: 18px;
  line-height: 1;
}
.icon-row input {
  flex: 1;
}
.upload-btn {
  position: relative;
  overflow: hidden;
  margin: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  padding: 0 12px;
  border: 1px solid #d1d5db;
  border-radius: 8px;
  background: #fff;
  font-size: 12px;
  color: #4b5563;
  cursor: pointer;
  flex: 0 0 auto;
}
.upload-btn input[type='file'] {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}
.upload-btn.disabled {
  opacity: 0.6;
  pointer-events: none;
}
.switch,
.switch-row {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.switch-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-height: 38px;
  margin-bottom: 12px;
}
.switch-row .hint {
  display: block;
  font-size: 11px;
  color: #94a3b8;
  margin-top: 2px;
}
.switch-row input[type='checkbox'] {
  width: 16px;
  height: 16px;
  cursor: pointer;
}
.subgroup {
  padding-top: 14px;
  margin-top: 14px;
  border-top: 1px dashed #e5e7eb;
}
.subgroup.first {
  padding-top: 0;
  margin-top: 0;
  border-top: 0;
}
.state {
  padding: 60px 0;
  text-align: center;
  color: #64748b;
}
.state.error {
  color: #b91c1c;
}
.hint {
  color: #94a3b8;
  font-size: 12px;
}
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: grid;
  place-items: center;
  z-index: 50;
  padding: 20px;
}
.modal {
  width: min(520px, 94vw);
  background: #fff;
  border-radius: 14px;
  padding: 20px;
  box-shadow: 0 20px 60px rgba(15, 23, 42, 0.3);
  max-height: 90vh;
  overflow: auto;
}
.modal h3 {
  margin: 0 0 14px;
  font-size: 16px;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 8px;
}
</style>
