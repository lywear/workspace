import { useState } from 'react'
import type { Card } from './model'

export const validSwatch = (color: string) => /^#[\dA-F]{6}$/i.test(color.trim())

export function PaletteCard({ card }: { card: Card }) {
  const [message, setMessage] = useState('')
  return <div className="palette-card">
    <h2 data-inline-field="title">{card.title || 'Палитра'}</h2>
    <div className="palette-swatches">
      {card.swatches?.map((color, index) => <button type="button" key={index} title={`Копировать ${color}`}
        aria-label={`Копировать ${color}`} onDoubleClick={event => event.stopPropagation()} onClick={() => {
          navigator.clipboard.writeText(color).then(() => setMessage(`Скопирован ${color}`), () => setMessage('Не удалось скопировать'))
        }}>
        <span style={{ background: color }} /><code>{color.toUpperCase()}</code>
      </button>)}
    </div>
    <div className="palette-status" aria-live="polite">{message}</div>
  </div>
}
