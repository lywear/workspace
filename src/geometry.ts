import type { Camera, Card, PortSide } from './model'

export function bounds(cards: Card[]) {
  if (!cards.length) return { x: 0, y: 0, w: 0, h: 0 }
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity
  for (const card of cards) {
    x = Math.min(x, card.x)
    y = Math.min(y, card.y)
    right = Math.max(right, card.x + card.w)
    bottom = Math.max(bottom, card.y + card.h)
  }
  return { x, y, w: right - x, h: bottom - y }
}

export function fit(cards: Card[], w: number, h: number): Camera {
  if (!cards.length) return { x: w / 2, y: h / 2, scale: 1 }
  const box = bounds(cards)
  const area = Math.max(140, h - 164)
  const scale = Math.max(.12, Math.min(1, Math.max(100, w - 120) / box.w, area / box.h))
  return { x: (w - box.w * scale) / 2 - box.x * scale, y: 56 + (area - box.h * scale) / 2 - box.y * scale, scale }
}

const normals: Record<PortSide, { x: number; y: number }> = {
  top: { x: 0, y: -1 }, right: { x: 1, y: 0 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 },
}

export function portPoint(card: Card, side: PortSide) {
  const n = normals[side]
  return { x: card.x + card.w * (n.x + 1) / 2, y: card.y + card.h * (n.y + 1) / 2 }
}

export function closestPort(card: Card, point: { x: number; y: number }, origin: { x: number; y: number }): PortSide {
  const cx = card.x + card.w / 2
  const cy = card.y + card.h / 2
  let x = (point.x - cx) / card.w
  let y = (point.y - cy) / card.h
  if (Math.max(Math.abs(x), Math.abs(y)) < .15) {
    x = (origin.x - cx) / card.w
    y = (origin.y - cy) / card.h
  }
  return Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'top' : 'bottom')
}

export function portPath(start: { x: number; y: number }, end: { x: number; y: number }, from: PortSide, to?: PortSide) {
  const distance = Math.min(160, Math.hypot(end.x - start.x, end.y - start.y) * .46)
  const a = normals[from]
  const b = to ? normals[to] : { x: -a.x, y: -a.y }
  return `M ${start.x} ${start.y} C ${start.x + a.x * distance} ${start.y + a.y * distance} ${end.x + b.x * distance} ${end.y + b.y * distance} ${end.x} ${end.y}`
}

export function edgePath(from: Card, to: Card, fromSide?: PortSide, toSide?: PortSide) {
  if (fromSide && toSide) {
    const start = portPoint(from, fromSide)
    const end = portPoint(to, toSide)
    return { start, end, path: portPath(start, end, fromSide, toSide) }
  }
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
