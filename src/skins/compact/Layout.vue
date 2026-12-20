<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useNavigation } from '@/apis/useNavigation'
import { mockData } from '@/mock/navigation_data'
import { useTheme } from '@/composables/useTheme'
import { loadBingBackground } from '@/composables/useBingBackground'
import SiteIcon from '@/components/SiteIcon.vue'
import { sanitizeHtml } from '@/utils/html.js'
import { useWeather } from '@/composables/useWeather.js'

const { categories, title, icpNumber, loading, fetchCategories } = useNavigation()

// 由 /api/weather 代取，未配置或失败时自动隐藏
const { text: weatherText, icon: weatherIcon } = useWeather()

/** 页脚支持少量 HTML（br、a 等），统一走白名单清洗 */
const footerHtml = computed(() => sanitizeHtml(icpNumber.value))

function setMeta(name, value) {
  if (!value) return
  let tag = document.querySelector(`meta[name="${name}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute('name', name)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', value)
}

function applyMeta() {
  if (mockData.title) document.title = mockData.title
  setMeta('description', mockData.seoDescription || mockData.description)
  setMeta('keywords', mockData.seoKeywords)
}
const { background, isDark } = useTheme()

/* ───────── 站内链接（可在 data/nav.json 的 menu 里改） ───────── */
const FALLBACK_MENU = [
  { name: '管理', url: '/admin' },
  { name: 'Github', url: 'https://github.com/Tonmyn/T_nav' },
  { name: '关于本站', url: '/about' },
]
const menu = computed(() => {
  const list = Array.isArray(mockData.menu) && mockData.menu.length ? mockData.menu : FALLBACK_MENU
  return list.filter((item) => item?.name && item?.url && item.enabled !== false)
})

/* 分类 / 链接：过滤禁用项，空分类不渲染 */
const visibleCategories = computed(() =>
  (categories.value || [])
    .filter((cat) => cat.enabled !== false)
    .map((cat) => ({ ...cat, sites: (cat.sites || []).filter((site) => site.enabled !== false) }))
    .filter((cat) => cat.sites.length > 0),
)


/* ───────── 搜索引擎 ───────── */
const FALLBACK_ENGINES = [
  { id: 'baidu', name: '百度一下', url: 'https://www.baidu.com/s?wd=%s' },
  { id: 'bing', name: 'Bing 必应', url: 'https://www.bing.com/search?q=%s' },
  { id: 'google', name: '谷歌搜索', url: 'https://www.google.com/search?q=%s' },
]

const engines = computed(() =>
  (mockData.engines?.length ? mockData.engines : FALLBACK_ENGINES)
    .filter((e) => e?.url && e.enabled !== false),
)

const engineKey = 'tnav.engine'
const activeEngineId = ref(
  (() => {
    try {
      return localStorage.getItem(engineKey) || mockData.search || engines[0]?.id
    } catch {
      return engines[0]?.id
    }
  })(),
)

const activeEngine = computed(
  () => engines.value.find((e) => e.id === activeEngineId.value) || engines.value[0] || FALLBACK_ENGINES[1],
)

watch(activeEngineId, (v) => {
  try {
    localStorage.setItem(engineKey, v)
  } catch {
    /* ignore */
  }
})

function hostOf(url) {
  try {
    return new URL(String(url).replace('%s', '')).hostname
  } catch {
    return ''
  }
}

function engineIcon(engine) {
  if (engine?.icon) return engine.icon
  const host = hostOf(engine?.url)
  return host ? `https://favicon.im/${host}?larger=true` : ''
}

/* ───────── 搜索 ───────── */
const query = ref('')
const hitokoto = ref('')

function submitSearch() {
  const q = query.value.trim()
  if (!q) return
  const template = activeEngine.value?.url || 'https://www.bing.com/search?q=%s'
  const url = template.includes('%s')
    ? template.replace('%s', encodeURIComponent(q))
    : `${template}${encodeURIComponent(q)}`
  window.open(url, '_blank', 'noopener')
}

/* ───────── 搜索联想 ───────── */
const suggestions = ref([])
const activeSuggestion = ref(-1)
const showSuggestions = ref(false)
let suggestTimer = null
let suggestSeq = 0

function clearSuggestions() {
  suggestions.value = []
  activeSuggestion.value = -1
  showSuggestions.value = false
}

/**
 * 百度联想用 JSONP 直接从访客浏览器拉取：
 * 百度建议接口对服务器出口 IP 做了拦截，浏览器侧更接近正常使用。
 */
function baiduSuggestClient(q) {
  return new Promise((resolve) => {
    const name = `__tnavSug_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
    const script = document.createElement('script')
    let settled = false

    const cleanup = () => {
      clearTimeout(timer)
      script.remove()
      try {
        delete window[name]
      } catch {
        window[name] = undefined
      }
    }
    const finish = (list) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(Array.isArray(list) ? list : [])
    }

    const timer = setTimeout(() => finish([]), 2500)
    window[name] = (data) => finish(data?.s || [])
    script.onerror = () => finish([])
    script.src = `https://suggestion.baidu.com/su?wd=${encodeURIComponent(q)}&cb=${name}&ie=utf-8&oe=utf-8`
    document.head.appendChild(script)
  })
}

async function fetchSuggestions(q) {
  const seq = ++suggestSeq
  try {
    const engine = activeEngineId.value
    let raw = []
    if (engine === 'baidu') {
      raw = await baiduSuggestClient(q)
    } else {
      const response = await fetch(`/api/suggest?q=${encodeURIComponent(q)}&engine=${encodeURIComponent(engine)}`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const result = await response.json()
      raw = Array.isArray(result.data) ? result.data : []
    }
    if (seq !== suggestSeq) return
    const list = [...new Set(raw.map((item) => String(item || '').trim()).filter(Boolean))].slice(0, 8)
    suggestions.value = list
    activeSuggestion.value = -1
    showSuggestions.value = list.length > 0
  } catch {
    if (seq === suggestSeq) clearSuggestions()
  }
}

watch(query, (value) => {
  clearTimeout(suggestTimer)
  if (!mockData.suggest) {
    clearSuggestions()
    return
  }
  const q = String(value || '').trim()
  if (!q) {
    suggestSeq += 1
    clearSuggestions()
    return
  }
  suggestTimer = setTimeout(() => fetchSuggestions(q), 200)
})

watch(activeEngineId, () => {
  const q = String(query.value || '').trim()
  if (mockData.suggest && q) fetchSuggestions(q)
})

function chooseSuggestion(text) {
  query.value = text
  clearSuggestions()
  submitSearch()
}

function onSearchKeydown(event) {
  if (!showSuggestions.value || !suggestions.value.length) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeSuggestion.value = (activeSuggestion.value + 1) % suggestions.value.length
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeSuggestion.value = (activeSuggestion.value - 1 + suggestions.value.length) % suggestions.value.length
  } else if (event.key === 'Enter') {
    if (activeSuggestion.value >= 0) {
      event.preventDefault()
      chooseSuggestion(suggestions.value[activeSuggestion.value])
    }
  } else if (event.key === 'Escape') {
    clearSuggestions()
  }
}

function hideSuggestionsSoon() {
  setTimeout(() => {
    showSuggestions.value = false
  }, 150)
}

/* ───────── 时间 ───────── */
const now = ref(new Date())
let timer = null
const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const dateText = computed(() => {
  const d = now.value
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${weekdays[d.getDay()]}`
})
const clockText = computed(() => {
  const d = now.value
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})

/* ───────── Bing 背景 ───────── */
const bgUrl = ref('')
const bgCredit = ref('')

async function refreshBackground() {
  if (background.value !== 'bing') {
    bgUrl.value = ''
    bgCredit.value = ''
    return
  }
  const data = await loadBingBackground()
  if (data?.url) {
    bgUrl.value = data.url
    bgCredit.value = data.copyright || ''
  }
}

watch(background, refreshBackground)

/* ───────── 全站访问锁（沿用 mao 的逻辑） ───────── */
const isLocked = ref(false)
const isUnlocked = ref(false)
const unlockPassword = ref('')
const unlocking = ref(false)
const unlockError = ref('')

function initLock() {
  const openLock = import.meta.env.VITE_OPEN_LOCK
  if (!openLock) return
  isLocked.value = true
  try {
    isUnlocked.value = localStorage.getItem('nav_unlocked') === 'true'
  } catch {
    isUnlocked.value = false
  }
}

async function handleUnlock() {
  unlocking.value = true
  unlockError.value = ''
  try {
    const res = await fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: unlockPassword.value }),
    })
    const result = await res.json()
    if (!result.success) throw new Error(result.error || '访问密钥错误')
    isUnlocked.value = true
    try {
      localStorage.setItem('nav_unlocked', 'true')
    } catch {
      /* ignore */
    }
    unlockPassword.value = ''
  } catch (err) {
    unlockError.value = err.message
  } finally {
    unlocking.value = false
  }
}

function applyFavicon() {
  const logo = String(mockData.logo || '').trim()
  if (!logo) return
  const href = /^https?:\/\//i.test(logo) || logo.startsWith('/') ? logo : `/${logo}`
  const icon = document.querySelector('link[rel="icon"]')
  if (icon) icon.setAttribute('href', href)
  const touch = document.querySelector('link[rel="apple-touch-icon"]')
  if (touch) touch.setAttribute('href', href)
}

async function loadHitokoto() {
  if (!mockData.hitokoto) return
  try {
    const res = await fetch(`/quotes.txt?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return
    const text = await res.text()
    const lines = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (lines.length) hitokoto.value = lines[Math.floor(Math.random() * lines.length)]
  } catch {
    /* 取不到就用默认副标题 */
  }
}

onMounted(() => {
  applyMeta()
  fetchCategories()
  loadHitokoto()
  applyFavicon()
  refreshBackground()
  initLock()
  timer = setInterval(() => (now.value = new Date()), 1000)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  if (suggestTimer) clearTimeout(suggestTimer)
})
</script>

<template>
  <!-- 全站锁 -->
  <div v-if="isLocked && !isUnlocked" class="lock-screen">
    <form class="lock-box" @submit.prevent="handleUnlock">
      <h2>访问受限</h2>
      <p>此导航站已启用访问保护</p>
      <label for="unlock-password">访问密钥</label>
      <input
        id="unlock-password"
        v-model="unlockPassword"
        type="password"
        autocomplete="current-password"
        placeholder="请输入访问密钥"
      />
      <p v-if="unlockError" class="lock-error">{{ unlockError }}</p>
      <button type="submit" :disabled="unlocking">{{ unlocking ? '校验中…' : '进入' }}</button>
    </form>
  </div>

  <div v-else class="page">
    <div class="bg" :class="{ empty: !bgUrl }" :style="bgUrl ? { backgroundImage: `url(${bgUrl})` } : {}" />
    <div class="bg-overlay" />

    <header class="topbar">
      <div class="brand">
        <nav class="menu">
          <a
            v-for="item in menu"
            :key="item.name"
            :href="item.url"
            :target="String(item.url).startsWith('http') ? '_blank' : '_self'"
            rel="noopener"
          >
            {{ item.name }}
          </a>
        </nav>
      </div>
      <div class="top-right">
        <div class="clock">
          <span class="clock-meta">
            <span v-if="weatherText" class="weather"><img v-if="weatherIcon" :src="weatherIcon" alt="" class="weather-icon" referrerpolicy="no-referrer" /><span>{{ weatherText }}</span></span>
            <span class="date">{{ dateText }}</span>
          </span>
          <span class="time">{{ clockText }}</span>
        </div>
      </div>
    </header>

    <main class="hero">
      <h1 class="hero-title">{{ mockData.heroTitle || title || '导航' }}</h1>
      <p v-if="!loading && (hitokoto || mockData.description)" class="hero-sub">
        {{ hitokoto || mockData.description }}
      </p>

      <div class="engines">
        <button
          v-for="engine in engines"
          :key="engine.id"
          class="engine"
          :class="{ active: engine.id === activeEngineId }"
          @click="activeEngineId = engine.id"
        >
          <img v-if="engineIcon(engine)" :src="engineIcon(engine)" alt="" loading="lazy" referrerpolicy="no-referrer" @error="$event.target.style.display = 'none'" />
        </button>
      </div>

      <div class="search-wrap">
        <form class="searchbar" @submit.prevent="submitSearch">
          <input
            v-model="query"
            type="search"
            :placeholder="activeEngine?.name || '搜索'"
            autocomplete="off"
            @keydown="onSearchKeydown"
            @blur="hideSuggestionsSoon"
            @focus="showSuggestions = mockData.suggest && suggestions.length > 0"
          />
          <button type="submit" aria-label="搜索">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
          </button>
        </form>
        <ul v-if="showSuggestions" class="suggestions">
          <li
            v-for="(item, index) in suggestions"
            :key="item"
            :class="{ active: index === activeSuggestion }"
            @mousedown.prevent="chooseSuggestion(item)"
            @mouseenter="activeSuggestion = index"
          >
            {{ item }}
          </li>
        </ul>
      </div>
    </main>

    <section class="cards">
      <article v-for="group in visibleCategories" :key="group.id" class="card">
        <h2 class="card-title" :style="group.color ? { color: group.color } : {}">
          <span class="group-icon">{{ group.emoji || (group.icon ? group.icon : "📁") }}</span>
          {{ group.name }}
        </h2>
        <ul class="grid">
          <li v-for="site in group.sites" :key="site.id">
            <a
              class="site"
              :href="site.url"
              :target="mockData.target === '_blank' ? '_blank' : '_self'"
              :rel="mockData.target === '_blank' ? 'noopener' : undefined"
              :title="site.description || site.name"
            >
              <SiteIcon :src="site.icon" :name="site.name" fallback="🔗" :size="42" />
              <span class="site-name" :style="site.color ? { color: site.color } : {}">{{ site.name }}</span>
            </a>
          </li>
        </ul>
      </article>
    </section>

    <footer class="footer">
      <p v-if="bgCredit" class="credit">背景：Bing 每日壁纸 · {{ bgCredit }}</p>
      <p v-if="icpNumber" v-html="footerHtml"></p>
      <p v-if="mockData.beian" class="beian">
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener">{{ mockData.beian }}</a>
      </p>
    </footer>
  </div>
</template>

<style scoped>
.page {
  position: relative;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  color: var(--text);
}

.bg {
  position: fixed;
  inset: 0;
  z-index: -2;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  transition: opacity 0.5s ease;
}
.bg.empty {
  background: radial-gradient(120% 90% at 50% 0%, #43619a 0%, #1b2437 55%, #0e131c 100%);
}
.bg-overlay {
  position: fixed;
  inset: 0;
  z-index: -1;
  background: var(--overlay);
}

.topbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: 18px 28px 0;
  color: #fff;
  gap: 16px;
}
.brand {
  display: flex;
  align-items: center;
  min-width: 0;
}
.menu {
  display: flex;
  gap: 20px;
  font-size: 16px;
  font-weight: 700;
}
.menu a {
  font-weight: inherit;
  color: #ffffff;
  text-shadow: 0 1px 1px #000, 0 0 1px #000;
  transition: opacity 0.15s ease;
}
.menu a:hover {
  opacity: 0.72;
}
.top-right {
  display: flex;
  align-items: center;
  gap: 14px;
}
.clock {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  color: #fff;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.4);
  line-height: 1.25;
}
.clock-meta {
  display: flex;
  align-items: center;
  gap: 24px;
}
.clock .weather {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 16px;
  font-weight: 700;
  opacity: 0.92;
  white-space: nowrap;
}
.clock .weather-icon {
  width: 30px;
  height: 30px;
  object-fit: contain;
}
.clock .date {
  font-size: 16px;
  font-weight: 700;
  opacity: 0.92;
}
.clock .time {
  font-family: 'Micro', ui-monospace, monospace;
  font-size: 30px;
  font-weight: 700;
  text-shadow: 1px 1px 2px #000;
}

.hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6vh 20px 0;
}
.hero-title {
  margin: 0;
  color: #fff;
  font-size: clamp(26px, 4.4vw, 40px);
  font-weight: 700;
  letter-spacing: 0.02em;
  text-shadow: 0 0 3px rgba(0, 0, 0, 0.7), 0 2px 18px rgba(0, 0, 0, 0.45);
}
.hero-sub {
  margin: 10px 0 0;
  color: #fff;
  font-size: 14px;
  text-shadow: 0 0 3px rgba(0, 0, 0, 0.7);
}

.engines {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  margin: 26px 0 22px;
  max-width: min(1000px, 96vw);
}
.engine {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--pill-bg);
  color: var(--text);
  font-size: 13.5px;
  font-weight: 400;
  white-space: nowrap;
  cursor: pointer;
  backdrop-filter: blur(8px);
  box-shadow: 0 2px 10px rgba(10, 18, 35, 0.08);
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.engine:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 18px rgba(10, 18, 35, 0.16);
}
.engine.active {
  background: var(--pill-active-bg);
  border-color: var(--accent);
  color: var(--pill-active-text);
}
.engine img {
  width: 14px;
  height: 14px;
  object-fit: contain;
}

.search-wrap {
  position: relative;
  width: min(760px, 92vw);
}
.suggestions {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  margin: 0;
  padding: 6px 0;
  list-style: none;
  background: var(--search-bg);
  border: 1px solid var(--card-border);
  border-radius: 16px;
  box-shadow: 0 12px 36px rgba(10, 18, 35, 0.22);
  overflow: hidden;
  z-index: 20;
  text-align: left;
}
.suggestions li {
  padding: 10px 22px;
  font-size: 14px;
  line-height: 1.4;
  color: var(--field-text);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.suggestions li.active,
.suggestions li:hover {
  background: var(--accent-weak);
}
.searchbar {
  display: flex;
  width: 100%;
  background: var(--search-bg);
  border-radius: 999px;
  overflow: hidden;
  box-shadow: 0 12px 36px rgba(10, 18, 35, 0.22);
  border: 1px solid var(--card-border);
}
.searchbar input {
  flex: 1;
  border: 0;
  outline: 0;
  padding: 15px 22px;
  font-size: 15px;
  background: transparent;
  color: var(--field-text);
}
.searchbar input::placeholder {
  color: var(--field-placeholder);
}
.searchbar button {
  width: 70px;
  border: 0;
  background: var(--accent);
  color: #fff;
  cursor: pointer;
  display: grid;
  place-items: center;
  transition: filter 0.15s ease;
}
.searchbar button:hover {
  filter: brightness(1.06);
}

.cards {
  width: min(1062px, 94vw);
  margin: 34px auto 34px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.card {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  backdrop-filter: blur(var(--blur));
  padding: 14px 18px 10px;
}
.card-title {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}
.group-icon {
  font-size: 15px;
}
.grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 2px;
}
.site {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  padding: 10px 4px;
  border-radius: 10px;
  color: var(--text);
  transition: background 0.12s ease, transform 0.12s ease;
}
.site:hover {
  background: var(--accent-weak);
  transform: translateY(-1px);
}
.site-name {
  font-size: 13.5px;
  font-weight: 400;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--site-text);
}

.footer {
  margin-top: auto;
  padding: 18px 20px 26px;
  text-align: center;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.72);
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.4);
}
.footer a {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.footer a:hover {
  opacity: 0.8;
}

.footer p {
  margin: 4px 0;
}
.credit {
  opacity: 0.8;
  font-size: 11px;
}

/* ── 全站锁 ── */
.lock-screen {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: radial-gradient(120% 90% at 50% 0%, #33456b 0%, #141a26 60%, #0b0f16 100%);
  padding: 20px;
}
.lock-box {
  width: min(380px, 92vw);
  background: #fff;
  color: #1b1f26;
  border-radius: 16px;
  padding: 26px 24px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
}
.lock-box h2 {
  margin: 0 0 6px;
  font-size: 18px;
}
.lock-box p {
  margin: 0 0 14px;
  font-size: 13px;
  color: #667085;
}
.lock-box label {
  display: block;
  font-size: 12px;
  color: #667085;
  margin-bottom: 6px;
}
.lock-box input {
  width: 100%;
  padding: 11px 12px;
  border: 1px solid #d0d5dd;
  border-radius: 10px;
  font-size: 14px;
  outline: none;
}
.lock-box input:focus {
  border-color: #3b6ef6;
  box-shadow: 0 0 0 3px rgba(59, 110, 246, 0.15);
}
.lock-box button {
  width: 100%;
  margin-top: 16px;
  padding: 11px;
  border: 0;
  border-radius: 10px;
  background: #3b6ef6;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}
.lock-box button:disabled {
  opacity: 0.7;
  cursor: default;
}
.lock-error {
  color: #d92d20;
  font-size: 12px;
  margin: 10px 0 0;
}

@media (max-width: 1100px) {
  .grid {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
}
@media (max-width: 820px) {
  .grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .topbar {
    padding: 14px 16px 0;
  }
  .menu {
    gap: 14px;
    font-size: 13px;
  }
  .clock .time {
    font-size: 22px;
  }
}
@media (max-width: 520px) {
  .grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .hero {
    padding-top: 4vh;
  }
  .engines {
    gap: 8px;
  }
  .engine {
    padding: 7px 11px;
    font-size: 12px;
  }
  .searchbar input {
    padding: 13px 16px;
    font-size: 14px;
  }
  .searchbar button {
    width: 58px;
  }
}

/* ─── compact 皮肤差异：引擎仅图标、卡片更紧凑 ─── */
.engine {
  width: 46px;
  height: 46px;
  padding: 0;
  justify-content: center;
  border-radius: 50%;
}
.engine span {
  display: none;
}
.engine img {
  width: 22px;
  height: 22px;
}
.grid {
  grid-template-columns: repeat(10, minmax(0, 1fr)) !important;
}
.card {
  padding: 14px 12px 12px;
}
.card-title {
  font-size: 13px;
}
.site-icon {
  width: 42px !important;
  height: 42px !important;
}
@media (max-width: 1100px) {
  .grid {
    grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
  }
}
@media (max-width: 760px) {
  .grid {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }
}
</style>
