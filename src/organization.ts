import { remapWidget } from './widgets'
import { t } from './language'
import { bounds } from './geometry'
import { uid, type Board, type Card } from './model'

export const isContainer = (card: Card) => card.kind === 'column' || card.kind === 'section' || card.kind === 'group'

export function indexCards(cards: Card[]) {
  const byId = new Map<string, Card>()
  const children = new Map<string, Card[]>()
  for (const card of cards) {
    byId.set(card.id, card)
    if (!card.parentId) continue
    const items = children.get(card.parentId)
    if (items) items.push(card)
    else children.set(card.parentId, [card])
  }
  return { byId, children }
}

export function visibleCards(cards: Card[]) {
  if (!cards.some(card => card.kind === 'column' && card.collapsed)) return cards
  const { children } = indexCards(cards)
  const hidden = new Set<string>()
  function hide(id: string) {
    if (hidden.has(id)) return
    hidden.add(id)
    children.get(id)?.forEach(item => hide(item.id))
  }
  for (const card of cards) if (card.kind === 'column' && card.collapsed) children.get(card.id)?.forEach(child => hide(child.id))
  return cards.filter(card => !hidden.has(card.id))
}

export function rootsOf(cards: Card[], ids: readonly string[]) {
  const { byId } = indexCards(cards)
  const chosen = new Set(ids)
  return ids.filter(id => {
    let parent = byId.get(id)?.parentId
    const seen = new Set([id])
    while (parent && !seen.has(parent)) {
      if (chosen.has(parent)) return false
      seen.add(parent)
      parent = byId.get(parent)?.parentId
    }
    return byId.has(id)
  })
}

export function withDescendants(cards: Card[], roots: readonly string[]) {
  const { children } = indexCards(cards)
  const found = new Set<string>()
  function visit(id: string) {
    if (found.has(id)) return
    found.add(id)
    children.get(id)?.forEach(card => visit(card.id))
  }
  roots.forEach(visit)
  return found
}

export function columnItems(cards: Card[], id: string) {
  return cards.filter(item => item.parentId === id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
}

export function layoutCards(cards: Card[]) {
  if (!cards.some(isContainer)) return cards
  const { byId, children } = indexCards(cards)
  const setBox = (card: Card, x: number, y: number, w: number, h: number) => {
    if (card.x !== x || card.y !== y || card.w !== w || card.h !== h) byId.set(card.id, { ...card, x, y, w, h })
  }
  for (const card of cards) {
    if (card.kind !== 'column') continue
    const items = (children.get(card.id) ?? []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    let y = card.y + 54
    for (const item of items) {
      setBox(item, card.x + 12, y, card.w - 24, item.h)
      y += item.h + 12
    }
    setBox(card, card.x, card.y, card.w, card.collapsed ? 48 : Math.max(82, y - card.y))
  }
  const laidOut = new Set<string>()
  function layoutGroup(card: Card): Card {
    if (card.kind === 'group' && !laidOut.has(card.id)) {
      laidOut.add(card.id)
      const items = children.get(card.id)?.map(layoutGroup)
      if (items?.length) {
        const box = bounds(items)
        setBox(card, box.x - 12, box.y - 32, box.w + 24, box.h + 44)
      }
    }
    return byId.get(card.id)!
  }
  for (const card of cards) if (card.kind === 'group') layoutGroup(card)
  return cards.map(card => byId.get(card.id)!)
}

export type Placement = { id: string; index?: number; line?: { x: number; y: number; w: number } }

export function destination(cards: Card[], roots: Card[], moving: Set<string>, point: { x: number; y: number }): Placement | undefined {
  const inside = (card: Card) => !moving.has(card.id) && !card.collapsed && point.x >= card.x && point.x <= card.x + card.w &&
    point.y >= card.y && point.y <= card.y + card.h
  const visible = visibleCards(cards)
  const column = roots.every(item => !isContainer(item)) && visible.slice().reverse().find(item => item.kind === 'column' && inside(item))
  if (column) {
    const siblings = columnItems(cards, column.id).filter(item => !moving.has(item.id))
    const index = siblings.findIndex(item => point.y < item.y + item.h / 2)
    const slot = index < 0 ? siblings.length : index
    const y = siblings[slot]?.y ?? (siblings.length ? siblings.at(-1)!.y + siblings.at(-1)!.h + 12 : column.y + 54)
    return { id: column.id, index: slot, line: { x: column.x + 12, y: y - 6, w: column.w - 24 } }
  }
  const section = visible.slice().reverse().find(item => item.kind === 'section' && inside(item))
  return section ? { id: section.id } : undefined
}

export function placeCards(cards: Card[], roots: string[], target?: Placement) {
  const chosen = new Set(roots)
  const ranks = new Map<string, number>()
  if (target?.index !== undefined) {
    const siblings = columnItems(cards, target.id).filter(item => !chosen.has(item.id)).map(item => item.id)
    siblings.splice(target.index, 0, ...roots)
    siblings.forEach((id, rank) => ranks.set(id, rank))
  }
  return cards.map(card => chosen.has(card.id)
    ? { ...card, parentId: target?.id, order: ranks.get(card.id) }
    : ranks.has(card.id) ? { ...card, order: ranks.get(card.id) } : card)
}

export function removeCards(board: Board, ids: string[], edgeId: string) {
  const chosen = new Set(rootsOf(board.cards, ids))
  const { byId } = indexCards(board.cards)
  const released = board.cards.filter(card => chosen.has(card.id) && card.boardId).map(card => card.boardId!)
  return {
    ...board,
    cards: board.cards.filter(card => !chosen.has(card.id)).map(card => {
      let parent = card.parentId
      while (parent && chosen.has(parent)) parent = byId.get(parent)?.parentId
      return parent === card.parentId ? card : { ...card, parentId: parent, order: undefined }
    }),
    connections: board.connections.filter(line => line.id !== edgeId && !chosen.has(line.from) && !chosen.has(line.to)),
    releasedBoardIds: released.length ? [...new Set([...board.releasedBoardIds ?? [], ...released])] : board.releasedBoardIds,
  }
}

function groupableCards(board: Board, ids: string[]) {
  const chosen = new Set(rootsOf(board.cards, ids))
  const items = board.cards.filter(card => chosen.has(card.id))
  if (items.length < 2 || items.some(card => card.locked || card.parentId !== items[0].parentId)) return []
  if (board.cards.some(card => card.id === items[0].parentId && card.kind !== 'section')) return []
  return items
}

export function canGroupSelection(board: Board, ids: string[]) {
  return groupableCards(board, ids).length > 1
}

export function groupCards(board: Board, ids: string[]) {
  const items = groupableCards(board, ids)
  if (!items.length) return
  const chosen = new Set(items.map(card => card.id))
  const parentId = items[0].parentId
  const box = bounds(items)
  const group: Card = { id: uid(), kind: 'group', title: t('groupCard'), body: '', parentId, ...box }
  return { group, cards: [...board.cards.map(card => chosen.has(card.id) ? { ...card, parentId: group.id } : card), group] }
}

export function cloneObjects(cards: Card[], connections: Board['connections'], ids: string[], offset: number, yOffset = offset) {
  const roots = new Set(rootsOf(cards, ids))
  const selected = withDescendants(cards, [...roots])
  const newIds = new Map([...selected].map(id => [id, uid()]))
  return {
    cards: cards.filter(card => selected.has(card.id)).map(card => ({
      ...card, widget: remapWidget(card.widget, newIds), id: newIds.get(card.id)!, x: card.x + offset, y: card.y + yOffset, locked: false, linkedNoteId: undefined,
      parentId: card.parentId ? newIds.get(card.parentId) : undefined,
      tasks: card.tasks?.map(task => ({ ...task, id: uid() })),
    })),
    connections: connections.filter(line => selected.has(line.from) && selected.has(line.to))
      .map(line => ({ ...line, id: uid(), from: newIds.get(line.from)!, to: newIds.get(line.to)! })),
    selection: [...roots].map(id => newIds.get(id)!),
  }
}
