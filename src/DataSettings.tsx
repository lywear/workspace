import { languages, LocalizedError, t, type Language, type MessageKey } from './language'
import { useEffect, useRef, useState } from 'react'
import { Archive, Compass, Download, HardDrive, PanelTop, Settings2, Upload } from 'lucide-react'
import { GlassSelect } from './GlassSelect'
import { WorkspaceDialog } from './ProductivityDialogs'
import { dockEdges, readDockEdge, writeDockEdge, type DockEdge } from './ToolSettingsDock'
import { makeBackup, readBackup, type WorkspaceSnapshot } from './workspaceBackup'
import { downloadBlob } from './download'
import { accents, themes, type Appearance } from './preferences'

const languageLabels = { ru: 'russian', en: 'english' } as const

export default function DataSettings({ close, snap, setSnap, snapshot, restore, appearance, setAppearance, language, setLanguage, welcomeAction }: {
  welcomeAction: { label: string; run: () => void }
  language: Language; setLanguage: (value: Language) => void
  appearance: Appearance; setAppearance: (value: Appearance) => void
  close: () => void; snap: boolean; setSnap: (enabled: boolean) => void
  snapshot: () => WorkspaceSnapshot; restore: (backup: WorkspaceSnapshot, restorePreferences: boolean) => Promise<void>
}) {
  const upload = useRef<HTMLInputElement>(null)
  const [dock, setDock] = useState(readDockEdge)
  const [usage, setUsage] = useState<number>()
  const [activity, setActivity] = useState<'export' | 'read' | 'restore'>()
  const [message, setMessage] = useState<{ key: MessageKey; count?: number }>()
  const [error, setError] = useState<MessageKey>()
  const [pending, setPending] = useState<WorkspaceSnapshot>()
  const [restoreOptions, setRestoreOptions] = useState(false)
  useEffect(() => {
    void navigator.storage?.estimate().then(result => setUsage(result.usage)).catch(() => undefined)
  }, [message])
  const size = usage === undefined ? '' : new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(usage / 1024 ** 2) + ` ${t('megabytes')}`
  const busy = Boolean(activity)

  async function pack() {
    setActivity('export'); setMessage(undefined); setError(undefined)
    try {
      const blob = await makeBackup(snapshot())
      downloadBlob(blob, `Workspace-${new Date().toISOString().slice(0, 10)}.zip`)
      setMessage({ key: 'backupIsReady' })
    } catch (exception) {
      setError(exception instanceof LocalizedError ? exception.key : 'couldNotCreateTheBackup')
    } finally { setActivity(undefined) }
  }

  async function openFile(file: File) {
    setActivity('read'); setMessage(undefined); setError(undefined); setPending(undefined); setRestoreOptions(false)
    try { setPending(await readBackup(file)) }
    catch (exception) {
      setError(exception instanceof LocalizedError ? exception.key : 'backupReadFailed')
    } finally { setActivity(undefined) }
  }

  async function apply() {
    if (!pending) return
    setActivity('restore'); setMessage(undefined); setError(undefined)
    try {
      await restore(pending, restoreOptions)
      if (restoreOptions) setDock(pending.preferences.dock)
      setMessage({ key: 'backupRestored', count: pending.workspace.boards.length })
      setPending(undefined)
    } catch {
      setError('backupRestoreFailed')
    } finally { setActivity(undefined) }
  }

  return <WorkspaceDialog title={t('workspaceSettings')} icon={<Settings2 size={17} />} close={() => { if (!busy) close() }} className="workspace-settings">
    <div className="settings-content">
      <section aria-labelledby="appearance-settings">
        <h3 id="appearance-settings">{t('appearance')}</h3>
        <div className="setting-row"><span>{t('language')}</span>
          <GlassSelect label={t('language')} value={language} options={languages.map(value => ({ value, label: t(languageLabels[value]) }))}
            change={setLanguage} disabled={busy} />
        </div>
        <div className="setting-row"><span>{t('theme')}</span>
          <GlassSelect label={t('theme')} value={appearance.theme} options={themes.map(value => ({ value, label: t(value) }))}
            change={theme => setAppearance({ ...appearance, theme })} disabled={busy} />
        </div>
        <div className="setting-row"><span>{t('accentColor')}</span>
          <GlassSelect label={t('accentColor')} value={appearance.accent} options={accents.map(value => ({ value, label: t(value) }))}
            change={accent => setAppearance({ ...appearance, accent })} disabled={busy} />
        </div>
      </section>
      <section aria-labelledby="display-settings">
        <h3 id="display-settings"><PanelTop size={15} /> {t('controls')}</h3>
        <div className="setting-row"><span>{t('toolSettingsPanel')}</span>
          <GlassSelect<DockEdge> label={t('toolSettingsPlacement')} value={dock} options={dockEdges.map(item => ({ value: item.edge, label: t(item.label) }))}
            change={edge => { setDock(edge); writeDockEdge(edge) }} disabled={busy} />
        </div>
        <label className="setting-row">{t('snapObjects')}<input type="checkbox" checked={snap} disabled={busy} onChange={event => setSnap(event.target.checked)} /></label>
      </section>
      <section aria-labelledby="welcome-settings">
        <h3 id="welcome-settings"><Compass size={15} /> {t('welcomeSettings')}</h3>
        <div className="backup-actions">
          <button type="button" className="button" disabled={busy} onClick={welcomeAction.run}>{welcomeAction.label}</button>
        </div>
      </section>
      <section aria-labelledby="storage-settings">
        <h3 id="storage-settings"><HardDrive size={15} /> {t('localStorage')}{size && <span>{size}</span>}</h3>
        <div className="backup-actions">
          <button type="button" className="button" disabled={busy} onClick={() => void pack()}><Download size={15} /> {t('downloadBackup')}</button>
          <button type="button" className="button" disabled={busy} onClick={() => upload.current?.click()}><Upload size={15} /> {t('chooseArchive')}</button>
          <input type="file" ref={upload} accept=".zip,application/zip" hidden aria-label={t('backupFile')} onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void openFile(file)
          }} />
        </div>
      </section>
      {pending && <section className="backup-confirm" aria-labelledby="backup-preview">
        <h3 id="backup-preview"><Archive size={16} /> {t('workspaceArchive')}</h3>
        <p>{t('backupContents', pending.workspace.boards.length, pending.workspace.templates?.length ?? 0)}</p>
        <p>{t('backupRestoreCopiesHint')}</p>
        <label><input type="checkbox" checked={restoreOptions} disabled={busy} onChange={event => setRestoreOptions(event.target.checked)} /> {t('applyPreferencesFromArchive')}</label>
        <div className="backup-actions">
          <button type="button" className="button" disabled={busy} onClick={() => setPending(undefined)}>{t('cancel')}</button>
          <button type="button" className="button primary" disabled={busy} onClick={() => void apply()}>{t('restoreAsCopies')}</button>
        </div>
      </section>}
      {(error || activity || message) && <p className={error ? 'field-error' : 'settings-status'} role={error ? 'alert' : 'status'}>
        {error ? t(error) : (activity === 'export' ? t('creatingBackup') : activity === 'read' ? t('checkingArchive') : activity === 'restore' ? t('savingCopies') : message && t(message.key, ...(message.count === undefined ? [] : [message.count])))}
      </p>}
    </div>
  </WorkspaceDialog>
}
