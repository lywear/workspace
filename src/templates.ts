import { t } from './language'
import { cloneBoardBranches } from './boardHierarchy'
import { cloneObjects } from './organization'
import { uid, type Board, type Card } from './model'

export type BoardTemplate = { id: string; name: string; board: Board; branches: Board[] }

function starter(id: string, name: string, cards: Card[]): BoardTemplate {
  return { id, name, branches: [], board: { id, name, color: '#777777', updated: 0, cards, connections: [] } }
}

export const starterTemplates = () => [
  starter('starter-moodboard', t('moodBoard'), [
    { id: 'idea', kind: 'note', x: 0, y: 0, w: 294, h: 152, title: t('direction'), body: t('describeTheMoodAndConcept') },
    { id: 'references', kind: 'column', x: 324, y: 0, w: 288, h: 82, title: t('references'), body: '' },
    { id: 'palette', kind: 'palette', x: 0, y: 177, w: 294, h: 171, title: t('mainColors'), body: '', swatches: ['#c5b5a7', '#a57d69', '#435248'] },
  ]),
  starter('starter-project', t('projectPlan'), [
    { id: 'brief', kind: 'note', x: 0, y: 0, w: 292, h: 158, title: t('goal'), body: t('writeDownTheResultYouWantToAchieve') },
    { id: 'tasks', kind: 'checklist', x: 320, y: 0, w: 295, h: 178, title: t('nextSteps'), body: '',
      tasks: [{ id: 'task', text: t('prepareMaterials'), done: false }] },
    { id: 'ideas', kind: 'column', x: 644, y: 0, w: 292, h: 82, title: t('ideasAndNotes'), body: '' },
  ]),
]

function cloneBoard(board: Board, byId: Map<string, Board>, name: string, color = board.color) {
  const all = cloneObjects(board.cards, board.connections, board.cards.map(card => card.id), 0)
  const nested = cloneBoardBranches(byId, all.cards)
  return {
    board: { id: uid(), name, color, updated: Date.now(), cards: nested.cards, connections: all.connections } satisfies Board,
    branches: nested.additions,
  }
}

export function saveTemplate(board: Board, workspace: Map<string, Board>, name: string): BoardTemplate {
  return { id: uid(), name, ...cloneBoard(board, workspace, name) }
}

export function fromTemplate(template: BoardTemplate, name: string, color: string) {
  return cloneBoard(template.board, new Map(template.branches.map(board => [board.id, board])), name, color)
}
