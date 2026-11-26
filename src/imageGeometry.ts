import type { ImageAnnotation, ImageView } from './model'

export type Point = { x: number; y: number }
export type ImageSize = { w: number; h: number }
export const originalImageView: ImageView = { turn: 0, ratio: 'original', top: 0, right: 0, bottom: 0, left: 0 }

export function imageLayout({ w, h }: ImageSize, view: ImageView = originalImageView) {
  const sideways = view.turn % 180 !== 0
  const width = sideways ? h : w
  const height = sideways ? w : h
  const left = width * view.left / 100
  const top = height * view.top / 100
  const cw = width * (100 - view.left - view.right) / 100
  const ch = height * (100 - view.top - view.bottom) / 100
  const [numerator, denominator] = view.ratio.split(':').map(Number)
  const ratio = view.ratio === 'original' ? cw / ch : numerator / denominator
  const frameW = Math.min(cw, ch * ratio)
  const frameH = frameW / ratio
  return {
    width, height, frame: { x: left + (cw - frameW) / 2, y: top + (ch - frameH) / 2, w: frameW, h: frameH },
    transform: `translate(${width / 2} ${height / 2}) rotate(${view.turn}) translate(${-w / 2} ${-h / 2})`,
  }
}

export function turnImage(view: ImageView, by: number): ImageView {
  const { top, right, bottom, left } = view
  const crop = by > 0 ? { top: left, right: top, bottom: right, left: bottom } : { top: right, right: bottom, bottom: left, left: top }
  return { ...view, ...crop, turn: (view.turn + by + 360) % 360 }
}

export function annotationPath(stroke: ImageAnnotation, { w, h }: ImageSize) {
  return stroke.points.map((point, index) => `${index ? 'L' : 'M'}${point.x * w} ${point.y * h}`).join(' ') +
    (stroke.points.length === 1 ? ' l .01 0' : '')
}
