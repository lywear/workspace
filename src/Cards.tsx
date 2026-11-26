import { useRef, type PointerEvent } from 'react'
import { ArrowUpRight, Check, ImagePlus } from 'lucide-react'
import { kinds, safeUrl, type Card } from './model'
import { kindIcons } from './icons'
import { useImage } from './useImage'
import { InlineCardEditor, type InlineEdit } from './InlineCardEditor'

function fieldAt(target: EventTarget) {
  return target instanceof Element
    ? target.closest<HTMLElement>('[data-inline-field]')?.dataset.inlineField as InlineEdit['focus'] | undefined
    : undefined
}

export function CanvasCard({ card, selected, connecting, edit, onPointer, onResize, onEdit, onCheck }: {
  card: Card
  selected: boolean
  connecting: boolean
  edit?: InlineEdit
  onPointer: (event: PointerEvent) => void
  onResize: (event: PointerEvent) => void
  onEdit: (focus?: InlineEdit['focus']) => void
  onCheck: (id: string) => void
}) {
  const lastField = useRef<InlineEdit['focus'] | undefined>(undefined)
  const Icon = kindIcons[card.kind]
  const source = useImage(card.image)
  const url = safeUrl(card.url)
  return (
    <article className={`card card-${card.kind}${selected ? ' selected' : ''}${connecting ? ' connecting' : ''}${edit ? ' editing' : ''}`}
      data-card-id={card.id} data-tone={card.tone}
      style={{ left: card.x, top: card.y, width: card.w, height: edit ? 'auto' : card.h, minHeight: edit ? card.h : undefined }}
      onPointerDown={event => {
        if (edit) event.stopPropagation()
        else {
          lastField.current = fieldAt(event.target)
          onPointer(event)
        }
      }} onDoubleClick={event => {
        if (edit) return
        onEdit(fieldAt(event.target) ?? lastField.current)
      }} aria-label={card.title || kinds[card.kind]}>
      <header className="card-kicker"><Icon size={14} /><span>{kinds[card.kind]}</span></header>
      {edit ? <InlineCardEditor card={card} edit={edit} /> : <>
        {card.kind === 'image' && (source
          ? <img draggable={false} className="card-media" src={source} alt={card.title || 'Изображение на доске'} />
          : <div className="card-media image-empty"><ImagePlus size={27} /></div>)}
        <div className="card-content">
          {card.kind === 'link' && <div className="link-symbol"><Icon size={19} /></div>}
          <div className="card-copy">
            {(card.title || card.kind !== 'sticky') && <h2 data-inline-field="title">{card.title || kinds[card.kind]}</h2>}
            {card.kind === 'checklist' ? <div className="checklist">
              {card.tasks?.filter(task => task.text).map(task => <label key={task.id} className={task.done ? 'checked' : ''} onDoubleClick={event => event.stopPropagation()}>
                <input type="checkbox" checked={task.done} onChange={() => onCheck(task.id)} />
                <span className="check-box">{task.done && <Check size={11} strokeWidth={3} />}</span>
                <span>{task.text}</span>
              </label>)}
              {!card.tasks?.some(task => task.text) && <p className="card-body">Добавьте пункты</p>}
            </div> : card.body ? <p data-inline-field="body" className="card-body">{card.body}</p> : card.kind === 'sticky' && <p className="card-body">Новый стикер</p>}
            {card.kind === 'link' && url && <span data-inline-field="url" className="link-domain">{url.hostname.replace(/^www\./, '')}</span>}
          </div>
          {card.kind === 'link' && url && <a className="link-open" href={url.href} target="_blank" rel="noreferrer" aria-label="Открыть ссылку" onDoubleClick={event => event.stopPropagation()}><ArrowUpRight size={17} /></a>}
        </div>
      </>}
      {selected && !connecting && !edit && <button className="resize-handle" aria-label="Изменить размер" title="Изменить размер" onPointerDown={onResize} onDoubleClick={event => event.stopPropagation()} />}
    </article>
  )
}
