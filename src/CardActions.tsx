import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Copy, Palette, Pencil, Trash2, X } from 'lucide-react'
import type { Camera, Card, CardTone } from './model'
import { clamp } from './spring'
import { useSpringSurface } from './springSurface'

const tones: { tone?: CardTone; title: string }[] = [
  { title: 'По умолчанию' },
  { tone: 'sand', title: 'Песочный' },
  { tone: 'sage', title: 'Шалфейный' },
  { tone: 'slate', title: 'Сланцевый' },
  { tone: 'rose', title: 'Пыльная роза' },
]
const supportsColor = (card: Card) => card.kind === 'note' || card.kind === 'sticky' || card.kind === 'checklist'

function place(card: Card, camera: Camera, size: { w: number; h: number }) {
  const inset = 8
  const gap = 8
  const height = 38
  const width = supportsColor(card) ? 168 : 112
  const left = camera.x + card.x * camera.scale
  const top = camera.y + card.y * camera.scale
  const right = left + card.w * camera.scale
  const bottom = top + card.h * camera.scale
  if (right <= 0 || left >= size.w || bottom <= 0 || top >= size.h) return
  const floor = Math.max(inset, size.h - height - 74)
  const x = clamp((left + right - width) / 2, inset, Math.max(inset, size.w - width - inset))
  if (top - height - gap >= inset) return { x, y: Math.min(top - height - gap, floor), width }
  if (bottom + gap <= floor) return { x, y: bottom + gap, width }
  if (right + gap + width <= size.w - inset) return { x: right + gap, y: clamp(top, inset, floor), width }
  if (left - gap - width >= inset) return { x: left - gap - width, y: clamp(top, inset, floor), width }
  return { x, y: inset, width }
}

export function CardActions({ card, cameraRef, paintRef, size, available, edit, duplicate, remove, recolor }: {
  card?: Card; cameraRef: RefObject<Camera>; paintRef: RefObject<((camera: Camera) => void) | null>
  size: { w: number; h: number }; available: boolean
  edit: (card: Card) => void; duplicate: (card: Card) => void; remove: (id: string) => void
  recolor: (id: string, tone: Card['tone']) => void
}) {
  const [, paint] = useState<Camera>()
  const enabled = Boolean(card && available)
  useLayoutEffect(() => {
    if (!enabled) return
    paintRef.current = paint
    return () => { paintRef.current = null }
  }, [enabled, paintRef])
  const placement = card && available ? place(card, cameraRef.current, size) : undefined
  const shown = Boolean(placement)
  const last = useRef<{ placement: NonNullable<ReturnType<typeof place>>; card: Card }>(null)
  useLayoutEffect(() => {
    if (placement && card) last.current = { placement, card }
  })
  const surface = useSpringSurface(shown)
  const [colorFor, setColorFor] = useState<string>()
  const colorButton = useRef<HTMLButtonElement>(null)
  const firstColor = useRef<HTMLButtonElement>(null)
  const focusColor = useRef(false)
  const restoreFocus = useRef(false)
  useLayoutEffect(() => {
    if (!shown || colorFor !== card?.id) setColorFor(undefined)
  }, [shown, card?.id, colorFor])
  useLayoutEffect(() => {
    if (colorFor && focusColor.current) firstColor.current?.focus({ preventScroll: true })
    if (!colorFor && restoreFocus.current) colorButton.current?.focus({ preventScroll: true })
    restoreFocus.current = false
    focusColor.current = false
  }, [colorFor])

  const anchor = placement ?? last.current?.placement
  const target = placement ? card : last.current?.card
  const showColors = Boolean(target && colorFor === target.id)

  function closeColors(keyboard = false) {
    restoreFocus.current = keyboard
    setColorFor(undefined)
  }

  return <div className="card-actions-anchor" data-overlay style={anchor && { left: anchor.x, top: anchor.y, width: anchor.width }}>
    <div ref={surface} className="card-actions spring-surface" role="group" aria-label="Действия с карточкой" aria-hidden={!shown} inert={!shown}
      onKeyDown={event => {
        if (showColors && event.key === 'Escape') { event.preventDefault(); closeColors(true) }
      }}>
      {target && (showColors ? <>
        <div role="group" aria-label="Цвет карточки" className="card-colors">
          {tones.map(({ title, tone }, index) => <button ref={index === 0 ? firstColor : undefined} key={title} type="button" className="color-swatch" title={title} aria-label={title} data-tone={tone}
            aria-pressed={target.tone === tone} onClick={event => {
              if (target.tone !== tone) recolor(target.id, tone)
              closeColors(event.detail === 0)
            }} />)}
        </div>
        <button type="button" title="Закрыть выбор цвета" aria-label="Закрыть выбор цвета" onClick={event => closeColors(event.detail === 0)}><X size={15} /></button>
      </> : <>
        <button type="button" title="Редактировать карточку" aria-label="Редактировать карточку" onClick={() => edit(target)}><Pencil size={16} /></button>
        <button type="button" title="Дублировать карточку" aria-label="Дублировать карточку" onClick={() => duplicate(target)}><Copy size={16} /></button>
        {supportsColor(target) && <button type="button" ref={colorButton} title="Изменить цвет" aria-label="Изменить цвет" aria-expanded={false}
          onClick={event => {
            focusColor.current = event.detail === 0
            setColorFor(target.id)
          }}><Palette size={16} /></button>}
        <button type="button" className="remove-card" title="Удалить карточку" aria-label="Удалить карточку" onClick={() => remove(target.id)}><Trash2 size={16} /></button>
      </>)}
    </div>
  </div>
}
