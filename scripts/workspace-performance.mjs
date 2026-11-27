import assert from 'node:assert/strict'
import { chromium } from 'playwright'

// Run two equivalent Vite servers: baseline main and the working branch.
const urls = [
  process.env.BASELINE_URL ?? 'http://127.0.0.1:5174',
  process.env.WORKSPACE_URL ?? 'http://127.0.0.1:5173',
]
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
try {
  const results = []
  for (const url of urls) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    })
    await page.goto(url)
    await page.locator('.canvas').waitFor()
    await page.evaluate(async () => {
      const cards = Array.from({ length: 180 }, (_, i) => ({
        id: `card-${i}`,
        kind: 'note',
        title: `Card ${i + 1}`,
        body: 'Performance scene',
        x: (i % 18) * 310,
        y: Math.floor(i / 18) * 220,
        w: 280,
        h: 190,
      }))
      const connections = cards
        .slice(1)
        .map((c, i) => ({ id: `line-${i}`, from: cards[i].id, to: c.id }))
      const board = {
        id: 'performance',
        name: 'Performance',
        color: '#777',
        updated: 0,
        cards,
        connections,
        camera: { x: 180, y: 100, scale: 0.24, viewport: 'full' },
      }
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open('workspace-mvp', 1)
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
      await new Promise((resolve, reject) => {
        const t = db.transaction('workspace', 'readwrite')
        t.objectStore('workspace').clear()
        t.objectStore('workspace').put(
          { boards: [board], active: board.id },
          'local',
        )
        t.oncomplete = resolve
        t.onerror = () => reject(t.error)
      })
      db.close()
    })
    await page.reload()
    await page.locator('.card').nth(179).waitFor()
    const runs = []
    for (let run = 0; run < 4; run++) {
      await page.evaluate(() => {
        window.__frames = []
        let last
        const generation = (window.__generation =
          (window.__generation ?? 0) + 1)
        const tick = (t) => {
          if (generation !== window.__generation) return
          if (last) window.__frames.push(t - last)
          last = t
          requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
      await page.mouse.move(900, 480)
      for (let i = 0; i < 70; i++)
        await page.mouse.wheel(i < 35 ? 10 : -10, i < 35 ? 6 : -6)
      await page.keyboard.down('Control')
      for (let i = 0; i < 20; i++) await page.mouse.wheel(0, i < 10 ? -8 : 8)
      await page.keyboard.up('Control')
      const frames = await page.evaluate(() => {
        window.__generation++
        return window.__frames
      })
      if (run > 0) {
        frames.sort((a, b) => a - b)
        runs.push({
          frames: frames.length,
          p95: Number(frames[Math.floor(frames.length * 0.95)].toFixed(2)),
          max: Number(frames.at(-1).toFixed(2)),
        })
      }
    }
    results.push({
      url,
      cards: 180,
      connections: 179,
      viewport: '1440x900',
      runs,
    })
    await page.close()
  }
  assert(results.every((result) => result.runs.every((run) => run.frames > 50)))
  console.log(JSON.stringify({ browser: browser.version(), results }, null, 2))
} finally {
  await browser.close()
}
