import { cloneObjects } from './organization'
import { uid, type Board } from './model'

export function boardParents(boards: Board[]) {
  const parents = new Map<string, Board>()
  for (const board of boards) for (const card of board.cards) {
    if (card.boardId && !parents.has(card.boardId)) parents.set(card.boardId, board)
  }
  return parents
}

export function rootBoards(boards: Board[], parents: Map<string, Board>) {
  const released = new Set(boards.flatMap(board => board.releasedBoardIds ?? []))
  return boards.filter(board => !parents.has(board.id) && (!board.nested || board.nestedModified || released.has(board.id)))
}

export function ancestorsOf(id: string, parents: Map<string, Board>) {
  const chain: Board[] = []
  const seen = new Set([id])
  for (let parent = parents.get(id); parent && !seen.has(parent.id); parent = parents.get(parent.id)) {
    seen.add(parent.id)
    chain.unshift(parent)
  }
  return chain
}

export function cloneBoardBranches(boards: Map<string, Board>, cards: Board['cards']) {
  const additions: Board[] = []
  function clone(id: string, trail: Set<string>): string {
    const source = boards.get(id)
    const copy = uid()
    if (!source || trail.has(id)) return copy
    const branch = new Set(trail).add(id)
    const objects = cloneObjects(source.cards, source.connections, source.cards.map(card => card.id), 0)
    additions.push({
      id: copy, name: source.name, color: source.color, updated: Date.now(), nested: true,
      cards: objects.cards.map(card => card.boardId ? { ...card, boardId: clone(card.boardId, branch) } : card),
      connections: objects.connections,
    })
    return copy
  }
  return {
    cards: cards.map(card => card.boardId ? { ...card, boardId: clone(card.boardId, new Set()) } : card),
    additions,
  }
}
