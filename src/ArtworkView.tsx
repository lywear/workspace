import { localizedOptions, t } from './language'
import { ArrowUpRight, Brush, Check, Circle, Ellipsis, Eraser, Highlighter, PaintBucket, RectangleHorizontal, Triangle, X } from 'lucide-react'
import { graphic, type ArtSettings, type ArtTool } from './artwork'
import type { Card } from './model'
import { GlassSelect } from './GlassSelect'

const brushes = [{ value: 'brush', label: 'brush' }, { value: 'marker', label: 'highlighter' }, { value: 'eraser', label: 'eraser' }] as const
const shapes = [{ value: 'rectangle', label: 'rectangle' }, { value: 'rounded', label: 'roundedRectangle' }, { value: 'circle', label: 'circle' },
  { value: 'ellipse', label: 'ellipse' }, { value: 'triangle', label: 'triangle' }] as const
const arrows = [{ value: 'none', label: 'line' }, { value: 'end', label: 'forwardArrow' },
  { value: 'start', label: 'backwardArrow' }, { value: 'both', label: 'arrowsAtBothEnds' }] as const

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
  const brushOptions = localizedOptions(brushes)
  const eraser = tool === 'draw' && settings.brush === 'eraser'
  const BrushIcon = { brush: Brush, marker: Highlighter, eraser: Eraser }[settings.brush]
  const ShapeIcon = { rectangle: RectangleHorizontal, rounded: RectangleHorizontal, circle: Circle, ellipse: Circle, triangle: Triangle }[settings.shape]
  return <div className="art-controls" role="group" aria-label={save ? t('objectSettings') : t('toolSettings')}>
    {tool === 'draw' && !save && <GlassSelect label={t('drawingTool')} value={settings.brush} options={brushOptions} compactLabel={brushOptions.find(option => option.value === settings.brush)?.label} compactIcon={<BrushIcon size={17} />} change={brush => {
      update({ ...settings, brush, width: brush === 'marker' ? 15 : brush === 'eraser' ? 14 : 3 })
    }} />}
    {tool === 'shape' && <GlassSelect label={t('shape')} value={settings.shape} options={localizedOptions(shapes)} compactLabel={t('shape')} compactIcon={<ShapeIcon size={17} />} change={shape => update({ ...settings, shape })} />}
    {!eraser && <label className="art-color"><span>{t('line')}</span><input type="color" aria-label={t('strokeColor')} title={t('strokeColor')} value={settings.color} onChange={event => update({ ...settings, color: event.target.value })} /></label>}
    <label className="art-width"><span>{eraser ? t('size') : t('width')}</span>
      <input type="number" aria-label={eraser ? t('eraserSize') : t('strokeWidth')} min={1} max={40} value={settings.width} onChange={event => {
        const width = Number(event.target.value)
        if (Number.isFinite(width)) update({ ...settings, width: Math.max(1, Math.min(40, width)) })
      }} />
    </label>
    {tool === 'shape' && <>
      <label className="art-toggle" title={t('fill')}><span className="art-toggle-control"><input type="checkbox" aria-label={t('fill')} checked={settings.filled} onChange={event => update({ ...settings, filled: event.target.checked })} /><PaintBucket size={16} /></span><span>{t('fill')}</span></label>
      {settings.filled && <label className="art-color"><span>{t('color')}</span><input type="color" aria-label={t('fillColor')} title={t('fillColor')} value={settings.fill} onChange={event => update({ ...settings, fill: event.target.value })} /></label>}
    </>}
    {tool === 'line' && <>
      <label className="art-toggle" title={t('dashed')}><span className="art-toggle-control"><input type="checkbox" aria-label={t('dashed')} checked={settings.dashed} onChange={event => update({ ...settings, dashed: event.target.checked })} /><Ellipsis size={16} /></span><span>{t('dashed')}</span></label>
      <GlassSelect label={t('arrowDirection')} value={settings.arrows} options={localizedOptions(arrows)} compactLabel={t('arrows')} compactIcon={<ArrowUpRight size={17} />} change={arrows => update({ ...settings, arrows })} />
    </>}
    {save && <><button type="button" className="button art-confirm" aria-label={t('cancel')} title={t('cancel')} onClick={cancel}><X size={14} /><span>{t('cancel')}</span></button><button type="button" className="button art-confirm primary" aria-label={t('apply')} title={t('apply')} onClick={save}><Check size={14} /><span>{t('apply')}</span></button></>}
  </div>
}
