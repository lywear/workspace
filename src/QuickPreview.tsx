import { t } from './language'
import { MediaDialog } from './MediaDialog'
import { CardImage, AttachmentDownload, OriginalDownload } from './CardMedia'
import { MediaPlayer } from './MediaPlayer'
import { RichPreview } from './richText'
import { useImage } from './useImage'
import { kindLabel, type Card } from './model'

export function QuickPreview({ card, close }: { card: Card; close: () => void }) {
  const source = useImage(card.image)
  const title = card.title || kindLabel(card.kind)
  return <MediaDialog title={title} full close={close}>
    <div className={`quick-preview preview-${card.kind}`}>
      {card.kind === 'image' && (source
        ? <CardImage source={source} className="quick-image" view={card.imageView} annotations={card.imageAnnotations} alt={title} />
        : <p className="media-status">{t('imageUnavailable')}</p>)}
      {(card.kind === 'video' || card.kind === 'audio') && card.attachment && <MediaPlayer file={card.attachment} video={card.kind === 'video'} />}
      {card.kind === 'document' && <div className="quick-document">
        {card.richText ? <RichPreview content={card.richText} /> : <p>{card.body}</p>}
        {!card.richText && !card.body && <p className="muted">{t('theDocumentIsEmpty')}</p>}
      </div>}
    </div>
    {(card.attachment || source) && <div className="embed-viewer-source">
      <span>{kindLabel(card.kind)}</span>
      {card.attachment ? <AttachmentDownload file={card.attachment} /> : <OriginalDownload source={source} name={card.image instanceof File ? card.image.name : ''} />}
    </div>}
  </MediaDialog>
}
