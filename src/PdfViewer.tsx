import { t } from './language'
import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Expand, Minimize2, Minus, Plus } from 'lucide-react'
import { GlobalWorkerOptions, getDocument, type PDFDocumentLoadingTask, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { MediaDialog } from './MediaDialog'
import { AttachmentDownload } from './CardMedia'

GlobalWorkerOptions.workerSrc = worker
const assets = new URL(import.meta.env.BASE_URL + 'pdf-assets/', location.href).href

export default function PdfViewer({ file, close, initialFull = false }: { file: File; close: () => void; initialFull?: boolean }) {
  const [document, setDocument] = useState<PDFDocumentProxy>()
  const [page, setPage] = useState(1)
  const [scale, setScale] = useState(1)
  const [error, setError] = useState('')
  const [lastDraw, setLastDraw] = useState('')
  const [full, setFull] = useState(initialFull)
  const paper = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const key = `${page}:${scale}`

  useEffect(() => {
    let stopped = false
    let task: PDFDocumentLoadingTask | undefined
    async function open() {
      try {
        const data = new Uint8Array(await file.arrayBuffer())
        if (stopped) return
        task = getDocument({
          data, enableXfa: false, cMapPacked: true,
          cMapUrl: assets + 'cmaps/', standardFontDataUrl: assets + 'standard_fonts/',
          wasmUrl: assets + 'wasm/', iccUrl: assets + 'iccs/',
        })
        const next = await task.promise
        if (!stopped) setDocument(next)
      } catch (exception) {
        if (!stopped) setError(exception instanceof Error && exception.name === 'PasswordException'
          ? t('thisPdfIsPasswordProtected') : t('couldNotOpenThePdfCheckTheFile'))
      }
    }
    void open()
    return () => { stopped = true; void task?.destroy().catch(() => undefined) }
  }, [file])

  useEffect(() => {
    if (!document) return
    let stopped = false
    let task: RenderTask | undefined
    const root = paper.current!
    async function paint(pdf: PDFDocumentProxy) {
      try {
        const sheet = await pdf.getPage(page)
        if (stopped) return
        const viewport = sheet.getViewport({ scale })
        const factor = Math.min(window.devicePixelRatio || 1, Math.sqrt(18_000_000 / (viewport.width * viewport.height)))
        const surface = window.document.createElement('canvas')
        surface.width = Math.max(1, Math.floor(viewport.width * factor))
        surface.height = Math.max(1, Math.floor(viewport.height * factor))
        surface.style.width = `${viewport.width}px`
        surface.style.height = `${viewport.height}px`
        surface.setAttribute('aria-label', t('pageNumber', page))
        task = sheet.render({ canvas: surface, viewport, transform: factor === 1 ? undefined : [factor, 0, 0, factor, 0, 0] })
        await task.promise
        if (!stopped) { root.replaceChildren(surface); setLastDraw(key) }
      } catch {
        if (!stopped) setError(t('couldNotDisplayThePdfPage'))
      }
    }
    void paint(document)
    return () => { stopped = true; task?.cancel() }
  }, [document, page, scale, key])

  function turn(next: number) {
    if (!document) return
    setError('')
    setPage(Math.max(1, Math.min(document.numPages, next)))
    scroller.current?.scrollTo(0, 0)
  }

  function zoom(by: number) {
    setError('')
    setScale(value => Math.max(.5, Math.min(3, value + by)))
  }

  return <MediaDialog title={file.name} close={close} full={full}>
    <div className="pdf-toolbar" onKeyDown={event => {
      if ((event.target as Element).closest('input')) return
      if (event.key === 'PageDown') { event.preventDefault(); turn(page + 1) }
      if (event.key === 'PageUp') { event.preventDefault(); turn(page - 1) }
    }}>
      <button className="icon-button" type="button" aria-label={t('previousPage')} disabled={!document || page === 1} onClick={() => turn(page - 1)}><ChevronLeft size={17} /></button>
      <form onSubmit={event => {
        event.preventDefault()
        const field = event.currentTarget.elements.namedItem('page') as HTMLInputElement
        if (Number.isInteger(field.valueAsNumber)) turn(field.valueAsNumber)
        field.value = String(Math.min(document?.numPages ?? 1, Math.max(1, field.valueAsNumber || page)))
      }}>
        <input key={page} name="page" type="number" defaultValue={page} min="1" disabled={!document} aria-label={t('pdfPage')} /> <span>/ {document?.numPages ?? '—'}</span>
      </form>
      <button className="icon-button" type="button" aria-label={t('nextPage')} disabled={!document || page >= document.numPages} onClick={() => turn(page + 1)}><ChevronRight size={17} /></button>
      <span className="media-divider" />
      <button className="icon-button" type="button" aria-label={t('zoomOutOnPdf')} disabled={scale <= .5} onClick={() => zoom(-.25)}><Minus size={16} /></button>
      <button type="button" className="pdf-scale" aria-label={t('resetPdfZoom')} onClick={() => setScale(1)}>{Math.round(scale * 100)}%</button>
      <button className="icon-button" type="button" aria-label={t('zoomInOnPdf')} disabled={scale >= 3} onClick={() => zoom(.25)}><Plus size={16} /></button>
      <span className="media-divider" />
      <button type="button" className="icon-button" aria-label={full ? t('exitExpandedView') : t('expandPdf')} aria-pressed={full} onClick={() => setFull(!full)}>
        {full ? <Minimize2 size={16} /> : <Expand size={16} />}
      </button>
      <AttachmentDownload file={file} />
    </div>
    <div className="pdf-view" ref={scroller} tabIndex={0} aria-label={t('pageView')} onKeyDown={event => {
      if (event.key === 'PageDown' || event.key === 'PageUp') { event.preventDefault(); turn(page + (event.key === 'PageDown' ? 1 : -1)) }
      if (event.key === '+' || event.key === '-') { event.preventDefault(); zoom(event.key === '+' ? .25 : -.25) }
    }}>
      {!error && lastDraw !== key && <p className="media-status" role="status">{t('loadingPage')}</p>}
      {error && <p className="media-status field-error" role="alert">{error}</p>}
      <div ref={paper} className="pdf-paper" />
    </div>
  </MediaDialog>
}
