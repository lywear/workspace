import { t } from './language'
import { useState } from 'react'
import type { Card } from './model'

export const validSwatch = (color: string) => /^#[\dA-F]{6}$/i.test(color.trim())

export function PaletteCard({ card }: { card: Card }) {
  const [message, setMessage] = useState('')
  return <div className="palette-card">
    <h2 data-inline-field="title">{card.title || t('palette')}</h2>
    <div className="palette-swatches">
      {card.swatches?.map((color, index) => <button type="button" key={index} title={t('copyColor', color)}
        aria-label={t('copyColor', color)} onDoubleClick={event => event.stopPropagation()} onClick={() => {
          navigator.clipboard.writeText(color).then(() => setMessage(t('colorCopied', color)), () => setMessage(t('couldNotCopy')))
        }}>
        <span style={{ background: color }} /><code>{color.toUpperCase()}</code>
      </button>)}
    </div>
    <div className="palette-status" aria-live="polite">{message}</div>
  </div>
}
