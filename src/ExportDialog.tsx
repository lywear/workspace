import { LocalizedError, t } from './language'
import { useState } from 'react'
import { Download } from 'lucide-react'
import { GlassSelect } from './GlassSelect'
import { WorkspaceDialog } from './ProductivityDialogs'
import { downloadBlob } from './download'
import { exportObjects, type ExportFormat } from './boardExport'
import type { Board, Card } from './model'

export default function ExportDialog({ board, cards, world, selected, close }: {
  board: Board; cards: Card[]; world: HTMLElement; selected: boolean; close: () => void
}) {
  const [format, setFormat] = useState<ExportFormat>('png')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = selected ? t('exportSelection') : t('exportBoard')

  async function download() {
    setBusy(true); setError('')
    try {
      const blob = await exportObjects(board, cards, world, format)
      const name = board.name.trim().replace(/[<>:"/\\|?*]/g, ' ').slice(0, 100) || 'Workspace'
      downloadBlob(blob, `${name}${selected ? t('selectionSuffix') : ''}.${format}`)
      close()
    } catch (exception) {
      setError(t(exception instanceof LocalizedError ? exception.key : 'couldNotExportTheFile'))
      setBusy(false)
    }
  }

  return <WorkspaceDialog title={title} icon={<Download size={17} />} close={() => { if (!busy) close() }} className="board-export-dialog">
    <div className="settings-content">
      <div className="setting-row"><span>{t('fileFormat')}</span>
        <GlassSelect<ExportFormat> label={t('exportFormat')} value={format} options={[{ value: 'png', label: t('pngImage') }, { value: 'pdf', label: t('pdfDocument') }]} change={setFormat} disabled={busy} />
      </div>
      <p className="settings-status">{cards.length ? t('objectCount', cards.length) : t('emptyBoardExport')}</p>
      {error && <p className="field-error" role="alert">{error}</p>}
      <footer className="backup-actions">
        <button type="button" className="button" disabled={busy} onClick={close}>{t('cancel')}</button>
        <button type="button" className="button primary" disabled={busy || !cards.length} onClick={() => void download()}>
          <Download size={16} /> {busy ? t('preparingFile') : t('download')}
        </button>
      </footer>
    </div>
  </WorkspaceDialog>
}
