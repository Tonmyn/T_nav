<script setup>
import { ref } from 'vue'
import { useTheme } from '@/composables/useTheme'

const { skin, mode, background, skins, modes, toggleMode } = useTheme()
const open = ref(false)
const BG_OPTIONS = [
  { id: 'bing', name: 'Bing 每日' },
  { id: 'none', name: '纯色' },
]
</script>

<template>
  <div class="theme-wrap">
    <button class="icon-btn" :title="'配色与背景'" @click="open = !open">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <circle cx="12" cy="12" r="3.2" />
        <path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M18.4 5.6l-1.7 1.7M7.3 16.7l-1.7 1.7" />
      </svg>
    </button>

    <div v-if="open" class="panel" @click.stop>
      <div class="panel-head">
        <span>配色</span>
        <button class="ghost" @click="toggleMode">{{ mode === 'auto' ? '跟随系统' : mode === 'dark' ? '深色' : '浅色' }}</button>
      </div>

      <div class="skins">
        <button
          v-for="s in skins"
          :key="s.id"
          class="skin"
          :class="{ active: skin === s.id }"
          @click="skin = s.id"
        >
          <span class="swatch" :data-skin-preview="s.id" />
          <span class="meta">
            <strong>{{ s.name }}</strong>
            <em>{{ s.desc }}</em>
          </span>
        </button>
      </div>

      <div class="panel-head"><span>模式</span></div>
      <div class="modes">
        <button
          v-for="m in modes"
          :key="m.id"
          class="chip"
          :class="{ active: mode === m.id }"
          @click="mode = m.id"
        >
          {{ m.name }}
        </button>
      </div>

      <div class="panel-head"><span>背景</span></div>
      <div class="modes">
        <button
          v-for="b in BG_OPTIONS"
          :key="b.id"
          class="chip"
          :class="{ active: background === b.id }"
          @click="background = b.id"
        >
          {{ b.name }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.theme-wrap {
  position: relative;
}
.icon-btn {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  border: 1px solid var(--card-border);
  background: var(--pill-bg);
  color: var(--text);
  cursor: pointer;
  backdrop-filter: blur(8px);
}
.icon-btn:hover {
  border-color: var(--accent);
}
.panel {
  position: absolute;
  right: 0;
  top: 42px;
  width: 264px;
  padding: 12px;
  border-radius: 14px;
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  box-shadow: var(--shadow);
  backdrop-filter: blur(var(--blur));
  z-index: 40;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-muted);
  margin: 6px 2px;
}
.ghost {
  border: none;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
  font-size: 12px;
}
.skins {
  display: grid;
  gap: 6px;
}
.skin {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border-radius: 10px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text);
  cursor: pointer;
  text-align: left;
}
.skin:hover {
  background: var(--accent-weak);
}
.skin.active {
  border-color: var(--accent);
  background: var(--accent-weak);
}
.swatch {
  width: 34px;
  height: 26px;
  border-radius: 7px;
  border: 1px solid var(--card-border);
  flex: 0 0 auto;
}
.swatch[data-skin-preview='glass'] {
  background: linear-gradient(135deg, #ffffffcc, #cfe0ffaa);
}
.swatch[data-skin-preview='flat'] {
  background: #fff;
}
.swatch[data-skin-preview='ink'] {
  background: linear-gradient(135deg, #1b2230, #38507a);
}
.swatch[data-skin-preview='paper'] {
  background: linear-gradient(135deg, #f7f2e8, #e3dacb);
}
.meta {
  display: flex;
  flex-direction: column;
  line-height: 1.3;
}
.meta strong {
  font-size: 13px;
  font-weight: 600;
}
.meta em {
  font-style: normal;
  font-size: 11px;
  color: var(--text-muted);
}
.modes {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.chip {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: transparent;
  color: var(--text);
  font-size: 12px;
  cursor: pointer;
}
.chip.active {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
</style>
