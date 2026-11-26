import { useId, useState } from 'react'
import { Download, RotateCcw, RotateCw } from 'lucide-react'
import type { ImageView } from './model'
import { useImage } from './useImage'
import { GlassSelect, type SelectOption } from './GlassSelect'

const ratios: SelectOption<ImageView['ratio']>[] = [
  { value: 'original', label: 'Исходные пропорции' }, { value: '1:1', label: '1:1' },
  { value: '4:3', label: '4:3' }, { value: '16:9', label: '16:9' }, { value: '3:4', label: '3:4' },
]

const initialView: ImageView = { turn: 0, ratio: 'original', top: 0, right: 0, bottom: 0, left: 0 }
const sides = { top: 'Сверху', right: 'Справа', bottom: 'Снизу', left: 'Слева' } as const
const opposite = { top: 'bottom', right: 'left', bottom: 'top', left: 'right' } as const
const fileSizeFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 1 })

export function OriginalDownload({ source, name }: { source: string; name: string }) {
  if (!source) return null
  return <a className="link-open" href={source} download={name} title="Скачать оригинал" aria-label="Скачать оригинал"
    onDoubleClick={event => event.stopPropagation()}><Download size={17} /></a>
}

function formatSize(bytes: number) {
  const units = ['Б', 'КБ', 'МБ', 'ГБ']
  let unit = 0
  let size = bytes
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++ }
  return `${fileSizeFormat.format(size)} ${units[unit]}`
}

export function AttachmentMeta({ file, showName }: { file: File; showName: boolean }) {
  const type = file.type || (file.name.includes('.') ? file.name.split('.').pop()!.toUpperCase() : 'Файл')
  return <p className="attachment-meta" title={`${file.name} · ${type} · ${formatSize(file.size)}`}>
    {showName && `${file.name} · `}{type} · {formatSize(file.size)}
  </p>
}

export function AttachmentDownload({ file }: { file: File }) {
  return <OriginalDownload source={useImage(file)} name={file.name} />
}

type ImageProps = { source: string; alt: string; className: string; view?: ImageView; height?: number }

export function CardImage({ view, ...props }: ImageProps) {
  return view ? <TransformedImage key={props.source} {...props} view={view} />
    : <img className={props.className} style={{ height: props.height }} draggable={false} src={props.source} alt={props.alt} />
}

function TransformedImage({ source, view, alt, className, height }: ImageProps & { view: ImageView }) {
  const clip = useId()
  const [size, setSize] = useState<{ w: number; h: number }>()
  if (!size) return <img className={className} style={{ height }} draggable={false} src={source} alt={alt} onLoad={event => {
    const { naturalWidth: w, naturalHeight: h } = event.currentTarget
    if (w && h) setSize({ w, h })
  }} />
  const { w, h } = size
  const sideways = view.turn % 180 !== 0
  const rw = sideways ? h : w
  const rh = sideways ? w : h
  const x = rw * view.left / 100
  const y = rh * view.top / 100
  const cw = rw * (100 - view.left - view.right) / 100
  const ch = rh * (100 - view.top - view.bottom) / 100
  const [numerator, denominator] = view.ratio.split(':').map(Number)
  const ratio = view.ratio === 'original' ? cw / ch : numerator / denominator
  const frameW = Math.min(cw, ch * ratio)
  const frameH = frameW / ratio
  const left = x + (cw - frameW) / 2
  const top = y + (ch - frameH) / 2
  return <div className={`${className} transformed-image`} style={{ height }} role="img" aria-label={alt}>
    <svg viewBox={`${left} ${top} ${frameW} ${frameH}`} aria-hidden="true">
      <defs><clipPath id={clip}><rect x={left} y={top} width={frameW} height={frameH} /></clipPath></defs>
      <g clipPath={`url(#${clip})`}><image href={source} x={-w / 2} y={-h / 2} width={w} height={h} transform={`translate(${rw / 2},${rh / 2}) rotate(${view.turn})`} /></g>
    </svg>
  </div>
}

export function ImageControls({ value, change }: { value?: ImageView; change: (view?: ImageView) => void }) {
  const view = value ?? initialView
  function rotate(by: number) {
    const { top, right, bottom, left } = view
    const crop = by > 0 ? { top: left, right: top, bottom: right, left: bottom } : { top: right, right: bottom, bottom: left, left: top }
    change({ ...view, ...crop, turn: (view.turn + by + 360) % 360 })
  }
  return <div className="image-controls">
    <div className="image-transform-row">
      <button type="button" className="icon-button" aria-label="Повернуть влево" onClick={() => rotate(-90)}><RotateCcw size={15} /></button>
      <button type="button" className="icon-button" aria-label="Повернуть вправо" onClick={() => rotate(90)}><RotateCw size={15} /></button>
      <GlassSelect label="Пропорции изображения" value={view.ratio} options={ratios} change={ratio => change({ ...view, ratio })} />
    </div>
    <fieldset className="crop-fields">
      <legend>Обрезка, %</legend>
      {(Object.keys(sides) as (keyof typeof sides)[]).map(side => <label key={side}>{sides[side]}
        <input type="number" min="0" max={95 - view[opposite[side]]} value={view[side]} aria-label={`Обрезка. ${sides[side]}`} onChange={event => {
          const amount = Math.max(0, Math.min(95 - view[opposite[side]], Number(event.target.value)))
          change({ ...view, [side]: amount })
        }} />
      </label>)}
    </fieldset>
    {value && <button type="button" className="inline-task-add" onClick={() => change(undefined)}>Сбросить преобразования</button>}
  </div>
}
