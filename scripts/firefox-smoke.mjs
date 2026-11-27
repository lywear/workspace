import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { firefox } from 'playwright'

const url = 'http://127.0.0.1:5361'
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '5361', '--strictPort'], { stdio: 'inherit' })
let browser
try {
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(url)).ok) break } catch { /* Await server startup. */ }
    if (attempt >= 24) throw new Error('Preview did not start')
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  browser = await firefox.launch({ timeout: 30000 })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', acceptDownloads: true })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let players = 0
  await page.route(/^https:\/\//, route => {
    const address = new URL(route.request().url())
    if (address.hostname === 'www.youtube-nocookie.com') {
      players++
      return route.fulfill({ status: 403, contentType: 'text/html; charset=utf-8', body: '<p>Источник ограничил просмотр</p>' })
    }
    return route.abort()
  })
  const button = (name, root = page) => root.getByRole('button', { name, exact: true })
  const saved = () => page.getByText('Сохранено локально', { exact: true }).waitFor()
  await page.goto(url)
  await saved()
  await page.mouse.move(1100, 320)
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'https://youtu.be/aqz-KE-bpKQ')
    document.querySelector('.canvas').dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }))
  })
  const card = page.locator('.card-embed')
  await card.getByRole('heading', { name: 'Видео YouTube' }).waitFor()
  assert.equal(players, 0)
  await button('Развернуть встроенный контент', card).click()
  const preview = page.getByRole('dialog', { name: 'Видео YouTube' })
  await preview.frameLocator('iframe').getByText('Источник ограничил просмотр').waitFor()
  assert.equal(players, 1)
  assert.equal(await preview.getByRole('link', { name: 'Открыть оригинал' }).getAttribute('href'), 'https://youtu.be/aqz-KE-bpKQ')
  await button('Закрыть просмотр', preview).click()
  await button('Контент-студия', page.getByRole('navigation', { name: 'Пространства' })).click()
  await button('Новый проект').click()
  const creator = page.getByRole('dialog', { name: 'Новый проект' })
  await creator.getByLabel('Название').fill('Тест Firefox')
  await creator.getByRole('combobox', { name: 'Шаблон проекта' }).click()
  await page.getByRole('option', { name: 'Длинное YouTube-видео' }).click()
  await button('Создать', creator).click()
  await page.getByRole('heading', { name: 'Тест Firefox' }).waitFor()
  await button('Раскадровка').click()
  await button('Добавить сцену').click()
  await saved()
  await page.reload()
  await page.getByRole('heading', { name: 'Тест Firefox' }).waitFor()
  await button('Раскадровка').click()
  await page.getByText('Сцена 1', { exact: true }).waitFor()
  await button('Настройки Workspace').click()
  const settings = page.getByRole('dialog', { name: 'Настройки Workspace' })
  const [archive] = await Promise.all([page.waitForEvent('download'), button('Скачать резервную копию', settings).click()])
  await settings.locator('input[type=file]').setInputFiles(await archive.path())
  await button('Восстановить как копии', settings).click()
  await settings.getByText(/Добавлено досок/).waitFor()
  assert.deepEqual(errors, [])
  console.log('Firefox smoke passed')
} finally {
  try { await browser?.close() } finally { vite.kill() }
}
