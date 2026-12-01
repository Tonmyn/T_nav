/**
 * URL 与域名相关工具。
 *
 * 约定：
 * - “站内资源”指以 `/` 或 `./` 开头、以及不带协议的相对路径；
 * - “外部地址”指 http(s) 开头的完整 URL；
 * - 图标字段可能同时出现这两种写法，判断时统一走这里，避免各处重复写正则。
 */

/** 第三方 favicon 服务的基地址（项目内唯一出处） */
export const FAVICON_SERVICE = 'https://favicon.im/'

/** 是否为 http(s) 地址 */
export function isHttpUrl(value) {
  return /^https?:\/\//i.test(String(value || '').trim())
}

/** 是否为站内/相对资源路径（`/logo.png`、`./a.png`、`sitelogo/a.png`） */
export function isAssetPath(value) {
  const v = String(value || '').trim()
  return !!v && !isHttpUrl(v)
}

/**
 * 取 URL 的 host；无法解析时返回空字符串。
 * 用于生成 favicon 地址与本地图标文件名。
 */
export function hostOf(url) {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

/**
 * 根据站点地址生成第三方 favicon 地址。
 * `larger=true` 会返回站点能提供的最大尺寸图。
 */
export function faviconUrlFor(url, { larger = true } = {}) {
  const host = hostOf(url)
  if (!host) return ''
  return `${FAVICON_SERVICE}${host}${larger ? '?larger=true' : ''}`
}

/**
 * 补全用户输入的协议。
 * 例如 `example.com` → `https://example.com`；
 * 已带协议或为站内路径时原样返回。
 */
export function ensureProtocol(input) {
  const v = String(input || '').trim()
  if (!v) return ''
  if (isHttpUrl(v) || v.startsWith('/') || v.startsWith('./')) return v
  return `https://${v}`
}
