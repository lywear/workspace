import { isWidgetKind } from './widgets'
import { t } from './language'
import { Suspense, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ImagePlus, Plus, Type, X } from 'lucide-react'
import { uid, type Card } from './model'
import { validSwatch } from './PaletteCard'
import { isContainer } from './organization'
import { useImage } from './useImage'
import { ImageEditor } from './ImageEditor'
import { LinkMetadata } from './LinkMetadata'
import { RichEditor } from './DocumentEditor'
import { plainRichText } from './richText'
import { TableCard } from './TableCard'

export type InlineEdit = {
  focus: 'title' | 'body' | 'tasks' | 'url'
  save: (card: Card) => void
  cancel: () => void
  saveRef: RefObject<(() => void) | null>
}

export function InlineCardEditor({ card, edit }: {
  card: Card; edit: InlineEdit
}) {
  const [draft, setDraft] = useState(card)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const callbacks = useRef(edit)
  callbacks.current = edit
  const form = useRef<HTMLDivElement>(null)
  const upload = useRef<HTMLInputElement>(null)
  const end = useRef(false)
  const [nextTask, setNextTask] = useState('')
  const preview = useImage(draft.image)
  const [fileError, setFileError] = useState(false)
  const initialRich = useRef(card.richText)
  const [focusRich, setFocusRich] = useState(Boolean(card.richText && edit.focus === 'body'))

  useLayoutEffect(() => {
    const node = form.current!.closest('article')!
    const save = () => {
      if (end.current) return
      end.current = true
      const current = draftRef.current
      callbacks.current.save({
        ...current,
        title: current.title.trim(),
        h: card.kind === 'image' || card.kind === 'table' ? card.h : Math.max(card.h, node.offsetHeight, current.linkPreview?.image ? 222 : 0),
        tasks: current.tasks?.filter(task => task.text.trim()),
        url: current.url?.trim() || undefined,
        swatches: current.swatches?.filter(validSwatch).map(color => color.trim().toLowerCase()),
      })
    }
    const outside = (event: Event) => {
      if (event.target instanceof Node && !node.contains(event.target)) save()
    }
    callbacks.current.saveRef.current = save
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside, true)
    const preferred = form.current?.querySelector<HTMLElement>(`[data-editor-field="${callbacks.current.focus}"]`)
    const field = preferred ?? form.current?.querySelector<HTMLElement>('[data-editor-field="title"]')
    field?.focus({ preventScroll: true })
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      field.setSelectionRange(field.value.length, field.value.length)
    }
    return () => {
      callbacks.current.saveRef.current = null
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside, true)
    }
  }, [card.h, card.kind])

  useLayoutEffect(() => {
    if (!nextTask) return
    form.current?.querySelector<HTMLElement>(`[data-task-id="${CSS.escape(nextTask)}"]`)?.focus({ preventScroll: true })
  }, [nextTask, draft.tasks?.length])

  useLayoutEffect(() => {
    if (CSS.supports('field-sizing', 'content')) return
    form.current?.querySelectorAll('textarea').forEach(field => {
      field.style.height = 'auto'
      field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
    })
  }, [draft])

  function addTask(after: number) {
    const task = { id: uid(), text: '', done: false }
    setDraft(current => {
      const tasks = [...current.tasks ?? []]
      tasks.splice(after + 1, 0, task)
      return { ...current, tasks }
    })
    setNextTask(task.id)
  }

  return <div ref={form} className="inline-editor" aria-label={t('cardEditor')}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
      event.preventDefault()
      event.stopPropagation()
      end.current = true
      callbacks.current.cancel()
    }}>
    {card.kind === 'image' && <>
      {preview && <ImageEditor key={preview} source={preview} value={draft.imageView} annotations={draft.imageAnnotations}
        change={imageView => setDraft(current => ({ ...current, imageView }))}
        changeAnnotations={imageAnnotations => setDraft(current => ({ ...current, imageAnnotations }))} />}
      <input type="file" ref={upload} hidden accept="image/*" aria-label={t('replaceImage')} onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setFileError(!file.type.startsWith('image/'))
        if (file.type.startsWith('image/')) setDraft(current => ({ ...current, image: file, imageView: undefined, imageAnnotations: undefined }))
      }} />
      <button type="button" className="inline-task-add" onClick={() => upload.current?.click()}>
        <ImagePlus size={14} /> {t('replaceImage')}
      </button>
      {fileError && <span className="field-error" role="alert">{t('chooseAnImageFile')}</span>}
    </>}
    <input className="inline-title" aria-label={t('title')} data-editor-field="title" placeholder={t('title')}
      onKeyDown={event => {
        if (card.kind !== 'checklist' || event.key !== 'Enter' || event.nativeEvent.isComposing) return
        event.preventDefault()
        addTask((draft.tasks?.length ?? 0) - 1)
      }}
      value={draft.title} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} />
    {(card.kind === 'link' || card.kind === 'embed') && <>
      <input aria-label={t('address')} inputMode="url" data-editor-field="url" placeholder="https://"
        value={draft.url ?? ''} onChange={event => setDraft(current => ({ ...current, url: event.target.value, linkPreview: undefined, embedMetadata: undefined }))} />
      {card.kind === 'link' && <LinkMetadata url={draft.url} preview={draft.linkPreview} change={linkPreview => setDraft(current => ({ ...current, linkPreview }))} />}
    </>}
    {card.kind === 'note' && (initialRich.current ? <Suspense fallback={<span role="status">{t('loadingFormattingTools')}</span>}>
      <RichEditor value={initialRich.current} autofocus={focusRich} onChange={(richText, body) => setDraft(current => ({ ...current, richText, body }))} />
    </Suspense> : <>
      <textarea data-editor-field="body" aria-label={t('text')} rows={1} placeholder={t('writeSomething')} value={draft.body}
        onChange={event => setDraft(current => ({ ...current, body: event.target.value }))} />
      <button type="button" className="inline-task-add" onClick={() => {
        const richText = plainRichText(draft.body)
        initialRich.current = richText
        setFocusRich(true)
        setDraft(current => ({ ...current, richText }))
      }}><Type size={14} /> {t('formatting')}</button>
    </>)}
    {draft.table && <TableCard table={draft.table} change={update => setDraft(current => current.table ? { ...current, table: update(current.table) } : current)} />}
    {card.kind === 'palette' && <div className="inline-tasks" aria-label={t('paletteColors')}>
      {draft.swatches?.map((color, index) => <div className="inline-task palette-editor-row" key={index}>
        <span className="palette-chip" style={{ background: validSwatch(color) ? color : 'transparent' }} />
        <input aria-label={`HEX ${index + 1}`} placeholder="#RRGGBB" value={color} maxLength={7}
          onChange={event => setDraft(current => ({ ...current, swatches: current.swatches?.map((item, i) => i === index ? event.target.value : item) }))} />
        <button type="button" className="icon-button" aria-label={t('removeColor', index + 1)}
          onClick={() => setDraft(current => ({ ...current, swatches: current.swatches?.filter((_, i) => i !== index) }))}><X size={14} /></button>
      </div>)}
      <button type="button" className="inline-task-add" onClick={() => setDraft(current => ({ ...current, swatches: [...current.swatches ?? [], '#aaaaaa'] }))}><Plus size={14} /> {t('addColor')}</button>
    </div>}
    {card.kind === 'checklist' ? <div className="inline-tasks">
      {draft.tasks?.map((task, index) => <div className="inline-task" key={task.id}>
        <input type="checkbox" checked={task.done} aria-label={t('checkItem', index + 1)} onChange={() => {
          setDraft(current => ({ ...current, tasks: current.tasks?.map(item => item.id === task.id ? { ...item, done: !item.done } : item) }))
        }} />
        <textarea rows={1} data-editor-field="tasks" data-task-id={task.id} aria-label={t('itemNumber', index + 1)} placeholder={t('newItem')}
          value={task.text} onChange={event => setDraft(current => ({ ...current, tasks: current.tasks?.map(item => item.id === task.id ? { ...item, text: event.target.value } : item) }))}
          onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            addTask(index)
          }} />
        <button type="button" className="icon-button" aria-label={t('deleteItem', index + 1)} onClick={() => {
          setDraft(current => ({ ...current, tasks: current.tasks?.filter(item => item.id !== task.id) }))
          if (draft.tasks && draft.tasks.length > 1) setNextTask(draft.tasks[index > 0 ? index - 1 : 1].id)
          else form.current?.querySelector<HTMLButtonElement>('.inline-task-add')?.focus({ preventScroll: true })
        }}><X size={14} /></button>
      </div>)}
      <button type="button" className="inline-task-add" onClick={() => addTask((draft.tasks?.length ?? 0) - 1)}><Plus size={14} /> {t('addItem')}</button>
    </div> : !isWidgetKind(card.kind) && !isContainer(card) && !['board', 'palette', 'note', 'table'].includes(card.kind) && <textarea data-editor-field="body" aria-label={card.kind === 'sticky' ? t('text') : t('description')}
      rows={1} placeholder={card.kind === 'sticky' ? t('writeSomething') : t('description')}
      value={draft.body} onChange={event => setDraft(current => ({ ...current, body: event.target.value }))} />}
  </div>
}
