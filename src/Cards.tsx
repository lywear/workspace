import { WidgetCard } from './WidgetCard'
import { isWidgetKind, type WidgetData } from './widgets'
import { t } from './language'
import { useRef, type PointerEvent } from 'react'
import { ArrowUpRight, Check, ChevronDown, ChevronRight, Expand, ImagePlus, Link2, Lock } from 'lucide-react'
import { kindLabel, safeUrl, type Board, type Card } from './model'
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
import { MediaPlayer } from './MediaPlayer'
import { SmartEmbed } from './SmartEmbed'
import type { EmbedMetadata } from './embeds'

function fieldAt(target: EventTarget) {
  return target instanceof Element
    ? target.closest<HTMLElement>('[data-inline-field]')?.dataset.inlineField as InlineEdit['focus'] | undefined
    : undefined
}

export function CanvasCard({ card, cards, onWidgetChange, selected, connecting, edit, nested, erasing, childCount, onToggle, onOpen, onPdf, onEmbed, cacheEmbed, onPointer, onResize, onEdit, onCheck }: {
  card: Card
  cards: readonly Card[]
  onWidgetChange: (data: WidgetData) => void
  selected: boolean
  connecting: boolean
  edit?: InlineEdit
  nested?: Board
  erasing?: boolean
  childCount?: number
  onToggle?: () => void
  onOpen?: () => void
  onPdf?: () => void
  onEmbed: () => void
  cacheEmbed: (metadata: EmbedMetadata) => void
  onPointer: (event: PointerEvent) => void
  onResize: (event: PointerEvent) => void
  onEdit: (focus?: InlineEdit['focus']) => void
  onCheck: (id: string) => void
}) {
  const lastField = useRef<InlineEdit['focus'] | undefined>(undefined)
  const Icon = kindIcons[card.kind]
  const source = useImage(card.image)
  const url = safeUrl(card.url)
  const linkImage = card.kind === 'link' && safeUrl(card.linkPreview?.image)?.href
  const title = card.title || card.embedMetadata?.title || card.linkPreview?.title || url?.hostname.replace(/^www\./, '') || kindLabel(card.kind)
  const body = card.body || card.linkPreview?.description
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
      }} aria-label={title}>
      {!card.art && card.kind !== 'embed' && <header className="card-kicker"><Icon size={14} /><span>{(isContainer(card) || isWidgetKind(card.kind)) && !edit ? card.title || kindLabel(card.kind) : kindLabel(card.kind)}</span>
        {card.linkedNoteId && <Link2 size={13} aria-label={t('linkedNote')} />}
        {card.locked && <Lock size={12} aria-label={t('positionLocked')} />}
        {isContainer(card) && childCount !== undefined && <small>{childCount}</small>}
        {onToggle && !edit && <button type="button" className="container-toggle" aria-label={card.collapsed ? t('expandColumn') : t('collapseColumn')} aria-expanded={!card.collapsed}
          onDoubleClick={event => event.stopPropagation()} onClick={onToggle}>{card.collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}</button>}
      </header>}
      {card.art ? <Graphic card={card} /> : edit ? <InlineCardEditor card={card} edit={edit} /> : nested ? <>
        <BoardPreview board={nested} />
        <div className="nested-title"><h2>{nested.name}</h2><span>{nested.cards.length}</span></div>
      </> : isWidgetKind(card.kind) ? <WidgetCard card={card} cards={cards} onChange={onWidgetChange} /> : card.kind === 'palette' ? <PaletteCard card={card} /> : card.kind === 'embed' ? <SmartEmbed key={card.url} card={card} open={onEmbed} cache={cacheEmbed} /> : !isContainer(card) && <>
        {card.kind === 'image' && (source
          ? <CardImage className="card-media" source={source} annotations={card.imageAnnotations} view={card.imageView} alt={card.title || t('imageOnBoard')} />
          : <div className="card-media image-empty"><ImagePlus size={27} /></div>)}
        {(card.kind === 'video' || card.kind === 'audio') && card.attachment && <MediaPlayer key={card.attachment.name} file={card.attachment} video={card.kind === 'video'} />}
        {linkImage && <img key={linkImage} className="link-preview-image" src={linkImage} alt="" loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true }} />}
        <div className="card-content">
          {card.kind === 'link' && <div className="link-symbol"><Icon size={19} /></div>}
          <div className="card-copy">
            {(card.title || card.kind !== 'sticky') && <h2 data-inline-field="title">{title}</h2>}
            {card.attachment && <AttachmentMeta file={card.attachment} showName={card.title !== card.attachment.name} />}
            {card.kind === 'checklist' ? <div className="checklist">
              {card.tasks?.filter(task => task.text).map(task => <label key={task.id} className={task.done ? 'checked' : ''} onDoubleClick={event => event.stopPropagation()}>
                <input type="checkbox" checked={task.done} onChange={() => onCheck(task.id)} />
                <span className="check-box">{task.done && <Check size={11} strokeWidth={3} />}</span>
                <span>{task.text}</span>
              </label>)}
              {!card.tasks?.some(task => task.text) && <p className="card-body">{t('addChecklistItems')}</p>}
            </div> : card.table ? <TableCard table={card.table} /> : card.richText ? <RichPreview content={card.richText} /> : body ? <p data-inline-field="body" className="card-body">{body}</p> : card.kind === 'sticky' && <p className="card-body">{t('newStickyNote')}</p>}
            {card.kind === 'link' && url && <span data-inline-field="url" className="link-domain">{card.linkPreview?.site || url.hostname.replace(/^www\./, '')}</span>}
          </div>
          {card.kind === 'link' && url && <a className="link-open" href={url.href} target="_blank" rel="noreferrer" aria-label={t('openLink')} onDoubleClick={event => event.stopPropagation()}><ArrowUpRight size={17} /></a>}
          {onPdf && <button type="button" className="link-open" aria-label={t('viewPdf')} onDoubleClick={event => event.stopPropagation()} onClick={onPdf}><Expand size={17} /></button>}
          {card.attachment && <AttachmentDownload file={card.attachment} />}
          {card.kind === 'image' && <OriginalDownload source={source} name={card.image instanceof File ? card.image.name : ''} />}
        </div>
      </>}
      {selected && !connecting && !edit && !card.locked && card.kind !== 'group' && <button className="resize-handle" aria-label={t('resize')} title={t('resize')} onPointerDown={onResize} onDoubleClick={event => event.stopPropagation()} />}
    </article>
  )
}
