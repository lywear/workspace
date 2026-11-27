import { useEffect, useRef, useState } from 'react'
import { Archive, Download, HardDrive, PanelTop, Settings2, Upload } from 'lucide-react'
import { GlassSelect } from './GlassSelect'
import { WorkspaceDialog } from './ProductivityDialogs'
import { dockEdges, readDockEdge, writeDockEdge, type DockEdge } from './ToolSettingsDock'
import { makeBackup, readBackup, type WorkspaceSnapshot } from './workspaceBackup'
import { downloadBlob } from './download'
import { accents, themes, type Appearance } from './preferences'

const themeLabels = { graphite: 'Графитовая', light: 'Светлая' }
const accentLabels = { neutral: 'Нейтральный', blue: 'Синий', mint: 'Мятный', violet: 'Фиолетовый', amber: 'Янтарный' }

export default function DataSettings({ close, snap, setSnap, snapshot, restore, appearance, setAppearance }: {
  appearance: Appearance; setAppearance: (value: Appearance) => void
  close: () => void; snap: boolean; setSnap: (enabled: boolean) => void
  snapshot: () => WorkspaceSnapshot; restore: (backup: WorkspaceSnapshot, restorePreferences: boolean) => Promise<void>
}) {
  const upload = useRef<HTMLInputElement>(null)
  const [dock, setDock] = useState(readDockEdge)
  const [usage, setUsage] = useState<number>()
  const [activity, setActivity] = useState<'export' | 'read' | 'restore'>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState<WorkspaceSnapshot>()
  const [restoreOptions, setRestoreOptions] = useState(false)
  useEffect(() => {
    void navigator.storage?.estimate().then(result => setUsage(result.usage)).catch(() => undefined)
  }, [message])
  const size = usage === undefined ? '' : new Intl.NumberFormat('ru', { maximumFractionDigits: 1 }).format(usage / 1024 ** 2) + ' МБ'
  const busy = Boolean(activity)

  async function pack() {
    setActivity('export'); setMessage(''); setError('')
    try {
      const blob = await makeBackup(snapshot())
      downloadBlob(blob, `Workspace-${new Date().toISOString().slice(0, 10)}.zip`)
      setMessage('Резервная копия готова')
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Не удалось создать резервную копию')
    } finally { setActivity(undefined) }
  }

  async function openFile(file: File) {
    setActivity('read'); setMessage(''); setError(''); setPending(undefined); setRestoreOptions(false)
    try { setPending(await readBackup(file)) }
    catch (exception) {
      const text = exception instanceof Error ? exception.message : ''
      setError(/^[А-Яа-яЁё]/.test(text) ? text : 'Не удалось прочитать архив. Выберите резервную копию Workspace.')
    } finally { setActivity(undefined) }
  }

  async function apply() {
    if (!pending) return
    setActivity('restore'); setMessage(''); setError('')
    try {
      await restore(pending, restoreOptions)
      if (restoreOptions) setDock(pending.preferences.dock)
      setMessage(`Добавлено досок: ${pending.workspace.boards.length}. Текущие доски сохранены.`)
      setPending(undefined)
    } catch {
      setError('Восстановление не завершилось. Текущие доски сохранены.')
    } finally { setActivity(undefined) }
  }

  return <WorkspaceDialog title="Настройки Workspace" icon={<Settings2 size={17} />} close={() => { if (!busy) close() }} className="workspace-settings">
    <div className="settings-content">
      <section aria-labelledby="appearance-settings">
        <h3 id="appearance-settings">Оформление</h3>
        <div className="setting-row"><span>Тема</span>
          <GlassSelect label="Тема" value={appearance.theme} options={themes.map(value => ({ value, label: themeLabels[value] }))}
            change={theme => setAppearance({ ...appearance, theme })} disabled={busy} />
        </div>
        <div className="setting-row"><span>Акцентный цвет</span>
          <GlassSelect label="Акцентный цвет" value={appearance.accent} options={accents.map(value => ({ value, label: accentLabels[value] }))}
            change={accent => setAppearance({ ...appearance, accent })} disabled={busy} />
        </div>
      </section>
      <section aria-labelledby="display-settings">
        <h3 id="display-settings"><PanelTop size={15} /> Управление</h3>
        <div className="setting-row"><span>Панель настроек инструмента</span>
          <GlassSelect<DockEdge> label="Положение настроек инструмента" value={dock} options={dockEdges.map(item => ({ value: item.edge, label: item.label }))}
            change={edge => { setDock(edge); writeDockEdge(edge) }} disabled={busy} />
        </div>
        <label className="setting-row">Привязка объектов<input type="checkbox" checked={snap} disabled={busy} onChange={event => setSnap(event.target.checked)} /></label>
      </section>
      <section aria-labelledby="storage-settings">
        <h3 id="storage-settings"><HardDrive size={15} /> Локальное хранилище{size && <span>{size}</span>}</h3>
        <div className="backup-actions">
          <button type="button" className="button" disabled={busy} onClick={() => void pack()}><Download size={15} /> Скачать резервную копию</button>
          <button type="button" className="button" disabled={busy} onClick={() => upload.current?.click()}><Upload size={15} /> Выбрать архив</button>
          <input type="file" ref={upload} accept=".zip,application/zip" hidden aria-label="Файл резервной копии" onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void openFile(file)
          }} />
        </div>
      </section>
      {pending && <section className="backup-confirm" aria-labelledby="backup-preview">
        <h3 id="backup-preview"><Archive size={16} /> Архив Workspace</h3>
        <p>Досок в архиве: {pending.workspace.boards.length}. Шаблонов: {pending.workspace.templates?.length ?? 0}.</p>
        <p>Восстановленные доски добавятся к текущим.</p>
        <label><input type="checkbox" checked={restoreOptions} disabled={busy} onChange={event => setRestoreOptions(event.target.checked)} /> Применить настройки из архива</label>
        <div className="backup-actions">
          <button type="button" className="button" disabled={busy} onClick={() => setPending(undefined)}>Отмена</button>
          <button type="button" className="button primary" disabled={busy} onClick={() => void apply()}>Восстановить как копии</button>
        </div>
      </section>}
      {(error || activity || message) && <p className={error ? 'field-error' : 'settings-status'} role={error ? 'alert' : 'status'}>
        {error || (activity === 'export' ? 'Собираем резервную копию…' : activity === 'read' ? 'Проверяем архив…' : activity === 'restore' ? 'Записываем копии…' : message)}
      </p>}
    </div>
  </WorkspaceDialog>
}
