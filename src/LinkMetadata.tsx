import { t } from './language'
import { useEffect, useRef, useState } from 'react'
import { Image, RefreshCw } from 'lucide-react'
import { safeUrl, type LinkPreview } from './model'

async function readPreview(url: URL, signal: AbortSignal): Promise<LinkPreview> {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal })
  if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html') || !response.body) throw new Error('Unavailable')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  try {
    while (text.length < 512_000) {
      const next = await reader.read()
      text += decoder.decode(next.value, { stream: !next.done })
      if (next.done || /<\/head\s*>/i.test(text)) break
    }
  } finally {
    void reader.cancel().catch(() => undefined)
  }
  const template = document.createElement('template')
  template.innerHTML = text.slice(0, 512_000)
  function tag(names: string[], limit: number) {
    for (const name of names) {
      const content = template.content.querySelector(`meta[property="${name}"],meta[name="${name}"]`)?.getAttribute('content')?.trim()
      if (content) return content.slice(0, limit)
    }
  }
  const imageValue = tag(['og:image:secure_url', 'og:image', 'twitter:image'], 2048)
  let image: string | undefined
  if (imageValue) {
    try { image = safeUrl(new URL(imageValue, response.url || url.href).href)?.href } catch { /* Keep a text-only preview. */ }
  }
  return {
    title: tag(['og:title', 'twitter:title'], 160) || template.content.querySelector('title')?.textContent?.trim().slice(0, 160),
    description: tag(['og:description', 'twitter:description', 'description'], 320),
    site: tag(['og:site_name'], 80), image,
  }
}

export function LinkMetadata({ url, preview, change }: { url?: string; preview?: LinkPreview; change: (value: LinkPreview) => void }) {
  const request = useRef<AbortController | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const address = safeUrl(url)
  useEffect(() => {
    setState('idle')
    return () => request.current?.abort()
  }, [url])

  async function get() {
    if (!address) return
    const controller = new AbortController()
    request.current?.abort()
    request.current = controller
    setState('loading')
    try {
      const result = await readPreview(address, AbortSignal.any([controller.signal, AbortSignal.timeout(6500)]))
      if (controller.signal.aborted) return
      if (!Object.values(result).some(Boolean)) throw new Error('Empty preview')
      change(result)
      setState('idle')
    } catch {
      if (!controller.signal.aborted) setState('error')
    }
  }
  return <div className="link-fetch">
    <button type="button" className="inline-task-add" disabled={!address || state === 'loading'} onClick={() => void get()}>
      {preview ? <RefreshCw size={13} /> : <Image size={14} />}{preview ? t('refreshPreview') : t('loadPreview')}
    </button>
    {state === 'loading' && <span role="status">{t('loading')}</span>}
    {state === 'error' && <span role="status">{t('linkPreviewUnavailable')}</span>}
    {state === 'idle' && preview?.title && <span>{preview.title}</span>}
  </div>
}
