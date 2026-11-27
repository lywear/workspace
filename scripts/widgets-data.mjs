import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  cacheDir: 'work/widgets-test-cache',
  optimizeDeps: { noDiscovery: true, entries: [] },
})
try {
  const { newCard } = await server.ssrLoadModule('/src/model.ts')
  const {
    widgetKinds,
    progressValues,
    analyticsValues,
    remapWidget,
    focusElapsed,
  } = await server.ssrLoadModule('/src/widgets.ts')
  const { widgetSchema } = await server.ssrLoadModule('/src/widgetSchema.ts')
  const { cloneObjects, groupCards, removeCards } = await server.ssrLoadModule(
    '/src/organization.ts',
  )
  const { prepareTransfer } = await server.ssrLoadModule(
    '/src/boardTransfer.ts',
  )
  const { saveTemplate, fromTemplate } =
    await server.ssrLoadModule('/src/templates.ts')
  const { mergeBackup } = await server.ssrLoadModule('/src/workspaceBackup.ts')
  const { backupManifest } = await server.ssrLoadModule('/src/backupSchema.ts')
  const { shiftDate, dayDiff, occurs, habitStreak } =
    await server.ssrLoadModule('/src/widgetDates.ts')
  assert.equal(shiftDate('2024-02-28', 1), '2024-02-29')
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01')
  assert.equal(dayDiff('2024-03-01', '2024-02-28'), 2)
  const recurring = {
    id: 'event',
    title: 'Recurring',
    date: '2026-01-31',
    recurrence: 'monthly',
    done: false,
    deadline: true,
  }
  assert.equal(occurs(recurring, '2026-02-28'), false)
  assert.equal(occurs(recurring, '2026-03-31'), true)
  assert.equal(
    occurs({ ...recurring, recurrence: 'weekly' }, '2026-02-07'),
    true,
  )
  assert.equal(
    occurs({ ...recurring, recurrence: 'daily' }, '2026-01-30'),
    false,
  )
  assert.equal(
    habitStreak(
      ['2026-11-25', '2026-11-26'],
      { schedule: 'daily', days: [] },
      '2026-11-27',
    ),
    2,
  )
  assert.equal(
    habitStreak(['2026-11-25'], { schedule: 'daily', days: [] }, '2026-11-27'),
    0,
  )
  assert.equal(
    habitStreak(
      ['2026-11-20', '2026-11-27'],
      { schedule: 'weekly', days: [5] },
      '2026-11-27',
    ),
    2,
  )
  assert.equal(
    habitStreak(['2026-11-27'], { schedule: 'weekly', days: [] }, '2026-11-27'),
    0,
  )
  const timer = {
    ...newCard('focus', 0, 0).widget,
    elapsed: 5,
    startedAt: 1000,
  }
  assert.equal(focusElapsed(timer, 3500), 7.5)
  assert.equal(focusElapsed({ ...timer, startedAt: undefined }, 999999), 5)
  assert.equal(focusElapsed(timer, 0), 5)
  const badDate = { ...newCard('planner', 0, 0).widget, date: '2026-02-30' }
  assert.equal(widgetSchema.safeParse(badDate).success, false)
  const cards = widgetKinds.map((kind) => newCard(kind, 200, 200))
  for (const card of cards)
    assert.equal(widgetSchema.safeParse(card.widget).success, true)
  const checklist = {
    ...newCard('checklist', 100, 100),
    tasks: [
      { id: 'a', text: 'A', done: true },
      { id: 'b', text: 'B', done: false },
    ],
  }
  const progress = cards[0]
  progress.widget.sourceId = checklist.id
  assert.deepEqual(progressValues(progress.widget, [checklist]), {
    current: 1,
    target: 2,
    missing: false,
  })
  assert.equal(progressValues(progress.widget, []).missing, true)
  const table = newCard('table', 0, 0)
  const [label, value] = table.table.columns
  table.table.rows = [
    { id: 'row', cells: { [label.id]: 'Revenue', [value.id]: '12.5' } },
    { id: 'bad', cells: { [label.id]: 'Empty', [value.id]: '' } },
  ]
  const analytics = cards[3]
  analytics.widget.sourceId = table.id
  assert.deepEqual(analyticsValues(analytics.widget, [table]).dataset, [
    { id: 'row', label: 'Revenue', value: 12.5 },
  ])
  assert.equal(analyticsValues(analytics.widget, []).missing, true)
  const board = {
    id: 'board',
    name: 'Widgets',
    color: '#777',
    updated: 0,
    cards: [...cards, checklist, table],
    connections: [{ id: 'edge', from: progress.id, to: checklist.id }],
  }
  const cloned = cloneObjects(
    board.cards,
    board.connections,
    board.cards.map((card) => card.id),
    20,
  )
  const clonedProgress = cloned.cards.find((card) => card.kind === 'progress')
  const clonedChecklist = cloned.cards.find((card) => card.kind === 'checklist')
  assert.notEqual(clonedProgress.id, progress.id)
  assert.equal(clonedProgress.widget.sourceId, clonedChecklist.id)
  assert.notEqual(clonedProgress.widget, progress.widget)
  clonedProgress.widget.current = 10
  assert.equal(progress.widget.current, 0)
  assert.equal(cloned.connections[0].to, clonedChecklist.id)
  const single = cloneObjects(board.cards, [], [progress.id], 20)
  assert.equal(single.cards[0].widget.sourceId, checklist.id)
  const transfer = prepareTransfer(
    board,
    { ...board, id: 'other', cards: [], connections: [] },
    [progress],
    'copy',
    { x: 0, y: 0 },
  )
  assert.equal(transfer.cards[0].widget.sourceId, undefined)
  const together = prepareTransfer(
    board,
    { ...board, id: 'other', cards: [], connections: [] },
    [progress, checklist],
    'copy',
    { x: 0, y: 0 },
  )
  assert.equal(together.cards[0].widget.sourceId, together.cards[1].id)
  const grouped = groupCards(board, [progress.id, checklist.id])
  assert(grouped)
  const groupClone = cloneObjects(grouped.cards, [], [grouped.group.id], 20)
  assert.equal(groupClone.cards.length, 3)
  assert.equal(
    groupClone.cards.find((card) => card.kind === 'progress').widget.sourceId,
    groupClone.cards.find((card) => card.kind === 'checklist').id,
  )
  const removed = removeCards(board, [checklist.id], '')
  assert.equal(progressValues(progress.widget, removed.cards).missing, true)
  const template = saveTemplate(board, new Map(), 'Widget template')
  const instantiated = fromTemplate(template, 'Copy', '#aaa')
  assert.equal(
    instantiated.board.cards.find((card) => card.kind === 'progress').widget
      .sourceId,
    instantiated.board.cards.find((card) => card.kind === 'checklist').id,
  )
  const manifest = {
    format: 'workspace-backup',
    version: 2,
    workspace: { active: board.id, boards: [board] },
    media: [],
    cameras: [],
    preferences: { dock: 'left', snap: true },
  }
  assert.equal(backupManifest.parse(manifest).preferences.dock, 'right')
  const invalid = structuredClone(manifest)
  invalid.workspace.boards[0].cards[0].widget.target = 0
  assert.equal(backupManifest.safeParse(invalid).success, false)
  const wrong = structuredClone(manifest)
  wrong.workspace.boards[0].cards[0].widget = cards[1].widget
  assert.equal(backupManifest.safeParse(wrong).success, false)
  const legacy = {
    ...manifest,
    version: 1,
    workspace: {
      active: 'old',
      boards: [{ ...board, id: 'old', cards: [checklist], connections: [] }],
    },
  }
  assert(backupManifest.safeParse(legacy).success)
  const restored = mergeBackup(
    { boards: [board], active: board.id },
    {
      workspace: manifest.workspace,
      cameras: new Map(),
      preferences: { dock: 'right', snap: true },
    },
  )
  const imported = restored.workspace.boards[1]
  assert.notEqual(imported.id, board.id)
  assert.notEqual(imported.cards[0].id, progress.id)
  assert.equal(
    imported.cards[0].widget.sourceId,
    imported.cards.find((card) => card.kind === 'checklist').id,
  )
  assert.equal(imported.connections[0].from, imported.cards[0].id)
  assert.equal(
    remapWidget(progress.widget, new Map(), false).sourceId,
    undefined,
  )
  console.log(
    'Widget data: defaults, validation, bindings, missing sources, duplication, containers, transfer, templates, legacy archives and restore passed',
  )
} finally {
  await server.close()
}
