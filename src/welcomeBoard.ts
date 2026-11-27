import { artworkCard, defaultInk } from './artwork'
import { t } from './language'
import { colors, newCard, uid, type Board, type Card } from './model'

type WelcomeCard = Pick<Card, 'kind' | 'x' | 'y' | 'w' | 'h' | 'title' | 'body'> & Partial<Card>

export function createWelcomeBoard(): Board {
  const card = (value: WelcomeCard) => ({ ...newCard(value.kind, 0, 0), ...value })
  const start = card({
    kind: 'sticky', x: 0, y: 0, w: 292, h: 190, tone: 'sand',
    title: t('welcomeStartTitle'), body: t('welcomeStartBody'),
  })
  const note = card({
    kind: 'note', x: 336, y: 0, w: 324, h: 190,
    title: t('welcomeNoteTitle'), body: t('welcomeNoteBody'),
  })
  const image = card({
    kind: 'image', x: 704, y: 0, w: 290, h: 275,
    title: t('welcomeImageTitle'), body: t('welcomeImageBody'), image: import.meta.env.BASE_URL + 'architecture.webp',
  })
  const documentBody = t('welcomeDocumentBody')
  const document = card({
    kind: 'document', x: 0, y: 227, w: 292, h: 167,
    title: t('welcomeDocumentTitle'), body: documentBody,
    richText: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: documentBody }] }] },
  })
  const drawing = {
    ...artworkCard('draw', { ...defaultInk, color: '#598d80', width: 5 }, [
      { x: 363, y: 271 }, { x: 382, y: 247 }, { x: 401, y: 240 }, { x: 420, y: 254 },
      { x: 440, y: 270 }, { x: 459, y: 264 }, { x: 480, y: 240 }, { x: 505, y: 232 },
    ]),
    title: t('welcomeDrawingTitle'),
  }
  const shape = {
    ...artworkCard('shape', { ...defaultInk, shape: 'rounded', color: '#a683dc', width: 3, filled: true, fill: '#8163ac' },
      [{ x: 553, y: 221 }, { x: 644, y: 283 }]),
    title: t('welcomeShapeTitle'),
  }
  const columns = [{ id: uid(), width: 146 }, { id: uid(), width: 130 }]
  const rows = [
    [t('welcomeTableAction'), t('welcomeTableTry')],
    [t('welcomeMoveCard'), t('welcomeDrag')],
    [t('welcomeConnectCards'), 'C'],
  ].map(([action, shortcut]) => ({ id: uid(), cells: { [columns[0].id]: action, [columns[1].id]: shortcut } }))
  const table = card({
    kind: 'table', x: 336, y: 307, w: 324, h: 238,
    title: t('welcomeTableTitle'), body: '', table: { columns, rows },
  })
  const link = card({
    kind: 'link', x: 704, y: 312, w: 290, h: 171,
    title: 'Wikimedia Commons', body: t('welcomeLinkBody'), url: 'https://commons.wikimedia.org/',
  })
  const tasks = card({
    kind: 'checklist', x: 0, y: 430, w: 292, h: 182, tone: 'sage',
    title: t('welcomeTasksTitle'), body: '',
    tasks: [t('welcomeMoveCard'), t('welcomeDrawShape'), t('welcomeEditCell')].map(text => ({ id: uid(), text, done: false })),
  })
  return {
    id: uid(), name: t('welcomeBoard'), color: colors[0], updated: Date.now(), welcome: true,
    cards: [start, note, image, document, drawing, shape, table, link, tasks],
    connections: [
      { id: uid(), from: start.id, to: note.id, fromSide: 'right', toSide: 'left' },
      { id: uid(), from: note.id, to: image.id, fromSide: 'right', toSide: 'left' },
      { id: uid(), from: start.id, to: document.id, fromSide: 'bottom', toSide: 'top' },
      { id: uid(), from: document.id, to: tasks.id, fromSide: 'bottom', toSide: 'top' },
    ],
  }
}
