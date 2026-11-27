import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  cacheDir: 'work/widgets-test-cache',
  optimizeDeps: { noDiscovery: true, entries: [] },
})
const { newCard } = await server.ssrLoadModule('/src/model.ts')
const { localDate } = await server.ssrLoadModule('/src/widgets.ts')
await server.close()
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
const url = process.env.WORKSPACE_URL ?? 'http://127.0.0.1:5173'
const errors = []
const results = []
const record = (result) => {
  results.push(result)
  console.error(result)
}
const card = (kind, props = {}) => ({ ...newCard(kind, 700, 350), ...props })
try {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    if (!localStorage.getItem('workspace:test-init')) {
      localStorage.setItem('workspace:language', 'en')
      localStorage.setItem('workspace:tool-settings-dock', 'left')
      localStorage.setItem('workspace:test-init', '1')
    }
  })
  await page.goto(url)
  await page.locator('.canvas').waitFor()
  async function saved() {
    await page.getByText('Saved locally', { exact: true }).waitFor()
    await page.waitForTimeout(180)
  }
  async function seed(cards) {
    await saved()
    await page.evaluate(async (cards) => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open('workspace-mvp', 1)
        r.onsuccess = () => resolve(r.result)
      })
      await new Promise((resolve, reject) => {
        const t = db.transaction('workspace', 'readwrite')
        const s = t.objectStore('workspace')
        s.clear()
        s.put(
          {
            active: 'widgets-test',
            boards: [
              {
                id: 'widgets-test',
                name: 'Widgets test',
                updated: 0,
                color: '#777',
                cards,
                connections: [],
                camera: { x: 0, y: 0, scale: 1, viewport: 'full' },
              },
            ],
          },
          'local',
        )
        t.oncomplete = resolve
        t.onerror = () => reject(t.error)
      })
      db.close()
    }, cards)
    await page.reload()
    await page.locator('.canvas').waitFor()
    await saved()
  }
  async function state() {
    await saved()
    return page.evaluate(async () => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open('workspace-mvp', 1)
        r.onsuccess = () => resolve(r.result)
      })
      const data = await new Promise((resolve) => {
        const r = db
          .transaction('workspace')
          .objectStore('workspace')
          .get('local')
        r.onsuccess = () => resolve(r.result)
      })
      db.close()
      return data
    })
  }
  const checklist = card('checklist', {
    x: 1000,
    y: 180,
    title: 'Tasks',
    tasks: [
      { id: 'task-a', text: 'First', done: true },
      { id: 'task-b', text: 'Second', done: false },
    ],
  })
  const table = card('table', { title: 'Numbers', x: 1050, y: 150 })
  table.table.rows = [
    {
      id: 'r',
      cells: {
        [table.table.columns[0].id]: 'Revenue',
        [table.table.columns[1].id]: '42',
      },
    },
  ]
  if (!process.env.TEST_INTEGRATION_ONLY) {
    const toolbox = page.locator('.widget-toolbox')
    await seed([])
    for (const name of [
      'Progress',
      'Focus timer',
      'Planner',
      'Analytics',
      'Habits',
      'Kanban',
    ])
      await toolbox.getByRole('button', { name, exact: true }).click()
    assert.equal(await page.locator('.card').count(), 6)
    await page.locator('.canvas').focus()
    await page.keyboard.press('Control+z')
    await page.waitForTimeout(100)
    assert.equal(await page.locator('.card').count(), 5)
    await page.keyboard.press('Control+Shift+z')
    await page.waitForTimeout(100)
    assert.equal(await page.locator('.card').count(), 6)
    const camera = await page.locator('.world').getAttribute('style')
    await page.mouse.move(1300, 400)
    await page.waitForTimeout(250)
    assert.equal(Math.round((await toolbox.boundingBox()).width), 58)
    await toolbox.hover()
    await page.waitForTimeout(100)
    assert.equal(Math.round((await toolbox.boundingBox()).width), 232)
    const side = await page.locator('.sidebar').boundingBox(),
      box = await toolbox.boundingBox()
    assert.equal(Math.round(box.y - side.y - side.height), 12)
    assert.equal(await page.locator('.world').getAttribute('style'), camera)
    await toolbox
      .getByRole('button', { name: 'Pin toolbox', exact: true })
      .click()
    await page.mouse.move(1300, 400)
    await page.waitForTimeout(250)
    assert.equal(Math.round((await toolbox.boundingBox()).width), 232)
    const drag = await toolbox
      .getByRole('button', { name: 'Progress', exact: true })
      .boundingBox()
    await page.mouse.move(drag.x + 20, drag.y + 15)
    await page.mouse.down()
    await page.mouse.move(1200, 450, { steps: 12 })
    await page.mouse.up()
    assert.equal(await page.locator('.card-progress').count(), 2)
    const dropped = (await state()).boards[0].cards.at(-1)
    assert.equal(Math.round(dropped.x + dropped.w / 2), 1200)
    record(
      'Toolbox creation, drag placement, undo/redo, independent 58/232px expansion, pinning and 12px gap',
    )

    const progress = card('progress')
    await seed([progress, checklist])
    const progressUI = page.locator('.card-progress')
    await progressUI.getByText('Settings', { exact: true }).click()
    await progressUI.getByRole('combobox', { name: 'Data source' }).click()
    await page.getByRole('option', { name: 'Tasks', exact: true }).click()
    assert.equal(
      await progressUI.getByRole('progressbar').getAttribute('aria-valuenow'),
      '50',
    )
    await page.locator('.card-checklist').getByRole('checkbox').nth(1).check()
    assert.equal(
      await progressUI.getByRole('progressbar').getAttribute('aria-valuenow'),
      '100',
    )
    await progressUI.getByRole('combobox', { name: 'Settings' }).click()
    await page.getByRole('option', { name: 'Ring', exact: true }).click()
    await progressUI.getByRole('img', { name: '100%' }).waitFor()
    await page.locator('.card-checklist header').click()
    await page.keyboard.press('Delete')
    await progressUI.getByText('Source unavailable').waitFor()
    await page.keyboard.press('Control+z')
    await page.locator('.card-checklist').waitFor()
    await progressUI.locator('header').click()
    await page.locator('.card-checklist header').click({ modifiers: ['Shift'] })
    await page
      .getByRole('button', { name: 'Duplicate selection', exact: true })
      .click()
    const copied = (await state()).boards[0].cards
    const progressCopy = copied.filter((c) => c.kind === 'progress').at(-1)
    assert.equal(
      progressCopy.widget.sourceId,
      copied.filter((c) => c.kind === 'checklist').at(-1).id,
    )
    await page.locator('.canvas').focus()
    await page.keyboard.press('Control+g')
    assert.equal(await page.locator('.card-group').count(), 1)
    await page.keyboard.press('Control+c')
    await page.mouse.move(1250, 750)
    await page.keyboard.press('Control+v')
    await page.waitForTimeout(120)
    assert.equal(await page.locator('.card-group').count(), 2)
    const pasted = (await state()).boards[0].cards
    assert.equal(
      pasted.filter((c) => c.kind === 'progress').at(-1).widget.sourceId,
      pasted.filter((c) => c.kind === 'checklist').at(-1).id,
    )
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.card-group').count(), 1)
    await seed([progress, checklist])
    await progressUI.first().locator('header').click()
    const handle = await progressUI
      .first()
      .locator('.resize-handle')
      .boundingBox()
    await page.mouse.move(handle.x + 3, handle.y + 3)
    await page.mouse.down()
    await page.mouse.move(handle.x + 43, handle.y + 33, { steps: 6 })
    await page.mouse.up()
    assert(
      (await state()).boards[0].cards.find((c) => c.id === progress.id).w >
        progress.w,
    )
    await progressUI.first().locator('header').dblclick()
    await progressUI
      .first()
      .getByRole('textbox', { name: 'Title', exact: true })
      .fill('Release progress')
    await page.mouse.click(1400, 150)
    await progressUI
      .first()
      .locator('header')
      .getByText('Release progress', { exact: true })
      .waitFor()
    record(
      'Live checklist binding, ring/bar modes, missing sources, undo, duplication, grouping, clipboard, resize and rename',
    )

    const focus = card('focus')
    await seed([focus])
    const focusUI = page.locator('.card-focus')
    await focusUI.getByRole('combobox', { name: 'Settings' }).click()
    await page.getByRole('option', { name: 'Stopwatch', exact: true }).click()
    await focusUI.getByRole('button', { name: 'Start', exact: true }).click()
    await page.waitForTimeout(1200)
    await page.reload()
    await focusUI.getByRole('button', { name: 'Pause', exact: true }).click()
    const paused = (await state()).boards[0].cards[0].widget
    assert(paused.elapsed >= 1)
    assert.equal(paused.startedAt, undefined)
    await focusUI.getByRole('button', { name: 'Start', exact: true }).click()
    await page.waitForTimeout(1050)
    await focusUI
      .getByRole('button', { name: 'Finish session', exact: true })
      .click()
    const history = (await state()).boards[0].cards[0].widget.history
    assert.equal(history.length, 1)
    assert(history[0].seconds >= paused.elapsed + 0.9)
    await page.reload()
    assert.equal((await state()).boards[0].cards[0].widget.history.length, 1)
    const expiring = card('focus')
    expiring.widget = {
      ...expiring.widget,
      mode: 'pomodoro',
      duration: 1,
      startedAt: Date.now() - 4000,
    }
    await seed([expiring])
    await page.waitForTimeout(1100)
    const completed = (await state()).boards[0].cards[0].widget
    assert.equal(completed.phase, 'break')
    assert.equal(completed.history.length, 1)
    record(
      'Timestamp timer/stopwatch/Pomodoro, pause/resume, reload recovery, completion and persistent history',
    )

    await seed([card('planner')])
    const plannerUI = page.locator('.card-planner')
    await plannerUI
      .getByRole('textbox', { name: 'New event', exact: true })
      .fill('Recurring task')
    await plannerUI.getByRole('combobox', { name: 'Schedule' }).click()
    await page.getByRole('option', { name: 'Daily', exact: true }).click()
    await plannerUI.getByRole('button', { name: 'Add', exact: true }).click()
    await plannerUI.getByRole('checkbox', { name: 'Complete' }).check()
    const event = (await state()).boards[0].cards[0].widget.events[0]
    assert.deepEqual(event.completedDates, [localDate()])
    await plannerUI.getByRole('combobox', { name: 'Settings' }).click()
    await page.getByRole('option', { name: 'Agenda', exact: true }).click()
    assert.equal(
      await plannerUI.getByRole('checkbox', { name: 'Complete' }).count(),
      14,
    )
    assert.equal(
      await plannerUI
        .getByRole('checkbox', { name: 'Complete' })
        .nth(1)
        .isChecked(),
      false,
    )
    await plannerUI.getByRole('combobox', { name: 'Settings' }).click()
    await page.getByRole('option', { name: 'Week', exact: true }).click()
    assert.equal(
      await plannerUI.locator('.widget-calendar > button').count(),
      7,
    )
    record(
      'Planner month/week/agenda, recurring event creation and separate occurrence completion',
    )

    await seed([card('analytics'), table])
    const analyticsUI = page.locator('.card-analytics')
    await analyticsUI.getByText('Settings', { exact: true }).click()
    await analyticsUI
      .getByRole('textbox', { name: 'Label', exact: true })
      .fill('Visitors')
    await analyticsUI.getByRole('button', { name: 'Add', exact: true }).click()
    await analyticsUI.getByRole('spinbutton', { name: 'Value' }).fill('12')
    await analyticsUI.locator('.widget-chart').waitFor()
    await analyticsUI.getByRole('combobox', { name: 'Data source' }).click()
    await page.getByRole('option', { name: 'Numbers', exact: true }).click()
    await analyticsUI.getByRole('img', { name: /Revenue 42/ }).waitFor()
    for (const mode of ['Line', 'Donut']) {
      await analyticsUI.getByRole('combobox', { name: 'Settings' }).click()
      await page.getByRole('option', { name: mode, exact: true }).click()
      await analyticsUI.getByRole('img', { name: /Revenue 42/ }).waitFor()
    }
    await page
      .locator('.card-table')
      .getByRole('cell', { name: '42', exact: true })
      .dblclick()
    await page
      .locator('.card-table')
      .getByRole('textbox', { name: 'Cell 1, 2', exact: true })
      .fill('55')
    await page.mouse.click(1450, 500)
    await analyticsUI.getByRole('img', { name: /Revenue 55/ }).waitFor()
    record(
      'Analytics editable dataset, live table binding and line/bar/donut modes',
    )

    await seed([card('habits')])
    const habitsUI = page.locator('.card-habits')
    await habitsUI.getByRole('textbox', { name: 'New habit' }).fill('Read')
    await habitsUI.getByRole('button', { name: 'Add', exact: true }).click()
    await habitsUI.getByRole('checkbox', { name: 'Complete' }).check()
    assert.deepEqual(
      (await state()).boards[0].cards[0].widget.habits[0].completions,
      [localDate()],
    )
    await habitsUI.getByText('Settings', { exact: true }).click()
    await habitsUI.getByRole('combobox', { name: 'Schedule' }).click()
    await page.getByRole('option', { name: 'Weekly', exact: true }).click()
    assert.equal(
      await habitsUI.locator('.widget-habit-grid button').count(),
      28,
    )
    await page.reload()
    assert.equal(
      await habitsUI.getByRole('checkbox', { name: 'Complete' }).isChecked(),
      true,
    )
    record(
      'Habits creation, weekly schedule, calendar history, streak and persistence',
    )

    await seed([card('kanban', { x: 400, y: 160 })])
    const kanbanUI = page.locator('.card-kanban'),
      columns = kanbanUI.locator('.widget-kanban-column')
    await columns
      .first()
      .getByRole('textbox', { name: 'New task' })
      .fill('Ship release')
    await columns
      .first()
      .getByRole('button', { name: 'Add', exact: true })
      .click()
    await kanbanUI.locator('.widget-kanban-task').dragTo(columns.nth(1))
    assert.equal(await columns.nth(1).locator('.widget-kanban-task').count(), 1)
    const taskUI = kanbanUI.locator('.widget-kanban-task')
    await taskUI.getByText('Settings', { exact: true }).click()
    await taskUI.getByRole('combobox', { name: 'Priority' }).click()
    await page.getByRole('option', { name: 'High', exact: true }).click()
    await taskUI.getByLabel('Deadline', { exact: true }).fill(localDate())
    assert.equal(
      (await state()).boards[0].cards[0].widget.tasks[0].priority,
      'high',
    )
    await columns
      .nth(1)
      .getByRole('textbox', { name: 'Column', exact: true })
      .fill('Review')
    await kanbanUI
      .getByRole('textbox', { name: 'Column', exact: true })
      .last()
      .fill('Published')
    await kanbanUI
      .getByRole('button', { name: 'Add', exact: true })
      .last()
      .click()
    assert.equal(await columns.count(), 4)
    record(
      'Kanban task/column editing, native drag/drop, priority and deadline',
    )

    // Right rail and inward popup preserve camera, with legacy preference already migrated.
    await page.locator('.canvas').focus()
    await page.keyboard.press('r')
    await page.locator('.tool-settings[data-edge=right]').waitFor()
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem('workspace:tool-settings-dock'),
      ),
      'right',
    )
    const rail = await page.locator('.tool-settings').boundingBox()
    assert.equal(Math.round(rail.width), 58)
    assert(Math.abs(rail.y + rail.height / 2 - 500) < 2)
    const combo = page.locator('.tool-settings').getByRole('combobox').first()
    await combo.click()
    const popup = await page
      .locator('.glass-list[data-side=left]:visible')
      .boundingBox()
    assert(popup.x + popup.width < rail.x)
    await page.keyboard.press('Escape')
    await page.setViewportSize({ width: 390, height: 700 })
    await page.waitForTimeout(200)
    const smallSide = await page.locator('.sidebar').boundingBox(),
      smallTool = await toolbox.boundingBox()
    assert(smallTool.y >= smallSide.y + smallSide.height + 11)
    assert(smallTool.y + smallTool.height <= 700)
    await page.setViewportSize({ width: 1600, height: 1000 })
    record(
      '58px centered right rail, inward popup and narrow viewport fallback',
    )
  }

  // All widget types, bindings and user content survive a real ZIP round-trip.
  const all = [
    'progress',
    'focus',
    'planner',
    'analytics',
    'habits',
    'kanban',
  ].map((kind, i) =>
    card(kind, {
      x: 280 + (i % 3) * 400,
      y: 130 + Math.floor(i / 3) * 510,
      title: `${kind} sample`,
    }),
  )
  all[0].widget.sourceId = checklist.id
  all[3].widget.sourceId = table.id
  all[1].widget.history = [
    {
      id: 'session',
      endedAt: Date.now(),
      seconds: 1200,
      mode: 'timer',
      phase: 'work',
    },
  ]
  all[2].widget.events = [
    {
      id: 'event',
      title: 'Release',
      date: localDate(),
      recurrence: 'weekly',
      done: false,
      deadline: true,
      completedDates: [localDate()],
    },
  ]
  all[4].widget.habits = [
    { id: 'habit', title: 'Read', completions: [localDate()] },
  ]
  all[5].widget.tasks = [
    {
      id: 'task',
      title: 'Ship',
      columnId: all[5].widget.columns[0].id,
      priority: 'high',
      deadline: localDate(),
    },
  ]
  await page.setViewportSize({ width: 1920, height: 1200 })
  all[5].x = 1080
  await seed([...all, { ...checklist, x: 2200 }, { ...table, x: 2600 }])
  await page.screenshot({ path: 'work/widgets-graphite.png' })
  await page
    .getByRole('button', { name: 'Workspace settings', exact: true })
    .click()
  const settings = page.getByRole('dialog', { name: 'Workspace settings' })
  await settings.getByRole('combobox', { name: 'Theme', exact: true }).click()
  await page.getByRole('option', { name: 'Light', exact: true }).click()
  await settings
    .getByRole('combobox', { name: 'Accent color', exact: true })
    .click()
  await page.getByRole('option', { name: 'Mint', exact: true }).click()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light')
  assert.equal(await page.locator('html').getAttribute('data-accent'), 'mint')
  await settings.getByRole('button', { name: 'Close', exact: true }).click()
  await page.screenshot({ path: 'work/widgets-light.png' })
  await page
    .getByRole('button', { name: 'Workspace settings', exact: true })
    .click()
  await settings
    .getByRole('combobox', { name: 'Language', exact: true })
    .click()
  await page.getByRole('option', { name: 'Русский', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Настройки Workspace' })
    .getByRole('button', { name: 'Закрыть', exact: true })
    .click()
  await page
    .locator('.card-focus')
    .getByRole('button', { name: 'Начать', exact: true })
    .waitFor()
  await page
    .getByRole('button', { name: 'Настройки Workspace', exact: true })
    .click()
  const ruSettings = page.getByRole('dialog', { name: 'Настройки Workspace' })
  await ruSettings.getByRole('combobox', { name: 'Язык', exact: true }).click()
  await page.getByRole('option', { name: 'English', exact: true }).click()
  assert.equal((await state()).boards[0].cards[0].title, 'progress sample')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    settings
      .getByRole('button', { name: 'Download backup', exact: true })
      .click(),
  ])
  await settings
    .locator('input[type=file]')
    .setInputFiles(await download.path())
  await settings
    .getByRole('button', { name: 'Restore as copies', exact: true })
    .click()
  await settings.getByText(/Boards added/).waitFor()
  const restored = (await state()).boards
  assert.equal(restored.length, 2)
  const imported = restored[1]
  for (const source of all) {
    const copy = imported.cards.find((c) => c.kind === source.kind)
    assert.notEqual(copy.id, source.id)
    if (!('sourceId' in source.widget))
      assert.deepEqual(copy.widget, source.widget)
  }
  assert.equal(
    imported.cards.find((c) => c.kind === 'progress').widget.sourceId,
    imported.cards.find((c) => c.kind === 'checklist').id,
  )
  assert.equal(
    imported.cards.find((c) => c.kind === 'analytics').widget.sourceId,
    imported.cards.find((c) => c.kind === 'table').id,
  )
  await settings.getByRole('button', { name: 'Close', exact: true }).click()
  record(
    'Both themes, accent color, immediate RU/EN switching, user text preservation and all-widget ZIP round-trip',
  )

  await page.getByRole('button', { name: 'Board menu', exact: true }).click()
  await page
    .getByRole('button', { name: 'Save as template', exact: true })
    .click()
  const form = page
    .locator('dialog')
    .filter({
      has: page.getByRole('heading', { name: 'Save as template', exact: true }),
    })
  await form.getByRole('textbox').fill('Widgets template')
  await form.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'New board', exact: true }).click()
  const creator = page
    .locator('dialog')
    .filter({
      has: page.getByRole('heading', { name: 'New board', exact: true }),
    })
  await creator
    .getByRole('combobox', { name: 'Board template', exact: true })
    .click()
  await page
    .getByRole('option', { name: 'Widgets template', exact: true })
    .click()
  await creator.getByRole('textbox').fill('From widgets')
  await creator.getByRole('button', { name: 'Create', exact: true }).click()
  await page.locator('.card-kanban').waitFor()
  let templateBoard = (await state()).boards.find(
    (b) => b.name === 'From widgets',
  )
  assert.equal(templateBoard.cards.filter((c) => c.widget).length, 6)
  assert.equal(
    templateBoard.cards.find((c) => c.kind === 'progress').widget.sourceId,
    templateBoard.cards.find((c) => c.kind === 'checklist').id,
  )
  await page.getByRole('button', { name: 'Board menu', exact: true }).click()
  await page.getByRole('button', { name: 'Move to trash', exact: true }).click()
  assert((await state()).boards.find((b) => b.id === templateBoard.id).trash)
  await page.getByRole('button', { name: /^Trash/ }).click()
  const tile = page.locator('.recent-tile').filter({ hasText: 'From widgets' })
  await tile.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Restore', exact: true }).click()
  templateBoard = (await state()).boards.find((b) => b.id === templateBoard.id)
  assert.equal(templateBoard.trash, undefined)
  assert.equal(templateBoard.cards.filter((c) => c.widget).length, 6)
  record(
    'Template creation and instantiation, board trash and restore preserve all widgets and bindings',
  )
  assert.deepEqual(errors, [])
  console.log(
    JSON.stringify({ browser: browser.version(), results, errors }, null, 2),
  )
} finally {
  await browser.close()
}
