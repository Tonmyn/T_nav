<script setup>
import { onMounted, ref } from 'vue'
import AdminConsole from '../components/admin/AdminConsole.vue'
import { clearAuthToken, setAuthToken } from '../apis/useGitHubAPI.js'

const authed = ref(false)
const password = ref('')
const error = ref('')
const loading = ref(false)

onMounted(() => {
  authed.value =
    localStorage.getItem('admin_authenticated') === 'true' && !!localStorage.getItem('admin_token')
})

async function login() {
  if (!password.value.trim()) {
    error.value = '请输入管理密码'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const res = await fetch('/api/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password.value }),
    })
    const result = await res.json()
    if (!result.success) throw new Error(result.error || '验证失败')
    setAuthToken(result.token)
    localStorage.setItem('admin_authenticated', 'true')
    authed.value = true
    password.value = ''
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

function logout() {
  clearAuthToken()
  localStorage.removeItem('admin_authenticated')
  authed.value = false
}
</script>

<template>
  <div class="admin">
    <div v-if="!authed" class="login-wrap">
      <form class="login-card" @submit.prevent="login">
        <h1>管理登录</h1>
        <p class="sub">请输入管理密码</p>
        <label for="admin-password">密码</label>
        <input
          id="admin-password"
          v-model="password"
          type="password"
          autocomplete="current-password"
          placeholder="管理密码"
        />
        <p v-if="error" class="error">{{ error }}</p>
        <button type="submit" :disabled="loading">{{ loading ? '验证中…' : '登录' }}</button>
      </form>
    </div>

    <template v-else>
      <header class="admin-header">
        <div class="brand">管理后台</div>
        <div class="header-actions">
          <a href="/" target="_blank" rel="noopener">查看站点</a>
          <button class="link-btn" @click="logout">退出登录</button>
        </div>
      </header>
      <AdminConsole />
    </template>
  </div>
</template>

<style scoped>
.admin {
  color-scheme: light;
  min-height: 100vh;
  background: #f4f6fa;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.login-wrap {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 20px;
}
.login-card {
  width: min(360px, 92vw);
  background: #fff;
  border-radius: 14px;
  padding: 26px 24px;
  box-shadow: 0 18px 50px rgba(15, 23, 42, 0.12);
  display: flex;
  flex-direction: column;
  color: #1f2937;
}
.login-card h1 {
  margin: 0 0 4px;
  font-size: 18px;
}
.sub {
  margin: 0 0 16px;
  font-size: 13px;
  color: #6b7280;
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
  border-color: #2563eb;
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
}
button[type='submit'] {
  margin-top: 16px;
  border: 0;
  border-radius: 9px;
  padding: 10px;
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
.admin-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 24px;
  background: #fff;
  border-bottom: 1px solid #e5e7eb;
}
.brand {
  font-weight: 600;
  font-size: 15px;
  color: #111827;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 13px;
}
.header-actions a {
  color: #2563eb;
  text-decoration: none;
}
.link-btn {
  border: 0;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
  font-size: 13px;
}
</style>
