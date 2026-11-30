<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  src: { type: String, default: '' },
  name: { type: String, default: '' },
  fallback: { type: String, default: '' },
  size: { type: Number, default: 28 },
})

const failed = ref(false)
const natural = ref(0)
const letter = computed(() => props.fallback || (props.name || '?').trim().slice(0, 1).toUpperCase())
const showImg = computed(() => Boolean(props.src) && !failed.value)

function onError() {
  failed.value = true
}

function onLoad(event) {
  natural.value = event.target.naturalWidth || 0
}
</script>

<template>
  <span class="site-icon" :style="{ width: size + 'px', height: size + 'px' }">
    <img
      v-if="showImg"
      :src="src"
      :alt="name"
      :class="{ tiny: natural > 0 && natural < 32 }"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      @error="onError"
      @load="onLoad"
    />
    <i v-else class="letter" :style="{ fontSize: Math.round(size * 0.46) + 'px' }">{{ letter }}</i>
  </span>
</template>

<style scoped>
.site-icon {
  display: inline-grid;
  place-items: center;
  border-radius: 10px;
  overflow: hidden;
  background: var(--icon-bg);
  border: 1px solid var(--icon-border);
  box-shadow: var(--icon-shadow);
  padding: 6px;
  flex: 0 0 auto;
}
img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  border-radius: 4px;
}
/* 源图小于 32px 时按原尺寸显示，避免放大发虚 */
img.tiny {
  width: 16px;
  height: 16px;
  image-rendering: pixelated;
}
.letter {
  font-style: normal;
  font-weight: 600;
  color: var(--accent);
  line-height: 1;
}
</style>
