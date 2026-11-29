// GET /api/locked?token=... —— 用解锁 token 换取加密分组数据（30 分钟内有效）
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8',
}

export async function onRequestOptions() {
  return new Response(null, { headers: CORS })
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS })
}

const enc = new TextEncoder()

function b64url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return b64url(new Uint8Array(signature))
}

function decodePayload(part) {
  const pad = part.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((part.length + 3) % 4)
  const binary = atob(pad)
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

async function verify(secret, token) {
  const [body, sig] = String(token || '').split('.')
  if (!body || !sig) return null
  if ((await hmac(secret, body)) !== sig) return null
  try {
    const payload = decodePayload(body)
    if (payload?.scope !== 'unlock') return null
    if (!payload?.exp || payload.exp < Date.now()) return null
    return payload
  } catch {
    return null
  }
}

function base64ToUtf8(input) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const map = {}
  for (let i = 0; i < chars.length; i++) map[chars[i]] = i
  const clean = String(input).replace(/[^A-Za-z0-9+/=]/g, '')
  const bytes = []
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = map[clean[i]] ?? 0
    const c1 = map[clean[i + 1]] ?? 0
    const c2 = map[clean[i + 2]] ?? 0
    const c3 = map[clean[i + 3]] ?? 0
    bytes.push((c0 << 2) | (c1 >> 4))
    if (clean[i + 2] !== '=' && clean[i + 2] !== undefined) bytes.push(((c1 & 15) << 4) | (c2 >> 2))
    if (clean[i + 3] !== '=' && clean[i + 3] !== undefined) bytes.push(((c2 & 3) << 6) | c3)
  }
  return new TextDecoder('utf-8').decode(new Uint8Array(bytes))
}

async function readLocked(env) {
  const token = (env.GITHUB_TOKEN || '').trim()
  const owner = env.GITHUB_OWNER || ''
  const repo = env.GITHUB_REPO || ''
  const branch = env.GITHUB_BRANCH || 'master'
  if (!token || !owner || !repo) throw new Error('服务端 GitHub 配置不完整')
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/data/locked.json?ref=${encodeURIComponent(branch)}`,
    {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 't-nav-locked',
        Authorization: `Bearer ${token}`,
      },
    },
  )
  if (res.status === 404) throw new Error('仓库中没有 data/locked.json')
  if (!res.ok) throw new Error(`读取加密数据失败（HTTP ${res.status}）`)
  const data = await res.json()
  return JSON.parse(base64ToUtf8(data.content))
}

export async function onRequestGet(context) {
  const { request, env } = context
  const secret = env?.UNLOCK_SECRET || env?.ADMIN_PASSWORD
  if (!secret) return json({ success: false, error: '未配置解锁密钥' }, 500)

  const token = new URL(request.url).searchParams.get('token')
  const payload = await verify(secret, token)
  if (!payload) return json({ success: false, error: '解锁已过期，请重新输入查看密码' }, 401)

  try {
    const locked = await readLocked(env)
    return json({
      success: true,
      data: {
        categories: locked.categories || [],
        expiresAt: payload.exp,
      },
    })
  } catch (error) {
    return json({ success: false, error: error.message }, 500)
  }
}
