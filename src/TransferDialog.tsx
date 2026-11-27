import { useState } from 'react'
import { FolderInput } from 'lucide-react'
import { WorkspaceDialog } from './ProductivityDialogs'
import { GlassSelect } from './GlassSelect'
import type { Board } from './model'
import type { TransferMode } from './boardTransfer'

export function TransferDialog({ boards, count, mode, close, submit }: {
  boards: Board[]; count: number; mode: TransferMode; close: () => void; submit: (id: string) => void
}) {
  const [destination, setDestination] = useState(boards[0]?.id ?? '')
  const title = mode === 'move' ? 'Переместить на доску' : 'Копировать на доску'
  return <WorkspaceDialog title={title} icon={<FolderInput size={17} />} close={close}>
    <form className="settings-content" onSubmit={event => { event.preventDefault(); if (destination) submit(destination) }}>
      <div className="setting-row"><span>Доска назначения</span>
        <GlassSelect label="Доска назначения" value={destination} options={boards.map(item => ({ value: item.id, label: item.name }))} change={setDestination} />
      </div>
      <p className="settings-status">Материалов: {count}</p>
      <footer className="backup-actions">
        <button type="button" className="button" onClick={close}>Отмена</button>
        <button type="submit" className="button primary" disabled={!destination}>{mode === 'move' ? 'Переместить' : 'Копировать'}</button>
      </footer>
    </form>
  </WorkspaceDialog>
}
