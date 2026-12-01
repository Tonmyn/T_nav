/**
 * 数组顺序工具。
 *
 * 项目里“排序”就是调整数组顺序（nav.json 中没有 order 字段），
 * 后台的置顶/置底与拖拽都调用这里，避免各处手写 splice。
 */

/** 把 from 位置的元素移动到 to 位置，返回新数组（不修改原数组） */
export function moveItem(list, from, to) {
  const next = [...(list || [])]
  if (from < 0 || to < 0 || from >= next.length || to >= next.length || from === to) {
    return next
  }
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** 置顶：移动到数组第一位 */
export function moveToTop(list, index) {
  return moveItem(list, index, 0)
}

/** 置底：移动到数组最后一位 */
export function moveToBottom(list, index) {
  return moveItem(list, index, (list || []).length - 1)
}

/** 上移一位（已到顶部时原样返回） */
export function moveUp(list, index) {
  return moveItem(list, index, index - 1)
}

/** 下移一位（已到底部时原样返回） */
export function moveDown(list, index) {
  return moveItem(list, index, index + 1)
}
