// GET /api/captcha —— 生成一道算术题与签名 token（5 分钟有效）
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

export async function signCaptcha(secret, payload) {
  const body = b64url(enc.encode(JSON.stringify(payload)))
  return `${body}.${await hmac(secret, body)}`
}

export async function onRequestGet(context) {
  const secret = context.env?.UNLOCK_SECRET || context.env?.ADMIN_PASSWORD
  if (!secret) return json({ success: false, error: '未配置 UNLOCK_SECRET 或 ADMIN_PASSWORD' }, 500)

  const a = 1 + Math.floor(Math.random() * 9)
  const b = 1 + Math.floor(Math.random() * 9)
  const token = await signCaptcha(secret, { a, b, exp: Date.now() + 5 * 60 * 1000 })
  return json({ success: true, data: { question: `${a} + ${b} = ?`, token } })
}
