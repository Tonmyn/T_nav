<script setup>
import { computed } from 'vue'
import { SKINS, DEFAULT_SKIN } from '@/skins'
import { useTheme } from '@/composables/useTheme'

// 首页只负责选出当前皮肤，具体渲染交给 src/skins/<id>/Layout.vue
const { skin } = useTheme()
const current = computed(() => SKINS.find((item) => item.id === skin.value) || DEFAULT_SKIN)
</script>

<template>
  <component :is="current.component" />
</template>
