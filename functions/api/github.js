const GITHUB_API_BASE = 'https://api.github.com'

// GitHub 返回的 base64 带换行，且部分运行时 atob 不容忍空白字符；
// 这里自己解码，避免 InvalidCharacterError。
const B64_INDEX = (() => {
  const map = {}
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  for (let i = 0; i < chars.length; i++) map[chars[i]] = i
  return map
})()

function base64ToUtf8(input) {
  const clean = String(input).replace(/[^A-Za-z0-9+/=]/g, '')
  const bytes = []
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_INDEX[clean[i]] ?? 0
    const c1 = B64_INDEX[clean[i + 1]] ?? 0
    const c2 = B64_INDEX[clean[i + 2]] ?? 0
    const c3 = B64_INDEX[clean[i + 3]] ?? 0
    bytes.push((c0 << 2) | (c1 >> 4))
    if (clean[i + 2] !== '=' && clean[i + 2] !== undefined) bytes.push(((c1 & 15) << 4) | (c2 >> 2))
    if (clean[i + 3] !== '=' && clean[i + 3] !== undefined) bytes.push(((c2 & 3) << 6) | c3)
  }
  return new TextDecoder('utf-8').decode(new Uint8Array(bytes))
}


// 手写 UTF-8 → Base64：避免运行时 btoa 对多字节字符抛 InvalidCharacterError
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str)
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined
    out += B64_CHARS[b0 >> 2]
    out += B64_CHARS[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)]
    out += b1 === undefined ? '=' : B64_CHARS[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)]
    out += b2 === undefined ? '=' : B64_CHARS[b2 & 63]
  }
  return out
}



const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json',
}

export async function onRequestOptions() {
  return new Response(null, { headers: corsHeaders })
}

async function verifyToken(token, adminPassword) {
  const encoder = new TextEncoder()
  const data = encoder.encode(adminPassword + ':mao-nav-auth')
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  const expected = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
  return token === expected
}

function encodePath(path) {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

async function githubFetch(url, options, timeoutMs = 15000) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)
  // GitHub API 要求必须带 User-Agent 头，否则返回 403
  options.headers = { 'User-Agent': 'mao-nav-server', ...options.headers }
  try {
    const response = await fetch(url, { ...options, signal: controller.signal })
    clearTimeout(timeoutId)
    return response
  } catch (error) {
    clearTimeout(timeoutId)
    if (error.name === 'AbortError') throw new Error('GitHub API 请求超时')
    throw error
  }
}

// Get repo config: prefer request body, fallback to env vars
function getRepoConfig(body, env) {
  return {
    owner: body.owner || env.GITHUB_OWNER || '',
    repo: body.repo || env.GITHUB_REPO || '',
    branch: body.branch || env.GITHUB_BRANCH || 'master',
  }
}

const actions = {
  async getFile({ path, isBinary, allowMissing }, token, { owner, repo, branch }) {
    const url = `${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(branch)}`
    const response = await githubFetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    })
    if (response.status === 404 && allowMissing) {
      return { exists: false, path }
    }
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.message || `HTTP ${response.status}: ${response.statusText}`)
    }
    const data = await response.json()
    if (!data.content) throw new Error('GitHub API 返回的数据中没有 content 字段')

    let content = data.content
    if (!isBinary) {
      content = base64ToUtf8(data.content)
    }
    return { exists: true, content, sha: data.sha, path: data.path }
  },

  async updateFile({ path, content, message, sha }, token, { owner, repo, branch }) {
    const url = `${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodePath(path)}`
    const base64Content = utf8ToBase64(content)
    const requestBody = { message, content: base64Content, branch }
    if (sha) requestBody.sha = sha

    const response = await githubFetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.message || `HTTP ${response.status}`)
    }
    return await response.json()
  },

  async uploadBinary({ path, content, message }, token, { owner, repo, branch }) {
    const url = `${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodePath(path)}`
    let sha = null
    try {
      const checkResponse = await githubFetch(`${url}?ref=${encodeURIComponent(branch)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.v3+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      })
      if (checkResponse.ok) {
        const existing = await checkResponse.json()
        sha = existing.sha
      }
    } catch { /* file doesn't exist */ }

    const requestBody = { message, content, branch }
    if (sha) requestBody.sha = sha

    const response = await githubFetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    }, 30000)
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(error.message || `HTTP ${response.status}`)
    }
    return await response.json()
  },

  async verifyConnection(_, token, { owner, repo }) {
    const url = `${GITHUB_API_BASE}/repos/${owner}/${repo}`
    const response = await githubFetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
      },
    })
    if (!response.ok) {
      const error = await response.json().catch(() => ({}))
      throw new Error(`GitHub 连接失败 (${response.status}): ${error.message || response.statusText}`)
    }
    const repoInfo = await response.json()
    return { connected: true, repo: repoInfo.full_name, permissions: repoInfo.permissions }
  },
}

export async function onRequestPost(context) {
  const { request, env } = context

  try {
    const githubToken = (env.GITHUB_TOKEN || '').trim()
    if (!githubToken) {
      return new Response(
        JSON.stringify({ success: false, error: '服务端 GITHUB_TOKEN 未配置，请在部署平台环境变量中添加 GITHUB_TOKEN（不带 VITE_ 前缀）' }),
        { status: 500, headers: corsHeaders },
      )
    }

    const authHeader = request.headers.get('Authorization')
    const token = authHeader?.replace('Bearer ', '')
    if (!token || !(await verifyToken(token, env.ADMIN_PASSWORD))) {
      return new Response(
        JSON.stringify({ success: false, error: '认证失败，请重新登录' }),
        { status: 401, headers: corsHeaders },
      )
    }

    const body = await request.json()
    const { action, ...params } = body

    if (!action || !actions[action]) {
      return new Response(
        JSON.stringify({ success: false, error: `未知操作: ${action}` }),
        { status: 400, headers: corsHeaders },
      )
    }

    const repoConfig = getRepoConfig(body, env)
    const result = await actions[action](params, githubToken, repoConfig)

    return new Response(JSON.stringify({ success: true, data: result }), {
      status: 200, headers: corsHeaders,
    })
  } catch (error) {
    return new Response(JSON.stringify({ success: false, error: error.message }), {
      status: 500, headers: corsHeaders,
    })
  }
}
