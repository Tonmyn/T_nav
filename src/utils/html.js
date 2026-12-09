/**
 * 轻量 HTML 白名单清洗。
 *
 * 用途：页脚允许写少量 HTML（换行、链接、加粗），但直接 v-html 会带来注入风险。
 * 这里用 DOM 解析后只保留白名单标签与属性，并过滤 javascript: 之类的链接。
 * 适合展示用户自己维护的文案，不用于不可信第三方内容。
 */

const ALLOWED_TAGS = new Set(['BR', 'A', 'STRONG', 'EM', 'B', 'I', 'SPAN', 'SMALL'])
const ALLOWED_ATTRS = new Set(['href', 'target', 'rel', 'class'])
/** 这些标签连同内部文本一起丢弃，避免脚本内容以文本形式露出来 */
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT'])

/** 链接协议白名单：http(s)、mailto、站内锚点与相对路径 */
function isSafeHref(value) {
  const href = String(value || '').trim().toLowerCase()
  if (!href) return false
  return /^(https?:|mailto:|#|\/|\.)/.test(href)
}

/** 清洗一段 HTML，返回可安全用于 v-html 的字符串 */
export function sanitizeHtml(input) {
  const text = String(input || '')
  if (!text) return ''
  // 没有标签时直接返回，省去解析开销
  if (!/[<>&]/.test(text)) return text

  const template = document.createElement('template')
  template.innerHTML = text

  const clean = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) continue

      // 注释、脚本等非元素节点直接移除
      if (child.nodeType !== Node.ELEMENT_NODE) {
        child.remove()
        continue
      }

      // 危险标签：整段移除
      if (DROP_TAGS.has(child.tagName)) {
        child.remove()
        continue
      }

      // 其余不允许的标签：去掉标签本身，保留内部文字
      if (!ALLOWED_TAGS.has(child.tagName)) {
        const fragment = document.createDocumentFragment()
        while (child.firstChild) fragment.appendChild(child.firstChild)
        child.replaceWith(fragment)
        continue
      }

      for (const attr of [...child.attributes]) {
        const name = attr.name.toLowerCase()
        const allowed = ALLOWED_ATTRS.has(name)
        const safeHref = name !== 'href' || isSafeHref(attr.value)
        if (!allowed || !safeHref) child.removeAttribute(attr.name)
      }

      // 外链统一新窗口并加 noopener
      if (child.tagName === 'A' && child.getAttribute('href')) {
        child.setAttribute('target', '_blank')
        child.setAttribute('rel', 'noopener noreferrer')
      }

      clean(child)
    }
  }

  clean(template.content)
  return template.innerHTML
}
