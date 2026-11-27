import { remapWidget } from './widgets'
import type { Board, Card, Connection } from './model'
import { uid } from './model'
import { bounds } from './geometry'
import { isContainer, removeCards, rootsOf } from './organization'

export type TransferMode = 'copy' | 'move'
export type TransferPatch = { boardId: string; cards: Card[]; connections: Connection[]; remove: boolean }

export function transferableCards(board: Board, ids: string[]) {
  const roots = new Set(rootsOf(board.cards, ids))
  return board.cards.filter(card => roots.has(card.id) && !card.boardId && !isContainer(card))
}

export function prepareTransfer(origin: Board, target: Board, cards: Card[], mode: TransferMode, point: { x: number; y: number }) {
  const box = bounds(cards)
  const dx = point.x - box.x - box.w / 2
  const dy = point.y - box.y - box.h / 2
  const occupiedCards = new Set(target.cards.map(card => card.id))
  const occupiedEdges = new Set(target.connections.map(edge => edge.id))
  const ids = new Map(cards.map(card => [card.id, mode === 'copy' || occupiedCards.has(card.id) ? uid() : card.id]))
  const placed = cards.map(card => ({
    ...card, widget: remapWidget(card.widget, ids, false), id: ids.get(card.id)!, x: card.x + dx, y: card.y + dy, parentId: undefined, order: undefined,
    ...(mode === 'copy' ? { locked: false, linkedNoteId: undefined, tasks: card.tasks?.map(task => ({ ...task, id: uid() })) } : {}),
  }))
  const connections = origin.connections.filter(edge => ids.has(edge.from) && ids.has(edge.to)).map(edge => ({
    ...edge, id: mode === 'copy' || occupiedEdges.has(edge.id) ? uid() : edge.id, from: ids.get(edge.from)!, to: ids.get(edge.to)!,
  }))
  return { boardId: target.id, cards: placed, connections, remove: false }
}

export function applyTransfer(board: Board, patch: TransferPatch): Board {
  if (patch.remove) return { ...removeCards(board, patch.cards.map(card => card.id), ''), updated: Date.now() }
  const existing = new Set(board.cards.map(card => card.id))
  const edges = new Set(board.connections.map(edge => edge.id))
  return { ...board, updated: Date.now(), nestedModified: board.nested || board.nestedModified,
    cards: [...board.cards, ...patch.cards.filter(card => !existing.has(card.id))],
    connections: [...board.connections, ...patch.connections.filter(edge => !edges.has(edge.id))] }
}
