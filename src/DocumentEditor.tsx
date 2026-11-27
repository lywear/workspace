import { t } from './language'
import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { FileText, X } from 'lucide-react'
import type { Card } from './model'
import { plainRichText } from './richText'

export const RichEditor = lazy(() => import('./RichEditor'))

export function DocumentEditor({ card, save, cancel }: { card: Card; save: (card: Card) => void; cancel: () => void }) {
  const [draft, setDraft] = useState(card)
  const [initial] = useState(() => card.richText ?? plainRichText(card.body))
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    const surface = dialog.current!
    surface.showModal()
    title.current?.focus({ preventScroll: true })
    return () => surface.close()
  }, [])
  return <dialog ref={dialog} className="document-editor" data-overlay aria-label={t('documentEditor')} onCancel={event => {
    event.preventDefault()
    cancel()
  }}>
    <form onSubmit={event => { event.preventDefault(); save({ ...draft, title: draft.title.trim() }) }}
      onKeyDownCapture={event => {
        if (event.nativeEvent.isComposing || (event.target as Element).closest('.rich-link')) return
        if (event.key === 'Escape' && !(event.target as Element).closest('.glass-select')?.querySelector('[aria-expanded=true]')) {
          event.preventDefault()
          event.stopPropagation()
          cancel()
        }
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); event.currentTarget.requestSubmit() }
      }}>
      <header><FileText size={17} /><span>{t('document')}</span><button type="button" onClick={cancel} className="icon-button" aria-label={t('closeDocument')}><X size={18} /></button></header>
      <label className="visually-hidden" htmlFor="document-title">{t('documentTitle')}</label>
      <input id="document-title" ref={title} placeholder={t('documentTitle')} value={draft.title} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} />
      <Suspense fallback={<span role="status" className="document-load">{t('loadingEditor')}</span>}>
        <RichEditor value={initial} onChange={(richText, body) => setDraft(current => ({ ...current, richText, body }))} />
      </Suspense>
      <footer><button type="button" className="button" onClick={cancel}>{t('cancel')}</button><button type="submit" className="button primary">{t('done')}</button></footer>
    </form>
  </dialog>
}
