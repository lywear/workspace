import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowUpRight, Check, ImagePlus, Pencil, Plus, Trash2, X } from 'lucide-react'
import { kinds, safeUrl, uid, type Card } from './model'
import { kindIcons } from './icons'

export function useImage(image: Card['image']) {
  const [source, setSource] = useState('')
  useEffect(() => {
    if (!(image instanceof Blob)) return
    const url = URL.createObjectURL(image)
    setSource(url)
    return () => URL.revokeObjectURL(url)
  }, [image])
  return typeof image === 'string' ? image : image ? source : ''
}

export function CanvasCard({ card, selected, connecting, onPointer, onResize, onEdit, onRemove, onCheck }: {
  card: Card
  selected: boolean
  connecting: boolean
  onPointer: (event: PointerEvent) => void
  onResize: (event: PointerEvent) => void
  onEdit: () => void
  onRemove: () => void
  onCheck: (id: string) => void
}) {
  const Icon = kindIcons[card.kind]
  const source = useImage(card.image)
  const url = safeUrl(card.url)
  return (
    <article className={`card card-${card.kind}${selected ? ' selected' : ''}${connecting ? ' connecting' : ''}`}
      style={{ left: card.x, top: card.y, width: card.w, height: card.h }}
      onPointerDown={onPointer} onDoubleClick={onEdit} aria-label={card.title || kinds[card.kind]}>
      <header className="card-kicker"><Icon size={14} /><span>{kinds[card.kind]}</span></header>
      {selected && !connecting && <div className="card-actions" onDoubleClick={event => event.stopPropagation()}>
        <button title="Редактировать карточку" aria-label="Редактировать карточку" onClick={onEdit}><Pencil size={15} /></button>
        <button title="Удалить карточку" aria-label="Удалить карточку" onClick={onRemove}><Trash2 size={15} /></button>
      </div>}
      {card.kind === 'image' && (source
        ? <img draggable={false} className="card-media" src={source} alt={card.title || 'Изображение на доске'} />
        : <div className="card-media image-empty"><ImagePlus size={27} /></div>)}
      <div className="card-content">
        {card.kind === 'link' && <div className="link-symbol"><Icon size={19} /></div>}
        <div className="card-copy">
          {(card.title || card.kind !== 'sticky') && <h2>{card.title || kinds[card.kind]}</h2>}
          {card.kind === 'checklist' ? <div className="checklist">
            {card.tasks?.filter(task => task.text).map(task => <label key={task.id} className={task.done ? 'checked' : ''} onDoubleClick={event => event.stopPropagation()}>
              <input type="checkbox" checked={task.done} onChange={() => onCheck(task.id)} />
              <span className="check-box">{task.done && <Check size={11} strokeWidth={3} />}</span>
              <span>{task.text}</span>
            </label>)}
            {!card.tasks?.some(task => task.text) && <p className="card-body">Добавьте пункты</p>}
          </div> : card.body ? <p className="card-body">{card.body}</p> : card.kind === 'sticky' && <p className="card-body">Новый стикер</p>}
          {card.kind === 'link' && url && <span className="link-domain">{url.hostname.replace(/^www\./, '')}</span>}
        </div>
        {card.kind === 'link' && url && <a className="link-open" href={url.href} target="_blank" rel="noreferrer" aria-label="Открыть ссылку" onDoubleClick={event => event.stopPropagation()}><ArrowUpRight size={17} /></a>}
      </div>
      {selected && !connecting && <button className="resize-handle" aria-label="Изменить размер" title="Изменить размер" onPointerDown={onResize} onDoubleClick={event => event.stopPropagation()} />}
    </article>
  )
}

export function CardEditor({ card, onSave, onClose }: {
  card: Card
  onSave: (card: Card) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(card)
  const [fileError, setFileError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const source = useImage(draft.image)
  const Icon = kindIcons[card.kind]
  useEffect(() => { dialog.current?.showModal() }, [])
  const update = (patch: Partial<Card>) => setDraft(current => ({ ...current, ...patch }))

  return <dialog ref={dialog} className="dialog" data-overlay onCancel={event => { event.preventDefault(); onClose() }}>
    <form onSubmit={event => {
      event.preventDefault()
      onSave({ ...draft, title: draft.title.trim(), tasks: draft.tasks?.filter(task => task.text.trim()) })
    }}>
      <div className="dialog-heading"><Icon size={19} /><h2>{kinds[card.kind]}</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Закрыть"><X size={17} /></button></div>
      <label className="field">Заголовок<input autoFocus value={draft.title} placeholder="Без названия" onChange={event => update({ title: event.target.value })} /></label>
      {card.kind === 'image' && <>
        {source && <img className="editor-image" src={source} alt="Предпросмотр" />}
        <label className="field">Файл<input type="file" accept="image/*" onChange={event => {
          const file = event.target.files?.[0]
          if (!file) return
          if (!file.type.startsWith('image/')) { setFileError('Выберите файл изображения'); return }
          setFileError('')
          update({ image: file })
        }} /></label>
        {fileError && <p className="field-error" role="alert">{fileError}</p>}
      </>}
      {card.kind === 'link' && <label className="field">Адрес<input value={draft.url ?? ''} placeholder="https://example.com" onChange={event => update({ url: event.target.value })} /></label>}
      {card.kind !== 'checklist' ? <label className="field">{card.kind === 'image' || card.kind === 'link' ? 'Описание' : 'Текст'}<textarea rows={card.kind === 'image' || card.kind === 'link' ? 2 : 4} value={draft.body} onChange={event => update({ body: event.target.value })} /></label>
        : <div className="field">Пункты
          {draft.tasks?.map((task, index) => <div className="task-editor" key={task.id}>
            <input aria-label={`Пункт ${index + 1}`} value={task.text} placeholder="Новый пункт" onChange={event => update({ tasks: draft.tasks?.map(item => item.id === task.id ? { ...item, text: event.target.value } : item) })} />
            <button type="button" className="icon-button" aria-label="Удалить пункт" onClick={() => update({ tasks: draft.tasks?.filter(item => item.id !== task.id) })}><Trash2 size={16} /></button>
          </div>)}
          <button type="button" className="button" onClick={() => update({ tasks: [...draft.tasks ?? [], { id: uid(), text: '', done: false }] })}><Plus size={15} /> Добавить пункт</button>
        </div>}
      <footer className="dialog-footer"><button type="button" className="button" onClick={onClose}>Отмена</button><button className="button primary" type="submit">Сохранить</button></footer>
    </form>
  </dialog>
}
