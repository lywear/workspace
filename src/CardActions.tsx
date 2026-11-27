import { t, type MessageKey } from './language'
import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Copy, Ellipsis, Palette, Pencil, Trash2, X } from 'lucide-react'
import type { Camera, Card, CardTone } from './model'
import { clamp } from './spring'
import { useSpringSurface } from './springSurface'

const tones: { tone?: CardTone; title: MessageKey }[] = [
  { title: 'default' },
  { tone: 'sand', title: 'sand' },
  { tone: 'sage', title: 'sage' },
  { tone: 'slate', title: 'slate' },
  { tone: 'rose', title: 'dustyRose' },
]
const supportsColor = (card: Card) => card.kind === 'note' || card.kind === 'sticky' || card.kind === 'checklist' || card.kind === 'section'

function place(card: Card, camera: Camera, size: { w: number; h: number }) {
  const inset = 8
  const gap = 8
  const height = 38
  const width = supportsColor(card) ? 180 : 140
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

export function CardActions({ card, cameraRef, paintRef, size, available, edit, duplicate, remove, options, recolor }: {
  card?: Card; cameraRef: RefObject<Camera>; paintRef: RefObject<((camera: Camera) => void) | null>
  size: { w: number; h: number }; available: boolean
  edit: (card: Card) => void; duplicate: (card: Card) => void; remove: (id: string) => void
  options: (card: Card) => { title: string; action: () => void }[]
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
  const [optionsFor, setOptionsFor] = useState<string>()
  const [colorFor, setColorFor] = useState<string>()
  const more = useRef<HTMLButtonElement>(null)
  const firstOption = useRef<HTMLButtonElement>(null)
  const focusOption = useRef(false)
  const colorButton = useRef<HTMLButtonElement>(null)
  const firstColor = useRef<HTMLButtonElement>(null)
  const focusColor = useRef(false)
  const restoreFocus = useRef(false)
  useLayoutEffect(() => {
    if (!shown || colorFor !== card?.id) setColorFor(undefined)
  }, [shown, card?.id, colorFor])
  useLayoutEffect(() => {
    if (!shown || optionsFor !== card?.id) setOptionsFor(undefined)
    else if (focusOption.current) firstOption.current?.focus({ preventScroll: true })
    focusOption.current = false
  }, [shown, card?.id, optionsFor])
  useLayoutEffect(() => {
    if (colorFor && focusColor.current) firstColor.current?.focus({ preventScroll: true })
    if (!colorFor && restoreFocus.current) colorButton.current?.focus({ preventScroll: true })
    restoreFocus.current = false
    focusColor.current = false
  }, [colorFor])

  const anchor = placement ?? last.current?.placement
  const target = placement ? card : last.current?.card
  const showOptions = Boolean(target && optionsFor === target.id)
  const showColors = Boolean(target && colorFor === target.id)

  function closeColors(keyboard = false) {
    restoreFocus.current = keyboard
    setColorFor(undefined)
  }

  return <div className="card-actions-anchor" data-overlay style={anchor && { left: anchor.x, top: anchor.y, width: anchor.width }}>
    <div ref={surface} className="card-actions spring-surface" role="group" aria-label={t('cardActions')} aria-hidden={!shown} inert={!shown}
      onKeyDown={event => {
        if (event.key !== 'Escape') return
        if (showColors) { event.preventDefault(); closeColors(true) }
        if (showOptions) { event.preventDefault(); setOptionsFor(undefined); more.current?.focus({ preventScroll: true }) }
      }}>
      {target && (showColors ? <>
        <div role="group" aria-label={t('cardColor')} className="card-colors">
          {tones.map(({ title, tone }, index) => <button ref={index === 0 ? firstColor : undefined} key={title} type="button" className="color-swatch" title={t(title)} aria-label={t(title)} data-tone={tone}
            aria-pressed={target.tone === tone} onClick={event => {
              if (target.tone !== tone) recolor(target.id, tone)
              closeColors(event.detail === 0)
            }} />)}
        </div>
        <button type="button" title={t('closeColorPicker')} aria-label={t('closeColorPicker')} onClick={event => closeColors(event.detail === 0)}><X size={15} /></button>
      </> : <>
        <button type="button" title={t('editCard')} aria-label={t('editCard')} onClick={() => edit(target)}><Pencil size={16} /></button>
        <button type="button" title={t('duplicateCard')} aria-label={t('duplicateCard')} onClick={() => duplicate(target)}><Copy size={16} /></button>
        {supportsColor(target) && <button type="button" ref={colorButton} title={t('changeColor')} aria-label={t('changeColor')} aria-expanded={false}
          onClick={event => {
            setOptionsFor(undefined)
            focusColor.current = event.detail === 0
            setColorFor(target.id)
          }}><Palette size={16} /></button>}
        <button type="button" ref={more} aria-expanded={showOptions} title={t('moreActions')} aria-label={t('moreActions')} onClick={event => {
          focusOption.current = event.detail === 0
          setOptionsFor(showOptions ? undefined : target.id)
        }}><Ellipsis size={16} /></button>
        <button type="button" className="remove-card" title={t('deleteCard')} aria-label={t('deleteCard')} onClick={() => remove(target.id)}><Trash2 size={16} /></button>
      </>)}
      {target && showOptions && !showColors && <div className={`popover object-options${anchor && size.h - anchor.y < 260 ? ' above' : ''}`}
        style={anchor && { left: clamp(anchor.width - 190, 8 - anchor.x, Math.max(8 - anchor.x, size.w - 198 - anchor.x)) }}>
        {options(target).map(({ title, action }, index) => <button type="button" key={title} ref={index === 0 ? firstOption : undefined}
          onClick={() => { setOptionsFor(undefined); action() }}>{title}</button>)}
      </div>}
    </div>
  </div>
}
