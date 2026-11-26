import { graphic, type ArtSettings, type ArtTool } from './artwork'
import type { Card } from './model'
import { GlassSelect } from './GlassSelect'

const brushes = [{ value: 'brush', label: 'Кисть' }, { value: 'marker', label: 'Маркер' }, { value: 'eraser', label: 'Ластик' }] as const
const shapes = [{ value: 'rectangle', label: 'Прямоугольник' }, { value: 'rounded', label: 'Скруглённый' }, { value: 'circle', label: 'Круг' },
  { value: 'ellipse', label: 'Эллипс' }, { value: 'triangle', label: 'Треугольник' }] as const
const arrows = [{ value: 'none', label: 'Линия' }, { value: 'end', label: 'Стрелка вперёд' },
  { value: 'start', label: 'Стрелка назад' }, { value: 'both', label: 'Две стрелки' }] as const

export function Graphic({ card }: { card: Card }) {
  const art = card.art!
  const shape = graphic(card)
  return <svg className="art-graphic" viewBox={`0 0 ${card.w} ${card.h}`} aria-hidden="true" preserveAspectRatio="none">
    <g stroke={art.color} strokeWidth={art.width} strokeLinecap="round" strokeLinejoin="round" opacity={art.mode === 'marker' ? .35 : 1}>
      <path d={shape.path} fill={shape.fill} strokeDasharray={art.mode === 'line' && art.dashed ? `${art.width * 3} ${art.width * 2}` : undefined} />
      {shape.arrows && <path d={shape.arrows} fill="none" />}
    </g>
  </svg>
}

export function ArtControls({ tool, settings, update, save, cancel }: {
  tool: ArtTool; settings: ArtSettings; update: (settings: ArtSettings) => void; save?: () => void; cancel?: () => void
}) {
  const eraser = tool === 'draw' && settings.brush === 'eraser'
  return <div className="art-controls" role="group" aria-label={save ? 'Параметры объекта' : 'Настройки инструмента'}>
    {tool === 'draw' && !save && <GlassSelect label="Инструмент рисования" value={settings.brush} options={brushes} change={brush => {
      update({ ...settings, brush, width: brush === 'marker' ? 15 : brush === 'eraser' ? 14 : 3 })
    }} />}
    {tool === 'shape' && <GlassSelect label="Фигура" value={settings.shape} options={shapes} change={shape => update({ ...settings, shape })} />}
    {!eraser && <input type="color" aria-label="Цвет линии" title="Цвет линии" value={settings.color} onChange={event => update({ ...settings, color: event.target.value })} />}
    <label className="art-width"><span>{eraser ? 'Размер' : 'Толщина'}</span>
      <input type="number" aria-label={eraser ? 'Размер ластика' : 'Толщина линии'} min={1} max={40} value={settings.width} onChange={event => {
        const width = Number(event.target.value)
        if (Number.isFinite(width)) update({ ...settings, width: Math.max(1, Math.min(40, width)) })
      }} />
    </label>
    {tool === 'shape' && <>
      <label><input type="checkbox" checked={settings.filled} onChange={event => update({ ...settings, filled: event.target.checked })} /> Заливка</label>
      {settings.filled && <input type="color" aria-label="Цвет заливки" title="Цвет заливки" value={settings.fill} onChange={event => update({ ...settings, fill: event.target.value })} />}
    </>}
    {tool === 'line' && <>
      <label><input type="checkbox" checked={settings.dashed} onChange={event => update({ ...settings, dashed: event.target.checked })} /> Пунктир</label>
      <GlassSelect label="Направление стрелки" value={settings.arrows} options={arrows} change={arrows => update({ ...settings, arrows })} />
    </>}
    {save && <><button type="button" className="button" onClick={cancel}>Отмена</button><button type="button" className="button primary" onClick={save}>Применить</button></>}
  </div>
}
