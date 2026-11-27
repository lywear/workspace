import { t } from './language'
import { Columns2, Plus, Rows3, X } from 'lucide-react'
import { uid, type TableData } from './model'

export function TableCard({ table, change }: { table: TableData; change?: (update: (table: TableData) => TableData) => void }) {
  const width = table.columns.reduce((total, column) => total + column.width, change ? 30 : 0)
  return <div className="table-content">
    {change && <div className="table-actions">
      <button type="button" className="inline-task-add" onClick={() => change(current => ({ ...current, rows: [...current.rows, { id: uid(), cells: {} }] }))}>
        <Rows3 size={14} /><Plus size={12} /> {t('row')}
      </button>
      <button type="button" className="inline-task-add" onClick={() => change(current => ({ ...current, columns: [...current.columns, { id: uid(), width: 96 }] }))}>
        <Columns2 size={14} /><Plus size={12} /> {t('tableColumn')}
      </button>
    </div>}
    <div className="table-viewport" data-wheel-local={change ? '' : undefined}>
      <table className="table-grid" style={{ width }} aria-label={change ? t('editTable') : t('tableContents')}>
        <colgroup>{table.columns.map(column => <col key={column.id} style={{ width: column.width }} />)}{change && <col style={{ width: 30 }} />}</colgroup>
        {change && <thead><tr>{table.columns.map((column, i) => <th key={column.id} scope="col"><div>
          <input type="number" min={56} max={640} step={1} defaultValue={column.width} title={t('columnWidthInPixels', i + 1)}
            aria-label={t('columnWidth', i + 1)} onBlur={event => { event.currentTarget.value = String(column.width) }}
            onChange={event => {
              const value = event.currentTarget.valueAsNumber
              if (!Number.isFinite(value)) return
              change(current => ({ ...current, columns: current.columns.map(item => item.id === column.id
                ? { ...item, width: Math.max(56, Math.min(640, Math.round(value))) } : item) }))
            }} />
          <button type="button" className="icon-button" disabled={table.columns.length === 1} aria-label={t('deleteColumn', i + 1)}
            onClick={() => change(current => ({ ...current, columns: current.columns.filter(item => item.id !== column.id),
              rows: current.rows.map(row => {
                const cells = { ...row.cells }
                delete cells[column.id]
                return { ...row, cells }
              }) }))}><X size={13} /></button>
        </div></th>)}<th scope="col" aria-label={t('rowActions')} /></tr></thead>}
        <tbody>{table.rows.map((row, r) => <tr key={row.id}>
          {table.columns.map((column, c) => <td key={column.id}>{change ? <input value={row.cells[column.id] ?? ''} aria-label={t('tableCell', r + 1, c + 1)}
            onChange={event => {
              const text = event.currentTarget.value
              change(current => ({ ...current, rows: current.rows.map(item => item.id === row.id
                ? { ...item, cells: { ...item.cells, [column.id]: text } } : item) }))
            }} /> : row.cells[column.id]}</td>)}
          {change && <td><button type="button" className="icon-button" disabled={table.rows.length === 1} aria-label={t('deleteRow', r + 1)}
            onClick={() => change(current => ({ ...current, rows: current.rows.filter(item => item.id !== row.id) }))}><X size={13} /></button></td>}
        </tr>)}</tbody>
      </table>
    </div>
    {!change && <span className="table-size">{table.rows.length} × {table.columns.length}</span>}
  </div>
}
