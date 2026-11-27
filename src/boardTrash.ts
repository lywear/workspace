import type { Board } from './model'
import { removeCards } from './organization'
import type { StudioData } from './studio'

export function moveToTrash(boards: Board[], selected: Set<string>, deletedAt: number) {
  const live = new Map(boards.filter(board => !board.trash).map(board => [board.id, board]))
  const parents = new Map<string, string>()
  for (const board of live.values()) {
    for (const card of board.cards) if (card.boardId && live.has(card.boardId)) parents.set(card.boardId, board.id)
  }
  const roots = [...selected].filter(id => {
    const visited = new Set([id])
    for (let parent = parents.get(id); parent && !visited.has(parent); parent = parents.get(parent)) {
      if (selected.has(parent)) return false
      visited.add(parent)
    }
    return live.has(id)
  })
  const groups = new Map<string, string>()
  for (const root of roots) {
    const pending = [root]
    for (const id of pending) {
      if (groups.has(id)) continue
      const board = live.get(id)
      if (!board) continue
      groups.set(id, root)
      for (const card of board.cards) if (card.boardId) pending.push(card.boardId)
    }
  }
  return {
    roots,
    boards: boards.map(board => {
      const root = groups.get(board.id)
      return root ? { ...board, trash: { root, deletedAt } } : board
    }),
    ids: groups,
  }
}

export function trashBoardIds(boards: Board[], roots: readonly string[]) {
  const selected = new Set(roots)
  return new Set(boards.filter(board => board.trash && selected.has(board.trash.root)).map(board => board.id))
}

export function withoutBoardReferences(board: Board, ids: ReadonlySet<string>) {
  if (!ids.size) return board
  const tiles = board.cards.filter(card => card.boardId && ids.has(card.boardId)).map(card => card.id)
  const releasedBoardIds = board.releasedBoardIds?.filter(id => !ids.has(id))
  if (!tiles.length && releasedBoardIds?.length === board.releasedBoardIds?.length) return board
  return { ...(tiles.length ? removeCards(board, tiles, '') : board), releasedBoardIds }
}

export function retainTrashedTiles(next: Board, previous: Board, trashed: ReadonlySet<string>) {
  if (!trashed.size) return next
  const cards = [...next.cards]
  const hidden = new Set<string>()
  previous.cards.forEach((card, index) => {
    if (!card.boardId || !trashed.has(card.boardId)) return
    hidden.add(card.id)
    const parentExists = cards.some(item => item.id === card.parentId)
    cards.splice(index, 0, parentExists || !card.parentId ? card : { ...card, parentId: undefined, order: undefined })
  })
  const released = previous.releasedBoardIds?.filter(id => trashed.has(id)) ?? []
  const releasedBoardIds = released.length ? [...new Set([...next.releasedBoardIds ?? [], ...released])] : next.releasedBoardIds
  if (!hidden.size) return released.length ? { ...next, releasedBoardIds } : next
  const cardIds = new Set(cards.map(card => card.id))
  const connections = previous.connections.filter(edge =>
    (hidden.has(edge.from) || hidden.has(edge.to)) && cardIds.has(edge.from) && cardIds.has(edge.to))
  return { ...next, cards, releasedBoardIds, connections: [...next.connections, ...connections] }
}

export function clearStudioBoardReferences(studio: StudioData, ids: ReadonlySet<string>): StudioData {
  return {
    ideas: studio.ideas.map(item => ids.has(item.boardId) ? { ...item, boardId: '' } : item),
    projects: studio.projects.map(item => ids.has(item.boardId)
      ? { ...item, boardId: '', scenes: item.scenes.map(scene => ({ ...scene, mediaId: undefined })) } : item),
  }
}
