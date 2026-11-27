import { t } from './language'
import { bounds } from './geometry'
import { indexCards, rootsOf } from './organization'
import type { Card } from './model'

type Point = { x: number; y: number }
type Axis = 'x' | 'y'
type Box = { x: number; y: number; w: number; h: number }
export type Layout = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'across' | 'down'
export const layouts = () => [
  { value: 'left', label: t('alignLeft') }, { value: 'center', label: t('centerHorizontally') }, { value: 'right', label: t('alignRight') },
  { value: 'top', label: t('alignTop') }, { value: 'middle', label: t('centerVertically') }, { value: 'bottom', label: t('alignBottom') },
  { value: 'across', label: t('distributeHorizontally') }, { value: 'down', label: t('distributeVertically') },
] as const

export function layoutItems(cards: Card[], selected: string[]) {
  const { byId } = indexCards(cards)
  return rootsOf(cards, selected).map(id => byId.get(id)!).filter(card => !card.locked && (!card.parentId || byId.get(card.parentId)?.kind !== 'column'))
}

export function alignCards(cards: Card[], items: Card[], layout: Layout) {
  if (items.length < 2 || ((layout === 'across' || layout === 'down') && items.length < 3)) return cards
  const box = bounds(items)
  const horizontal = ['left', 'center', 'right', 'across'].includes(layout)
  const axis: Axis = horizontal ? 'x' : 'y'
  const extent = horizontal ? 'w' : 'h'
  const proportion = layout === 'center' || layout === 'middle' ? .5 : layout === 'right' || layout === 'bottom' ? 1 : 0
  const even = layout === 'across' || layout === 'down'
  const ordered = even ? [...items].sort((a, b) => a[axis] - b[axis]) : items
  const interval = Math.max(0, (box[extent] - items.reduce((total, card) => total + card[extent], 0)) / (items.length - 1))
  const offsets = new Map<string, number>()
  let cursor = box[axis]
  for (const card of ordered) {
    offsets.set(card.id, (even ? cursor : box[axis] + (box[extent] - card[extent]) * proportion) - card[axis])
    cursor += card[extent] + interval
  }
  const { byId } = indexCards(cards)
  let changed = false
  const moved = cards.map(card => {
    let id: string | undefined = card.id
    const visited = new Set<string>()
    while (id && !offsets.has(id) && !visited.has(id)) {
      visited.add(id)
      id = byId.get(id)?.parentId
    }
    const delta = id ? offsets.get(id) : undefined
    if (!delta) return card
    changed = true
    return { ...card, [axis]: card[axis] + delta }
  })
  return changed ? moved : cards
}

type Candidate = { position: number; box: Box }
export type Guide = { axis: Axis; position: number; start: number; end: number }
export function guideTargets(cards: Card[], moving: Set<string>) {
  const targets: Record<Axis, Candidate[]> = { x: [], y: [] }
  for (const box of cards) {
    if (moving.has(box.id) || box.kind === 'section' || box.kind === 'group') continue
    for (const offset of [0, .5, 1]) {
      targets.x.push({ position: box.x + box.w * offset, box })
      targets.y.push({ position: box.y + box.h * offset, box })
    }
  }
  targets.x.sort((a, b) => a.position - b.position)
  targets.y.sort((a, b) => a.position - b.position)
  return targets
}

function lowerBound(targets: Candidate[], position: number) {
  let low = 0
  let high = targets.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (targets[middle].position < position) low = middle + 1
    else high = middle
  }
  return low
}

export function snappedMovement(box: Box, targets: ReturnType<typeof guideTargets>, delta: Point, threshold: number) {
  const guides: Guide[] = []
  const movement = { ...delta }
  for (const axis of ['x', 'y'] as const) {
    const extent = axis === 'x' ? 'w' : 'h'
    const other = axis === 'x' ? 'y' : 'x'
    const otherSize = axis === 'x' ? 'h' : 'w'
    const crossStart = box[other] + delta[other]
    const crossEnd = crossStart + box[otherSize]
    let best: Candidate | undefined
    let distance = threshold
    let correction = 0
    for (const offset of [0, .5, 1]) {
      const origin = box[axis] + box[extent] * offset + delta[axis]
      const candidates = targets[axis]
      for (let i = lowerBound(candidates, origin - distance); i < candidates.length; i++) {
        const candidate = candidates[i]
        if (candidate.position > origin + distance) break
        const diff = candidate.position - origin
        if (Math.abs(diff) >= distance || candidate.box[other] > crossEnd + 35 * threshold ||
          candidate.box[other] + candidate.box[otherSize] < crossStart - 35 * threshold) continue
        distance = Math.abs(diff)
        correction = diff
        best = candidate
      }
    }
    if (best) {
      movement[axis] += correction
      guides.push({ axis, position: best.position, start: Math.min(crossStart, best.box[other]), end: Math.max(crossEnd, best.box[other] + best.box[otherSize]) })
    }
  }
  return { movement, guides }
}
