<script setup>
import { onMounted, ref } from 'vue'
import { mockData } from '@/mock/navigation_data'

const theme = ref({})
const aboutLines = (mockData.about || '')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
onMounted(() => {
  document.title = `关于 · ${mockData.title || 'T-Nav'}`
  theme.value = mockData.theme || {}
})
</script>

<template>
  <div class="about">
    <div class="card">
      <h1>关于</h1>
      <p>{{ mockData.title || 'T-Nav' }}</p>
      <template v-if="mockData.about">
        <p v-for="(line, i) in aboutLines" :key="i" class="muted">{{ line }}</p>
      </template>
      <p v-else class="muted">{{ mockData.description }}</p>

      <h2>技术栈</h2>
      <ul>
        <li>前端：Vue 3 + Vite</li>
        <li>托管：EdgeOne Makers（静态资源 + 函数）</li>
        <li>数据：仓库内 <code>data/nav.json</code></li>
      </ul>

      <h2>仓库</h2>
      <ul>
        <li>
          <a href="https://github.com/Tonmyn/T_nav" target="_blank" rel="noopener">github.com/Tonmyn/T_nav</a>
          —— 可 Fork 后按自己的数据部署
        </li>
      </ul>

      <h2>来源</h2>
      <ul>
        <li>基于 <a href="https://github.com/maodeyu180/mao_nav" target="_blank" rel="noopener">mao_nav</a>（MIT）改造</li>
        <li>首页布局参考 <a href="https://gitee.com/LyLme/lylme_spage" target="_blank" rel="noopener">LyLme Spage</a></li>
      </ul>

      <p class="back"><a href="/">← 返回首页</a></p>
    </div>
  </div>
</template>

<style scoped>
.about {
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #10141c;
  padding: 24px;
}
.card {
  width: min(560px, 96vw);
  background: var(--card-bg, #fff);
  color: var(--text, #1b1f26);
  border: 1px solid var(--card-border, #e6e9ef);
  border-radius: 16px;
  padding: 28px 26px;
  box-shadow: var(--shadow, 0 10px 30px rgba(15, 23, 42, 0.12));
  line-height: 1.7;
}
h1 {
  margin: 0 0 4px;
  font-size: 22px;
}
h2 {
  margin: 18px 0 6px;
  font-size: 14px;
  color: var(--text-muted, #5c6673);
  font-weight: 600;
}
p {
  margin: 0 0 6px;
}
.muted {
  color: var(--text-muted, #5c6673);
  font-size: 13px;
}
ul {
  margin: 0;
  padding-left: 18px;
  font-size: 14px;
}
a {
  color: var(--accent, #3b6ef6);
}
code {
  background: rgba(127, 127, 127, 0.12);
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 13px;
}
.back {
  margin-top: 22px;
  font-size: 13px;
}
</style>
