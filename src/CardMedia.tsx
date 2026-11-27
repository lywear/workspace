import { readLanguage, t } from './language'
import { useId, useState } from 'react'
import { Download } from 'lucide-react'
import type { ImageAnnotation, ImageView } from './model'
import { useImage } from './useImage'
import { annotationPath, imageLayout } from './imageGeometry'

const fileSizeFormats = { ru: new Intl.NumberFormat('ru', { maximumFractionDigits: 1 }), en: new Intl.NumberFormat('en', { maximumFractionDigits: 1 }) }

export function OriginalDownload({ source, name }: { source: string; name: string }) {
  if (!source) return null
  return <a className="link-open" href={source} download={name} title={t('downloadOriginal')} aria-label={t('downloadOriginal')}
    onDoubleClick={event => event.stopPropagation()}><Download size={17} /></a>
}

function formatSize(bytes: number) {
  const units = [t('bytes'), t('kilobytes'), t('megabytes'), t('gigabytes')]
  let unit = 0
  let size = bytes
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit++ }
  return `${fileSizeFormats[readLanguage()].format(size)} ${units[unit]}`
}

export function AttachmentMeta({ file, showName }: { file: File; showName: boolean }) {
  const type = file.type || (file.name.includes('.') ? file.name.split('.').pop()!.toUpperCase() : t('file'))
  return <p className="attachment-meta" title={`${file.name} · ${type} · ${formatSize(file.size)}`}>
    {showName && `${file.name} · `}{type} · {formatSize(file.size)}
  </p>
}

export function AttachmentDownload({ file }: { file: File }) {
  return <OriginalDownload source={useImage(file)} name={file.name} />
}

type ImageProps = { source: string; alt: string; className: string; view?: ImageView; annotations?: ImageAnnotation[]; height?: number }

export function CardImage({ view, ...props }: ImageProps) {
  return view || props.annotations?.length ? <TransformedImage key={props.source} {...props} view={view} />
    : <img className={props.className} style={{ height: props.height }} draggable={false} src={props.source} alt={props.alt} />
}

function TransformedImage({ source, view, annotations, alt, className, height }: ImageProps) {
  const clip = useId()
  const [size, setSize] = useState<{ w: number; h: number }>()
  if (!size) return <img className={className} style={{ height }} draggable={false} src={source} alt={alt} onLoad={event => {
    const { naturalWidth: w, naturalHeight: h } = event.currentTarget
    if (w && h) setSize({ w, h })
  }} />
  const { frame, transform } = imageLayout(size, view)
  const { x, y, w, h } = frame
  return <div className={`${className} transformed-image`} style={{ height }} role="img" aria-label={alt}>
    <svg viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true">
      <defs><clipPath id={clip}><rect x={x} y={y} width={w} height={h} /></clipPath></defs>
      <g clipPath={`url(#${clip})`}><g transform={transform}>
        <image href={source} width={size.w} height={size.h} />
        {annotations?.map(stroke => <path key={stroke.id} d={annotationPath(stroke, size)} fill="none" stroke={stroke.color}
          strokeWidth={stroke.width * Math.min(size.w, size.h) / 100} strokeLinecap="round" strokeLinejoin="round" />)}
      </g></g>
    </svg>
  </div>
}
