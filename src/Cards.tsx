import { useRef, type PointerEvent } from 'react'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, ImagePlus, Lock } from 'lucide-react'
import { kinds, safeUrl, type Board, type Card } from './model'
import { kindIcons } from './icons'
import { Graphic } from './ArtworkView'
import { PaletteCard } from './PaletteCard'
import { BoardPreview } from './BoardPreview'
import { AttachmentDownload, AttachmentMeta, CardImage, OriginalDownload } from './CardMedia'
import { isContainer } from './organization'
import { useImage } from './useImage'
import { InlineCardEditor, type InlineEdit } from './InlineCardEditor'
import { RichPreview } from './richText'
import { TableCard } from './TableCard'

function fieldAt(target: EventTarget) {
  return target instanceof Element
    ? target.closest<HTMLElement>('[data-inline-field]')?.dataset.inlineField as InlineEdit['focus'] | undefined
    : undefined
}

export function CanvasCard({ card, selected, connecting, edit, nested, erasing, childCount, onToggle, onOpen, onPointer, onResize, onEdit, onCheck }: {
  card: Card
  selected: boolean
  connecting: boolean
  edit?: InlineEdit
  nested?: Board
  erasing?: boolean
  childCount?: number
  onToggle?: () => void
  onOpen?: () => void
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
    <article className={`card card-${card.kind}${selected ? ' selected' : ''}${connecting ? ' connecting' : ''}${edit ? ' editing' : ''}${erasing ? ' erasing' : ''}`}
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
        if (onOpen) onOpen()
        else onEdit(fieldAt(event.target) ?? lastField.current)
      }} aria-label={card.title || kinds[card.kind]}>
      {!card.art && <header className="card-kicker"><Icon size={14} /><span>{isContainer(card) && !edit ? card.title || kinds[card.kind] : kinds[card.kind]}</span>
        {card.locked && <Lock size={12} aria-label="Позиция заблокирована" />}
        {isContainer(card) && childCount !== undefined && <small>{childCount}</small>}
        {onToggle && !edit && <button type="button" className="container-toggle" aria-label={card.collapsed ? 'Раскрыть колонку' : 'Свернуть колонку'} aria-expanded={!card.collapsed}
          onDoubleClick={event => event.stopPropagation()} onClick={onToggle}>{card.collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}</button>}
      </header>}
      {card.art ? <Graphic card={card} /> : edit ? <InlineCardEditor card={card} edit={edit} /> : nested ? <>
        <BoardPreview board={nested} />
        <div className="nested-title"><h2>{nested.name}</h2><span>{nested.cards.length}</span></div>
      </> : card.kind === 'palette' ? <PaletteCard card={card} /> : !isContainer(card) && <>
        {card.kind === 'image' && (source
          ? <CardImage className="card-media" source={source} view={card.imageView} alt={card.title || 'Изображение на доске'} />
          : <div className="card-media image-empty"><ImagePlus size={27} /></div>)}
        <div className="card-content">
          {card.kind === 'link' && <div className="link-symbol"><Icon size={19} /></div>}
          <div className="card-copy">
            {(card.title || card.kind !== 'sticky') && <h2 data-inline-field="title">{card.title || kinds[card.kind]}</h2>}
            {card.attachment && <AttachmentMeta file={card.attachment} showName={card.title !== card.attachment.name} />}
            {card.kind === 'checklist' ? <div className="checklist">
              {card.tasks?.filter(task => task.text).map(task => <label key={task.id} className={task.done ? 'checked' : ''} onDoubleClick={event => event.stopPropagation()}>
                <input type="checkbox" checked={task.done} onChange={() => onCheck(task.id)} />
                <span className="check-box">{task.done && <Check size={11} strokeWidth={3} />}</span>
                <span>{task.text}</span>
              </label>)}
              {!card.tasks?.some(task => task.text) && <p className="card-body">Добавьте пункты</p>}
            </div> : card.table ? <TableCard table={card.table} /> : card.richText ? <RichPreview content={card.richText} /> : card.body ? <p data-inline-field="body" className="card-body">{card.body}</p> : card.kind === 'sticky' && <p className="card-body">Новый стикер</p>}
            {card.kind === 'link' && url && <span data-inline-field="url" className="link-domain">{url.hostname.replace(/^www\./, '')}</span>}
          </div>
          {card.kind === 'link' && url && <a className="link-open" href={url.href} target="_blank" rel="noreferrer" aria-label="Открыть ссылку" onDoubleClick={event => event.stopPropagation()}><ArrowUpRight size={17} /></a>}
          {card.attachment && <AttachmentDownload file={card.attachment} />}
          {card.kind === 'image' && <OriginalDownload source={source} name={card.image instanceof File ? card.image.name : ''} />}
        </div>
      </>}
      {selected && !connecting && !edit && !card.locked && card.kind !== 'group' && <button className="resize-handle" aria-label="Изменить размер" title="Изменить размер" onPointerDown={onResize} onDoubleClick={event => event.stopPropagation()} />}
    </article>
  )
}
