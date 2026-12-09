/**
 * GitHub 写回封装：读写仓库文件、上传二进制资源。
 * 所有请求都走 /api/github 云函数，Token 只在服务端使用。
 */
// Auth token management
function getAuthToken() {
  return localStorage.getItem('admin_token') || ''
}

export function setAuthToken(token) {
  localStorage.setItem('admin_token', token)
}

export function clearAuthToken() {
  localStorage.removeItem('admin_token')
}

import { normalizeNavJson } from '../mock/navigation_data.js'

// Repo config from frontend env vars (not sensitive)
// 唯一数据源：仓库根目录下的 data/nav.json（纯 JSON，可手改）
const DATA_PATH = 'data/nav.json'
const DATA_FILE_DESC = '图标/标题/注释/链接地址都在这里改；字段说明见 data/README.md。'

function normalizePathSegment(value) {
  return value.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '-')
}

function getRepoConfig() {
  return {
    owner: import.meta.env.VITE_GITHUB_OWNER || '',
    repo: import.meta.env.VITE_GITHUB_REPO || '',
    branch: import.meta.env.VITE_GITHUB_BRANCH || 'master',
  }
}


// Call the server-side proxy (works on both CF Pages and Vercel)
async function callProxy(action, params = {}) {
  const token = getAuthToken()
  const repoConfig = getRepoConfig()

  const response = await fetch('/api/github', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ action, ...repoConfig, ...params }),
  })

  const result = await response.json()

  if (!result.success) {
    throw new Error(result.error || '请求失败')
  }

  return result.data
}

export function useGitHubAPI() {
  // Get file content
  const getFileContent = async (path, isBinaryFile = false, allowMissing = false) => {
    return await callProxy('getFile', { path, isBinary: isBinaryFile, allowMissing })
  }

  // Update file content
  const updateFileContent = async (path, content, message, sha) => {
    return await callProxy('updateFile', { path, content, message, sha })
  }

  // Upload binary file
  const uploadBinaryFile = async (path, binaryData, message) => {
    const bytes = new Uint8Array(binaryData)
    let binary = ''
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    const base64Content = btoa(binary)

    return await callProxy('uploadBinary', { path, content: base64Content, message })
  }

  // Verify GitHub connection
  const verifyGitHubConnection = async () => {
    try {
      return await callProxy('verifyConnection')
    } catch (error) {
      return { connected: false, error: error.message }
    }
  }

  const parseDataFile = (file) => {
    const text = (file.content || '').trim()
    // 新格式：纯 JSON
    try {
      return normalizeNavJson(JSON.parse(text))
    } catch {}
    // 旧格式兼容：export const mockData = {...}
    const exportMatch = text.match(/export const mockData = ({[\s\S]*})/)
    if (!exportMatch) {
      throw new Error(`无法解析 ${file.path || '导航数据文件'} 的格式`)
    }
    return normalizeNavJson(JSON.parse(exportMatch[1]))
  }

  // 内部结构 -> 人类可手改的 nav.json（去掉派生 id/order，description 还原成 note）
  const toNavJson = (data) => {
    const prev = data._raw || {}
    const out = {
      _说明: prev._说明 || DATA_FILE_DESC,
      version: prev.version || 1,
      title: data.title || prev.title || '',
    }
    const description = data.description ?? prev.description
    if (description) out.description = description
    const footer = data.icp ?? prev.footer
    if (footer) out.footer = footer
    out.theme = data.theme || prev.theme || { skin: 'default', palette: 'flat', mode: 'auto', background: 'bing' }
    if (data.search) out.search = data.search
    if (data.logo) out.logo = data.logo
    if (data.beian) out.beian = data.beian
    if (data.seoDescription) out.seoDescription = data.seoDescription
    if (data.seoKeywords) out.seoKeywords = data.seoKeywords
    if (data.hitokoto === false) out.hitokoto = false
    if (data.target === '_blank') out.target = '_blank'
    if (data.weatherKey) out.weatherKey = data.weatherKey
    if (data.heroTitle || prev.heroTitle) out.heroTitle = data.heroTitle ?? prev.heroTitle
    if (data.about || prev.about) out.about = data.about ?? prev.about

    const cleanEngine = (e) => {
      const item = { id: e.id, name: e.name, url: e.url }
      if (e.icon) item.icon = e.icon
      if (e.color) item.color = e.color
      if (e.enabled === false) item.enabled = false
      return item
    }
    const cleanMenu = (m) => {
      const item = { name: m.name, url: m.url }
      if (m.icon) item.icon = m.icon
      if (m.color) item.color = m.color
      if (m.enabled === false) item.enabled = false
      return item
    }

    const engines = data.engines || prev.engines
    if (engines?.length) out.engines = engines.map(cleanEngine)
    const menu = data.menu || prev.menu
    if (menu?.length) out.menu = menu.map(cleanMenu)
    out.categories = (data.categories || []).map((cat) => ({
      name: cat.name || '',
      ...(cat.emoji ? { emoji: cat.emoji } : {}),
      icon: cat.icon || '',
      ...(cat.color ? { color: cat.color } : {}),
      ...(cat.enabled === false ? { enabled: false } : {}),
      sites: (cat.sites || []).map((site) => {
        const item = { name: site.name || '', url: site.url || '' }
        if (site.icon) item.icon = site.icon
        if (site.color) item.color = site.color
        if (site.enabled === false) item.enabled = false
        item.note = site.description || ''
        return item
      }),
    }))
    return out
  }

  // 读取 data/nav.json；文件不存在时返回 null，由调用方回退到构建时数据
  const loadCategoriesFromGitHub = async () => {
    const file = await getFileContent(DATA_PATH, false, true)
    if (file.exists === false) return null
    const data = parseDataFile(file)
    return {
      ...data,
      _fileSha: file.sha,
      _dataSource: 'nav-json',
    }
  }

  // 保存：写回 data/nav.json（两空格缩进，保持手改友好）
  const saveCategoriesToGitHub = async (data) => {
    const currentFile = await getFileContent(DATA_PATH, false, true)
    const navJson = toNavJson(data)
    const newContent = `${JSON.stringify(navJson, null, 2)}\n`
    const message = `chore: 更新导航数据 - ${new Date().toLocaleString('zh-CN')}`

    return await updateFileContent(
      DATA_PATH,
      newContent,
      message,
      currentFile.exists === false ? undefined : currentFile.sha,
    )
  }

  return {
    loadCategoriesFromGitHub,
    saveCategoriesToGitHub,
    verifyGitHubConnection,
    getFileContent,
    updateFileContent,
    uploadBinaryFile,
  }
}
