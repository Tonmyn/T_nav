/**
 * 浏览器侧文件工具：预览、读取、校验。
 *
 * 后台选图分两步：先在本地预览（dataURL），保存时才读取 ArrayBuffer 上传；
 * 这里只负责“读文件”和“校验”，不涉及任何网络请求。
 */

/** 读取文件为 dataURL，用于本地预览 */
export function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (event) => resolve(event.target.result)
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsDataURL(file)
  })
}

/** 读取文件为 ArrayBuffer，用于上传 */
export function readAsArrayBuffer(file) {
  return file.arrayBuffer()
}

/** 把字节数格式化为可读文本（1.2 MB / 340 KB） */
export function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** index
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`
}

/**
 * 校验图片文件，返回错误文案；通过时返回空字符串。
 * 默认允许 PNG，最大 2MB；调用方可按需覆盖。
 */
export function validateImageFile(file, { types = ['image/png'], maxMB = 2 } = {}) {
  if (!file) return '未选择文件'
  if (types.length && !types.includes(file.type)) {
    const names = types.map((t) => t.replace('image/', '').toUpperCase()).join(' / ')
    return `请选择 ${names} 格式的图片文件`
  }
  if (maxMB && file.size > maxMB * 1024 * 1024) {
    return `图片大小不能超过 ${maxMB}MB（当前 ${formatBytes(file.size)}）`
  }
  return ''
}
