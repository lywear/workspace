import type { Camera, Card } from './model'

export function bounds(cards: Card[]) {
  if (!cards.length) return { x: 0, y: 0, w: 0, h: 0 }
  const x = Math.min(...cards.map(card => card.x))
  const y = Math.min(...cards.map(card => card.y))
  const right = Math.max(...cards.map(card => card.x + card.w))
  const bottom = Math.max(...cards.map(card => card.y + card.h))
  return { x, y, w: right - x, h: bottom - y }
}

export function fit(cards: Card[], w: number, h: number): Camera {
  if (!cards.length) return { x: w / 2, y: h / 2, scale: 1 }
  const box = bounds(cards)
  const area = Math.max(140, h - 246)
  const scale = Math.max(.12, Math.min(1, Math.max(100, w - 120) / box.w, area / box.h))
  return { x: (w - box.w * scale) / 2 - box.x * scale, y: 156 + (area - box.h * scale) * .28 - box.y * scale, scale }
}

export function edgePath(from: Card, to: Card) {
  const dx = to.x + to.w / 2 - from.x - from.w / 2
  const dy = to.y + to.h / 2 - from.y - from.h / 2
  const horizontal = Math.abs(dx) > Math.abs(dy) * 1.15
  const start = horizontal
    ? { x: from.x + (dx >= 0 ? from.w : 0), y: from.y + from.h * .48 }
    : { x: from.x + from.w * .5, y: from.y + (dy >= 0 ? from.h : 0) }
  const end = horizontal
    ? { x: to.x + (dx < 0 ? to.w : 0), y: to.y + to.h * .48 }
    : { x: to.x + to.w * .5, y: to.y + (dy < 0 ? to.h : 0) }
  const midX = (start.x + end.x) / 2
  const midY = (start.y + end.y) / 2
  const controls = horizontal ? `${midX} ${start.y} ${midX} ${end.y}` : `${start.x} ${midY} ${end.x} ${midY}`
  return { start, end, path: `M ${start.x} ${start.y} C ${controls} ${end.x} ${end.y}` }
}
