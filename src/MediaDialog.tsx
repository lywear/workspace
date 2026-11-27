import { t } from './language'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function MediaDialog({ title, close, full = false, children }: { title: string; close: () => void; full?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="media-dialog" data-overlay data-full={full} aria-label={title} onCancel={event => { event.preventDefault(); close() }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      close()
    }}>
    <header><h2>{title}</h2><button type="button" className="icon-button" aria-label={t('closePreview')} onClick={close}><X size={19} /></button></header>
    {children}
  </dialog>
}
