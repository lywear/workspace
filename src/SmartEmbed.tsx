import { readLanguage, t } from './language'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Expand, Globe2, Image, Play, Star, X } from 'lucide-react'
import { detectEmbed, providerName, requestEmbedMetadata, type EmbedMetadata, type EmbedSource } from './embeds'
import { MediaDialog } from './MediaDialog'
import { safeUrl, type Card } from './model'

const visibleCallbacks = new Map<Element, () => void>()
let observer: IntersectionObserver | undefined
function whenVisible(node: Element, callback: () => void) {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      const show = visibleCallbacks.get(entry.target)
      visibleCallbacks.delete(entry.target)
      observer?.unobserve(entry.target)
      show?.()
    }
  }, { rootMargin: '80px' })
  visibleCallbacks.set(node, callback)
  observer.observe(node)
  return () => { observer?.unobserve(node); visibleCallbacks.delete(node) }
}

function SourceLink({ href, text = false }: { href: string; text?: boolean }) {
  return <a className={text ? "embed-original" : "icon-button"} href={href} target="_blank" rel="noreferrer" aria-label={t('openOriginal')} title={t('openOriginal')}
    onDoubleClick={event => event.stopPropagation()}><ArrowUpRight size={16} />{text && t('openOriginal')}</a>
}

type YouTubePlayer = { destroy:()=>void }
type YouTubeAPI = { Player:new(node:HTMLIFrameElement, options:{events:{onReady:()=>void;onError:()=>void}})=>YouTubePlayer }
let youtubeAPI:Promise<YouTubeAPI> | undefined
function loadYouTubeAPI() {
  return youtubeAPI ??= new Promise<YouTubeAPI>((resolve,reject)=>{
    const host=window as typeof window & {YT?:YouTubeAPI;onYouTubeIframeAPIReady?:()=>void}
    if(host.YT?.Player){resolve(host.YT);return}
    const previous=host.onYouTubeIframeAPIReady
    host.onYouTubeIframeAPIReady=()=>{previous?.();if(host.YT)resolve(host.YT)}
    const script=document.createElement('script')
    script.src='https://www.youtube.com/iframe_api'
    script.onerror=()=>{script.remove();youtubeAPI=undefined;reject(new Error('YouTube unavailable'))}
    document.head.append(script)
  })
}

export function EmbedFrame({ source, title }: { source: EmbedSource; title: string }) {
  const [failed, setFailed] = useState(false)
  const frame=useRef<HTMLIFrameElement>(null)
  const timer=useRef<number>(undefined)
  useEffect(()=>{
    let disposed=false, player:YouTubePlayer|undefined
    const fail=()=>{if(!disposed)setFailed(true)}
    const timeout=window.setTimeout(fail,20000)
    timer.current=timeout
    if(source.provider==='youtube') void loadYouTubeAPI().then(api=>{
      if(disposed||!frame.current)return
      player=new api.Player(frame.current,{events:{onReady:()=>clearTimeout(timeout),onError:fail}})
    }).catch(fail)
    return ()=>{disposed=true;clearTimeout(timeout);player?.destroy()}
  },[source.player,source.provider])
  if (!source.player) return null
  const player=new URL(source.player)
  if(source.provider==='youtube')player.searchParams.set('origin',location.origin)
  return failed ? <div className="embed-unavailable" role="status"><p>{t('embedLoadFailed')}</p></div>
    : <iframe ref={frame} src={player.href} title={title}
      sandbox={source.provider==='youtube'?undefined:'allow-scripts allow-same-origin allow-presentation allow-forms allow-popups'}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
      onLoad={()=>{if(source.provider!=='youtube')window.clearTimeout(timer.current)}} onError={() => setFailed(true)} />
}

export function SmartEmbed({ card, open, cache }: { card: Card; open: () => void; cache: (metadata: EmbedMetadata) => void }) {
  const source = detectEmbed(card.url)
  const root = useRef<HTMLDivElement>(null)
  const picture=useRef<HTMLDivElement>(null)
  const save = useRef(cache)
  save.current = cache
  const [live, setLive] = useState(false)
  const [brokenImage, setBrokenImage] = useState('')
  const endpoint = source?.endpoint
  const url = safeUrl(card.url)
  const metadata = card.embedMetadata
  useEffect(() => {
    const current = detectEmbed(card.url)
    if (!root.current || !current?.endpoint || metadata) return
    let disposed = false
    const stop = whenVisible(root.current, () => void requestEmbedMetadata(current).then(next => {
      if (!disposed && next) save.current(next)
    }))
    return () => { disposed = true; stop() }
  }, [card.url, endpoint, metadata])

  const title = card.title || metadata?.title || source?.title || url?.hostname || t('embed')
  const cover = metadata?.image || source?.image || card.linkPreview?.image
  const playable = Boolean(source?.player)
  const visual = playable || Boolean(cover)

  return <div className="smart-embed" ref={root} data-provider={source?.provider}>
    {visual && <div className="embed-picture" ref={picture}>
      {cover && cover !== brokenImage ? <img src={cover} alt="" draggable={false} loading="lazy" referrerPolicy="no-referrer"
        onError={() => setBrokenImage(cover)} /> : source?.provider === 'image' ? <Image size={26} /> : <Globe2 size={25} />}
      {!live && playable && <button className="embed-load" type="button" aria-label={t('loadEmbeddedPlayer')}
        title={t('loadEmbeddedPlayer')} onDoubleClick={event => event.stopPropagation()} onClick={() => {const rect=picture.current!.getBoundingClientRect();if(rect.width<356||rect.height<200)open();else setLive(true)}}>
        <Play size={18} fill="currentColor" />
      </button>}
      {live && source && <div className="embed-live" onDoubleClick={event => event.stopPropagation()}>
        <EmbedFrame source={source} title={title} />
      </div>}
    </div>}
    <div className="embed-summary">
      <div className="embed-copy">
        <h2 data-inline-field="title">{title}</h2>
        <p className="embed-credit">{metadata?.author || card.linkPreview?.site || (source ? providerName(source.provider) : url?.hostname)}</p>
        {(card.body || metadata?.description) && <p className="card-body">{card.body || metadata?.description}</p>}
        {(metadata?.language || metadata?.stars !== undefined) && <p className="embed-stats">
          {metadata.language && <span>{metadata.language}</span>}
          {metadata.stars !== undefined && <span><Star size={12} />{metadata.stars.toLocaleString(readLanguage())}</span>}
        </p>}
      </div>
      <div className="embed-actions">
        {live && <button type="button" className="icon-button" aria-label={t('unloadPlayer')} onClick={() => setLive(false)}><X size={15} /></button>}
        {visual && <button type="button" className="icon-button" aria-label={t('expandEmbed')} onDoubleClick={event => event.stopPropagation()}
          onClick={() => { setLive(false); open() }}><Expand size={15} /></button>}
        {url && <SourceLink href={url.href} />}
      </div>
    </div>
  </div>
}

export function EmbedViewer({ card, close }: { card: Card; close: () => void }) {
  const source = detectEmbed(card.url)
  const [failed, setFailed] = useState(false)
  if (!source) return null
  const title = card.title || card.embedMetadata?.title || source.title
  const image = card.embedMetadata?.image || source.image
  return <MediaDialog title={title} close={close}>
    <div className="embed-viewer">
      {source.player ? <EmbedFrame source={source} title={title} />
        : image && !failed ? <img src={image} alt={title} referrerPolicy="no-referrer" onError={() => setFailed(true)} />
          : <p className="embed-unavailable">{t('embedPreviewUnavailable')}</p>}
    </div>
    <div className="embed-viewer-source"><span>{providerName(source.provider)}</span><SourceLink href={source.original} text /></div>
  </MediaDialog>
}
