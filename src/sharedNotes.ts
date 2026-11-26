import type { Board, Card } from './model'

export type NoteContent = Pick<Card, 'title' | 'body' | 'richText'>
export type SharedNotes = Record<string, NoteContent>
export type NoteChange = { id: string; value: NoteContent }

export function noteContent(card: Card): NoteContent {
  return { title: card.title, body: card.body, richText: card.richText }
}

export function contentMatches(a: NoteContent | undefined, b: NoteContent) {
  return a?.title === b.title && a.body === b.body && a.richText === b.richText
}

export function resolveNotes(boards: Board[], notes: SharedNotes) {
  return boards.map(board => {
    if (!board.cards.some(card => card.linkedNoteId && Object.hasOwn(notes, card.linkedNoteId))) return board
    return { ...board, cards: board.cards.map(card => card.linkedNoteId && Object.hasOwn(notes, card.linkedNoteId)
      ? { ...card, ...notes[card.linkedNoteId] } : card) }
  })
}

export function stripSharedContent(cards: Card[]) {
  return cards.map(card => card.linkedNoteId && (card.title || card.body || card.richText)
    ? { ...card, title: '', body: '', richText: undefined } : card)
}
