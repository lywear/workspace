import { LocalizedError } from './language'
import { toSvg } from 'html-to-image'
import { bounds, edgePath } from './geometry'
import type { Board, Card } from './model'

export type ExportFormat = 'png' | 'pdf'
const svgNamespace = 'http://www.w3.org/2000/svg'
const emptyImage = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='

async function inlineImages(root: HTMLElement) {
  const images = new Map<string, Promise<string>>()
  async function dataUrl(address: string) {
    try {
      const response = await fetch(address, { signal: AbortSignal.timeout(6500), credentials: 'same-origin' })
      if (!response.ok) return emptyImage
      const blob = await response.blob()
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
    } catch { return emptyImage }
  }

  await Promise.all([...root.querySelectorAll<HTMLImageElement | SVGImageElement>('img, svg image')].map(async image => {
    const address = image instanceof HTMLImageElement ? image.src : image.href.baseVal
    if (!address || address.startsWith('data:')) return
    let data = images.get(address)
    if (!data) { data = dataUrl(address); images.set(address, data) }
    const src = await data
    if (image instanceof HTMLImageElement) { image.removeAttribute('srcset'); image.src = src }
    else image.setAttribute('href', src)
  }))
}

function captureVideo(card: HTMLElement, source: HTMLElement) {
  const video = source.querySelector('video')
  const holder = card.querySelector('.media-picture')
  if (!video || !holder) return
  holder.querySelector('video')?.remove()
  if (video.readyState < 2 || !video.videoWidth) return
  try {
    const cover = document.createElement('canvas')
    const scale = Math.min(1, 660 / video.videoWidth)
    cover.width = video.videoWidth * scale
    cover.height = video.videoHeight * scale
    cover.getContext('2d')?.drawImage(video, 0, 0, cover.width, cover.height)
    const still = document.createElement('img')
    still.src = cover.toDataURL()
    still.className = 'export-video-still'
    holder.replaceChildren(still)
  } catch { /* Untouched placeholders are usable for unsupported media. */ }
}

export async function exportObjects(board: Board, cards: Card[], world: HTMLElement, format: ExportFormat) {
  if (!cards.length) throw new LocalizedError('thereAreNoObjectsToExport')
  const box = bounds(cards)
  const padding = 32
  const width = Math.ceil(box.w + padding * 2)
  const height = Math.ceil(box.h + padding * 2)
  const pixelRatio = Math.min(2, 8192 / width, 8192 / height, Math.sqrt(16_000_000 / (width * height)))
  const frame = document.createElement('div')
  frame.className = 'board-export-frame'
  frame.style.width = `${width}px`
  frame.style.height = `${height}px`
  const artboard = document.createElement('div')
  artboard.className = 'board-export-content'
  artboard.style.left = `${padding - box.x}px`
  artboard.style.top = `${padding - box.y}px`
  frame.append(artboard)
  const byId = new Map(cards.map(card => [card.id, card]))
  const paths = document.createElementNS(svgNamespace, 'svg')
  paths.setAttribute('class', 'connections')
  for (const line of board.connections) {
    const source = byId.get(line.from)
    const target = byId.get(line.to)
    if (!source || !target) continue
    const edge = edgePath(source, target, line.fromSide, line.toSide)
    const path = document.createElementNS(svgNamespace, 'path')
    path.setAttribute('stroke', '#777777')
    path.setAttribute('stroke-width', '1.45')
    path.setAttribute('fill', 'none')
    path.setAttribute('d', edge.path)
    paths.append(path)
  }
  artboard.append(paths)

  const views = new Map([...world.querySelectorAll<HTMLElement>(':scope > article[data-card-id]')].map(node => [node.dataset.cardId, node]))
  for (const card of cards) {
    const view = views.get(card.id)
    if (!view) continue
    const copy = view.cloneNode(true) as HTMLElement
    copy.classList.remove('selected', 'connecting', 'editing', 'erasing')
    copy.removeAttribute('data-connection-target')
    copy.querySelectorAll('.resize-handle, .link-open, .container-toggle, .media-transport, .embed-live, .embed-load, .embed-actions, audio, .palette-status').forEach(node => node.remove())
    captureVideo(copy, view)
    for (const image of copy.querySelectorAll<HTMLImageElement>('img')) {
      if (image.hidden) image.remove()
      else image.loading = 'eager'
    }
    artboard.append(copy)
  }

  const staging = document.createElement('div')
  staging.className = 'board-export-staging'
  staging.append(frame)
  document.body.append(staging)
  let svg: string
  try {
    await inlineImages(frame)
    svg = await toSvg(frame, { width, height,
      style: { position: 'relative', left: '0', top: '0', margin: '0' },
      imagePlaceholder: emptyImage,
      filter: node => !(node instanceof HTMLMediaElement),
    })
  } finally { staging.remove() }
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const resource = new Image()
    const timer = window.setTimeout(() => reject(new LocalizedError('renderingTheBoardTimedOut')), 10_000)
    resource.onload = () => { window.clearTimeout(timer); resolve(resource) }
    resource.onerror = () => { window.clearTimeout(timer); reject(new LocalizedError('couldNotLoadTheBoardImage')) }
    resource.src = svg
  })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * pixelRatio))
  canvas.height = Math.max(1, Math.round(height * pixelRatio))
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
  if (!png) throw new LocalizedError('couldNotRenderTheBoard')
  if (format === 'png') return png

  const { PDFDocument } = await import('pdf-lib')
  const doc = await PDFDocument.create()
  const scale = Math.min(.75, 2500 / width, 2500 / height)
  const sheet = doc.addPage([width * scale, height * scale])
  const embedded = await doc.embedPng(await png.arrayBuffer())
  sheet.drawImage(embedded, { x: 0, y: 0, width: sheet.getWidth(), height: sheet.getHeight() })
  return new Blob([(await doc.save()).slice().buffer], { type: 'application/pdf' })
}
