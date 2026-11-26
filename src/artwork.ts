import { newCard, type Card } from './model'

export type Point = { x: number; y: number }
export type ArtTool = 'draw' | 'shape' | 'line'
export type Shape = 'rectangle' | 'rounded' | 'circle' | 'ellipse' | 'triangle'
export type Ink = {
  color: string; width: number; fill: string; filled: boolean
  dashed: boolean; arrows: 'none' | 'end' | 'start' | 'both'
}
export type ArtSettings = Ink & { brush: 'brush' | 'marker' | 'eraser'; shape: Shape }
export type Artwork = Ink & { mode: 'brush' | 'marker' | 'shape' | 'line'; shape: Shape; points: Point[] }

export const defaultInk: ArtSettings = {
  color: '#dedede', width: 3, fill: '#676767', filled: false,
  dashed: false, arrows: 'none', brush: 'brush', shape: 'rectangle',
}
export function isArtTool(tool: string): tool is ArtTool {
  return tool === 'draw' || tool === 'shape' || tool === 'line'
}

export function artworkCard(tool: ArtTool, ink: ArtSettings, points: Point[], preview = false): Card {
  const mode = tool === 'draw' ? (ink.brush === 'marker' ? 'marker' : 'brush') : tool
  const first = points[0]
  let last = points.at(-1)!
  if (tool === 'shape' && ink.shape === 'circle') {
    const d = Math.max(Math.abs(last.x - first.x), Math.abs(last.y - first.y))
    last = { x: first.x + (last.x < first.x ? -d : d), y: first.y + (last.y < first.y ? -d : d) }
  }
  const samples = tool === 'draw' ? points : [first, last]
  const pad = mode === 'shape' ? 0 : Math.max(4, ink.width)
  let left = first.x
  let right = first.x
  let top = first.y
  let bottom = first.y
  for (const point of samples) {
    left = Math.min(left, point.x)
    right = Math.max(right, point.x)
    top = Math.min(top, point.y)
    bottom = Math.max(bottom, point.y)
  }
  const x = left - pad
  const y = top - pad
  const w = Math.max(2, right - left + pad * 2)
  const h = Math.max(2, bottom - top + pad * 2)
  const kind = tool === 'draw' ? 'drawing' : tool
  const art: Artwork = { ...ink, mode, points: samples.map(point => ({ x: (point.x - x) / w, y: (point.y - y) / h })) }
  return { ...(preview ? { kind, id: 'preview', title: '', body: '' } : newCard(kind, 0, 0)), art, x, y, w, h }
}

export function graphic(card: Card) {
  const art = card.art!
  const w = card.w
  const h = card.h
  const inset = Math.min(art.width / 2, w / 3, h / 3)
  const left = inset
  const top = inset
  const right = w - inset
  const bottom = h - inset
  const arrow = (head: Point, tail: Point) => {
    const angle = Math.atan2(head.y - tail.y, head.x - tail.x)
    const length = Math.min(Math.hypot(head.x - tail.x, head.y - tail.y) * .44, Math.max(9, art.width * 3))
    const tip = (bend: number) => `${head.x - length * Math.cos(angle + bend)} ${head.y - length * Math.sin(angle + bend)}`
    return `M ${tip(.48)} L ${head.x} ${head.y} L ${tip(-.48)}`
  }

  if (art.mode !== 'shape') {
    const points = art.points.map(point => ({ x: point.x * w, y: point.y * h }))
    const path = points.map(({ x, y }, index) => `${index ? 'L' : 'M'} ${x} ${y}`).join(' ')
    const dot = points.length < 2 || points.every(p => p.x === points[0].x && p.y === points[0].y)
    const arrows = art.mode === 'line' ? [
      art.arrows === 'end' || art.arrows === 'both' ? arrow(points[1], points[0]) : '',
      art.arrows === 'start' || art.arrows === 'both' ? arrow(points[0], points[1]) : '',
    ].join(' ') : ''
    return { path: dot ? `${path} l .01 0` : path, arrows, fill: 'none' }
  }

  let path: string
  if (art.shape === 'circle' || art.shape === 'ellipse') {
    const rx = art.shape === 'circle' ? Math.min(right - left, bottom - top) / 2 : (right - left) / 2
    const ry = art.shape === 'circle' ? rx : (bottom - top) / 2
    path = `M ${w / 2 - rx} ${h / 2} A ${rx} ${ry} 0 1 0 ${w / 2 + rx} ${h / 2} A ${rx} ${ry} 0 1 0 ${w / 2 - rx} ${h / 2} Z`
  } else if (art.shape === 'triangle') path = `M ${w / 2} ${top} L ${right} ${bottom} H ${left} Z`
  else if (art.shape === 'rounded') {
    const r = Math.min(20, (right - left) / 2, (bottom - top) / 2)
    path = `M ${left + r} ${top} H ${right - r} Q ${right} ${top} ${right} ${top + r} V ${bottom - r}
      Q ${right} ${bottom} ${right - r} ${bottom} H ${left + r} Q ${left} ${bottom} ${left} ${bottom - r}
      V ${top + r} Q ${left} ${top} ${left + r} ${top} Z`
  } else path = `M ${left} ${top} H ${right} V ${bottom} H ${left} Z`
  return { path, arrows: '', fill: art.filled ? art.fill : 'none' }
}

export function inkHit(card: Card, point: Point, radius: number) {
  const art = card.art
  if (!art || card.locked || card.kind !== 'drawing') return false
  const range = radius + art.width / 2
  if (point.x < card.x - range || point.y < card.y - range ||
    point.x > card.x + card.w + range || point.y > card.y + card.h + range) return false
  const x = point.x - card.x
  const y = point.y - card.y
  let a = art.points[0]
  for (const b of art.points) {
    const ax = a.x * card.w
    const ay = a.y * card.h
    const dx = (b.x - a.x) * card.w
    const dy = (b.y - a.y) * card.h
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    if (Math.hypot(x - ax - dx * t, y - ay - dy * t) <= range) return true
    a = b
  }
  return false
}
