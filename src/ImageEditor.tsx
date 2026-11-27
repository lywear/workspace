import { t } from './language'
import { useRef, useState, type PointerEvent } from 'react'
import { Crop, Pencil, RotateCcw, RotateCw, Trash2 } from 'lucide-react'
import { GlassSelect, type SelectOption } from './GlassSelect'
import { annotationPath, imageLayout, originalImageView, turnImage, type ImageSize, type Point } from './imageGeometry'
import { uid, type ImageAnnotation, type ImageView } from './model'
import { clamp } from './spring'

const ratios = (): SelectOption<ImageView['ratio']>[] => [
  { value: 'original', label: t('freeAspectRatio') }, { value: '1:1', label: '1:1' },
  { value: '4:3', label: '4:3' }, { value: '16:9', label: '16:9' }, { value: '3:4', label: '3:4' },
]
const handles = [
  { code: 'tl', u: 0, v: 0, name: 'topLeftCorner', cursor: 'nwse-resize' },
  { code: 't', u: .5, v: 0, name: 'topEdge', cursor: 'ns-resize' },
  { code: 'tr', u: 1, v: 0, name: 'topRightCorner', cursor: 'nesw-resize' },
  { code: 'r', u: 1, v: .5, name: 'rightEdge', cursor: 'ew-resize' },
  { code: 'br', u: 1, v: 1, name: 'bottomRightCorner', cursor: 'nwse-resize' },
  { code: 'b', u: .5, v: 1, name: 'bottomEdge', cursor: 'ns-resize' },
  { code: 'bl', u: 0, v: 1, name: 'bottomLeftCorner', cursor: 'nesw-resize' },
  { code: 'l', u: 0, v: .5, name: 'leftEdge', cursor: 'ew-resize' },
] as const
type Box = { x: number; y: number; w: number; h: number }
type Drag = { id: number; mode: 'crop'; side: string; origin: Point; box: Box } | { id: number; mode: 'ink'; stroke: ImageAnnotation }

function moveCrop(box: Box, side: string, dx: number, dy: number, width: number, height: number, view: ImageView): ImageView {
  let x = box.x, y = box.y, right = box.x + box.w, bottom = box.y + box.h
  if (side === 'move') {
    x = clamp(x + dx, 0, width - box.w); right = x + box.w
    y = clamp(y + dy, 0, height - box.h); bottom = y + box.h
  } else {
    if (side.includes('l')) x = clamp(x + dx, 0, right - width * .07)
    if (side.includes('r')) right = clamp(right + dx, x + width * .07, width)
    if (side.includes('t')) y = clamp(y + dy, 0, bottom - height * .07)
    if (side.includes('b')) bottom = clamp(bottom + dy, y + height * .07, height)
  }
  return { ...view, left: 100 * x / width, right: 100 * (width - right) / width, top: 100 * y / height, bottom: 100 * (height - bottom) / height }
}

export function ImageEditor({ source, value, annotations = [], change, changeAnnotations }: {
  source: string; value?: ImageView; annotations?: ImageAnnotation[]
  change: (view?: ImageView) => void; changeAnnotations: (strokes?: ImageAnnotation[]) => void
}) {
  const [size, setSize] = useState<ImageSize>()
  const [mode, setMode] = useState<'crop' | 'ink'>('crop')
  const [live, setLive] = useState<ImageAnnotation>()
  const [selected, setSelected] = useState<string>()
  const [color, setColor] = useState('#fff1a8')
  const [thickness, setThickness] = useState(.6)
  const [failed, setFailed] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const image = useRef<SVGGElement>(null)
  const drag = useRef<Drag | undefined>(undefined)
  const view = value ?? originalImageView

  if (!size) return failed ? <span className="field-error" role="status">{t('couldNotOpenTheImage')}</span>
    : <img className="inline-image image-loading" src={source} alt={t('preview')} onError={() => setFailed(true)} onLoad={event => {
      setSize({ w: event.currentTarget.naturalWidth, h: event.currentTarget.naturalHeight })
    }} />

  const { frame, width, height, transform } = imageLayout(size, view)
  const handleSize = Math.min(width, height) * .065
  const currentStroke = annotations.find(stroke => stroke.id === selected)
  const ratio = width / height

  function point(event: PointerEvent, original = false) {
    const matrix = (original ? image.current : svg.current)?.getScreenCTM()
    if (!matrix) return { x: 0, y: 0 }
    const value = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    return original ? { x: clamp(value.x / size!.w, 0, 1), y: clamp(value.y / size!.h, 0, 1) } : value
  }

  function start(event: PointerEvent, side?: string) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return
    if (mode === 'crop' && !side) return
    event.preventDefault()
    event.stopPropagation()
    svg.current?.setPointerCapture(event.pointerId)
    if (mode === 'crop') drag.current = { id: event.pointerId, mode, side: side!, origin: point(event), box: frame }
    else {
      setSelected(undefined)
      const stroke = { id: uid(), color, width: thickness, points: [point(event, true)] }
      drag.current = { id: event.pointerId, mode, stroke }
      setLive(stroke)
    }
  }

  function move(event: PointerEvent) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    if (current.mode === 'crop') {
      const next = point(event)
      change(moveCrop(current.box, current.side, next.x - current.origin.x, next.y - current.origin.y, width, height, view))
    } else {
      const position = point(event, true)
      const last = current.stroke.points.at(-1)!
      if (Math.hypot(position.x - last.x, position.y - last.y) < .002) return
      current.stroke = { ...current.stroke, points: [...current.stroke.points, position] }
      setLive(current.stroke)
    }
  }

  function end(event: PointerEvent, cancelled = false) {
    const current = drag.current
    if (!current || current.id !== event.pointerId) return
    if (!cancelled) move(event)
    drag.current = undefined
    if (current.mode === 'ink') {
      setLive(undefined)
      if (!cancelled) {
        changeAnnotations([...annotations, current.stroke])
        setSelected(current.stroke.id)
      }
    }
  }

  function changeStroke(patch: Partial<ImageAnnotation>) {
    if (currentStroke) changeAnnotations(annotations.map(stroke => stroke.id === currentStroke.id ? { ...stroke, ...patch } : stroke))
  }

  return <div className="image-controls">
    <div className="image-transform-row" aria-label={t('imageEditor')}>
      <button type="button" className="icon-button" aria-pressed={mode === 'crop'} aria-label={t('crop')} onClick={() => setMode('crop')}><Crop size={16} /></button>
      <button type="button" className="icon-button" aria-pressed={mode === 'ink'} aria-label={t('annotations')} onClick={() => setMode('ink')}><Pencil size={15} /></button>
      <span className="media-divider" />
      <button type="button" className="icon-button" aria-label={t('rotateLeft')} onClick={() => change(turnImage(view, -90))}><RotateCcw size={15} /></button>
      <button type="button" className="icon-button" aria-label={t('rotateRight')} onClick={() => change(turnImage(view, 90))}><RotateCw size={15} /></button>
    </div>
    <svg ref={svg} className="image-edit-surface" data-mode={mode} viewBox={`0 0 ${width} ${height}`}
      style={{ width: `min(100%, ${210 * ratio}px)`, aspectRatio: `${width} / ${height}` }} aria-label={t('imageEditingCanvas')}
      onPointerDown={event => start(event)} onPointerMove={move} onPointerUp={end}
      onPointerCancel={event => end(event, true)} onLostPointerCapture={event => end(event, true)}>
      <g ref={image} transform={transform}>
        <image href={source} width={size.w} height={size.h} />
        {[...annotations, ...(live ? [live] : [])].map(stroke => <g key={stroke.id}>
          {mode === 'ink' && stroke !== live && <path d={annotationPath(stroke, size)} fill="none" stroke="transparent"
            strokeWidth={Math.max(.025, stroke.width / 100) * Math.min(size!.w, size!.h)} strokeLinecap="round" tabIndex={0}
            role="button" aria-label={t('selectAnnotation', annotations.indexOf(stroke) + 1)}
            onPointerDown={event => { event.stopPropagation(); setSelected(stroke.id) }}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(stroke.id) }
            }} />}
          <path d={annotationPath(stroke, size)} fill="none" stroke={stroke.color} pointerEvents="none"
            strokeWidth={stroke.width * Math.min(size!.w, size!.h) / 100} strokeLinecap="round" strokeLinejoin="round"
            data-annotation={stroke.id} data-selected={mode === 'ink' && selected === stroke.id ? '' : undefined} />
        </g>)}
      </g>
      {mode === 'crop' && <>
        <path className="crop-shade" d={`M0 0H${width}V${height}H0Z M${frame.x} ${frame.y}h${frame.w}v${frame.h}h-${frame.w}Z`} fillRule="evenodd" />
        <rect className="crop-frame" x={frame.x} y={frame.y} width={frame.w} height={frame.h} onPointerDown={event => start(event, 'move')} />
        {handles.map(({ code, u, v, name, cursor }) => <rect key={code} className="crop-handle" x={frame.x + frame.w * u - handleSize / 2}
          y={frame.y + frame.h * v - handleSize / 2} width={handleSize} height={handleSize}
          role="button" tabIndex={0} aria-label={t(name)} style={{ cursor }} onPointerDown={event => start(event, code)}
          onKeyDown={event => {
            const step = event.shiftKey ? .04 : .01
            const dx = event.key === 'ArrowLeft' ? -width * step : event.key === 'ArrowRight' ? width * step : 0
            const dy = event.key === 'ArrowUp' ? -height * step : event.key === 'ArrowDown' ? height * step : 0
            if (!dx && !dy) return
            event.preventDefault(); event.stopPropagation()
            change(moveCrop(frame, code, dx, dy, width, height, view))
          }} />)}
      </>}
    </svg>
    {mode === 'crop' ? <div className="image-transform-row">
      <GlassSelect label={t('imageAspectRatio')} value={view.ratio} options={ratios()} change={ratio => change({ ...view, ratio })} />
      {value && <button className="inline-task-add" type="button" onClick={() => change(undefined)}>{t('resetCropAndRotation')}</button>}
    </div> : <div className="image-transform-row annotation-tools">
      <input type="color" aria-label={t('annotationColor')} value={currentStroke?.color ?? color} onChange={event => {
        setColor(event.target.value); changeStroke({ color: event.target.value })
      }} />
      <label>{t('width')}<input type="range" min=".2" max="3" step=".1" aria-label={t('annotationWidth')} value={currentStroke?.width ?? thickness}
        onChange={event => { const width = Number(event.target.value); setThickness(width); changeStroke({ width }) }} /></label>
      <button className="icon-button" type="button" disabled={!currentStroke} aria-label={t('deleteSelectedAnnotation')} onClick={() => {
        const remaining = annotations.filter(stroke => stroke.id !== selected)
        changeAnnotations(remaining.length ? remaining : undefined)
        setSelected(undefined)
      }}><Trash2 size={15} /></button>
    </div>}
  </div>
}
