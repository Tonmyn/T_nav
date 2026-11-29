<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const question = ref('')
const captchaToken = ref('')
const password = ref('')
const answer = ref('')
const error = ref('')
const loading = ref(false)
const captchaLoading = ref(false)

async function refreshCaptcha() {
  captchaLoading.value = true
  error.value = ''
  try {
    const res = await fetch('/api/captcha', { cache: 'no-store' })
    const result = await res.json()
    if (!result.success) throw new Error(result.error || '验证码获取失败')
    question.value = result.data.question
    captchaToken.value = result.data.token
    answer.value = ''
  } catch (e) {
    error.value = e.message
  } finally {
    captchaLoading.value = false
  }
}

async function submit() {
  if (loading.value) return
  if (!password.value) {
    error.value = '请输入查看密码'
    return
  }
  if (!answer.value) {
    error.value = '请填写验证码答案'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const res = await fetch('/api/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        password: password.value,
        captchaToken: captchaToken.value,
        captchaAnswer: answer.value,
      }),
    })
    const result = await res.json()
    if (!result.success) throw new Error(result.error || '验证失败')

    localStorage.setItem('tnav.unlock', result.data.token)
    localStorage.setItem('tnav.unlockExp', String(result.data.expiresAt))
    router.replace('/')
  } catch (e) {
    error.value = e.message
    await refreshCaptcha()
  } finally {
    loading.value = false
  }
}

onMounted(refreshCaptcha)
</script>

<template>
  <div class="pwd-page">
    <form class="card" @submit.prevent="submit">
      <h1>查看加密分组</h1>
      <p class="sub">输入查看密码后，加密的分类与链接会在首页显示 30 分钟。</p>

      <label>查看密码</label>
      <input v-model="password" type="password" autocomplete="current-password" placeholder="查看密码" />

      <label>验证码</label>
      <div class="captcha-row">
        <span class="question">{{ captchaLoading ? '加载中…' : question || '—' }}</span>
        <button type="button" class="ghost" :disabled="captchaLoading" @click="refreshCaptcha">换一题</button>
        <input v-model="answer" inputmode="numeric" placeholder="答案" />
      </div>

      <p v-if="error" class="error">{{ error }}</p>

      <div class="actions">
        <a href="/" class="ghost-link">返回首页</a>
        <button type="submit" :disabled="loading">{{ loading ? '验证中…' : '进入' }}</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.pwd-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: #10141c;
}
.card {
  width: min(420px, 94vw);
  background: #fff;
  border-radius: 16px;
  padding: 26px 24px;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.35);
  display: flex;
  flex-direction: column;
  color: #1b1f26;
}
h1 {
  margin: 0 0 6px;
  font-size: 20px;
}
.sub {
  margin: 0 0 18px;
  font-size: 13px;
  color: #6b7280;
  line-height: 1.6;
}
label {
  font-size: 12px;
  color: #6b7280;
  margin-bottom: 6px;
}
input {
  border: 1px solid #d1d5db;
  border-radius: 9px;
  padding: 10px 12px;
  font-size: 14px;
  outline: none;
}
input:focus {
  border-color: #3b6ef6;
  box-shadow: 0 0 0 3px rgba(59, 110, 246, 0.15);
}
.captcha-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.question {
  font-size: 14px;
  font-weight: 600;
  min-width: 88px;
}
.captcha-row input {
  flex: 1;
  min-width: 0;
}
.ghost {
  border: 1px solid #d1d5db;
  background: #fff;
  border-radius: 8px;
  padding: 8px 10px;
  font-size: 12px;
  cursor: pointer;
  color: #4b5563;
}
.actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 18px;
}
.ghost-link {
  color: #6b7280;
  font-size: 13px;
  text-decoration: none;
}
button[type='submit'] {
  border: 0;
  border-radius: 9px;
  padding: 10px 20px;
  background: #2563eb;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}
button[type='submit']:disabled {
  opacity: 0.7;
  cursor: default;
}
.error {
  color: #dc2626;
  font-size: 12px;
  margin: 10px 0 0;
}
</style>
