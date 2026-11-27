import { t } from './language'
import { safeUrl } from './model'

export type EmbedProvider = 'youtube' | 'pinterest' | 'vimeo' | 'spotify' | 'soundcloud' | 'figma' | 'github' | 'image'
export type EmbedMetadata = { title?: string; author?: string; description?: string; image?: string; language?: string; stars?: number }
export type EmbedSource = {
  provider: EmbedProvider; original: string; title: string; player?: string; image?: string; endpoint?: string
}

const providerNames: Record<Exclude<EmbedProvider, 'image'>, string> = {
  youtube: 'YouTube', pinterest: 'Pinterest', vimeo: 'Vimeo', spotify: 'Spotify',
  soundcloud: 'SoundCloud', figma: 'Figma', github: 'GitHub',
}

export function providerName(provider: EmbedProvider) {
  return provider === 'image' ? t('image') : providerNames[provider]
}

type Match = (url: URL, host: string, path: string[]) => Omit<EmbedSource, 'original'> | undefined
const videoId = /^[\w-]{11}$/
const slug = /^[\w.-]+$/
const oembed = (root: string, source: string) => `${root}${encodeURIComponent(source)}`

const providers: Match[] = [
  (url, host, path) => {
    const full = host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com' || host === 'www.youtube-nocookie.com'
    const id = host === 'youtu.be' ? path[0] : full
      ? path[0] === 'watch' ? url.searchParams.get('v') : ['shorts', 'embed', 'live'].includes(path[0]) ? path[1] : undefined
      : undefined
    if (!id || !videoId.test(id)) return
    return { provider: 'youtube', title: t('youtubeVideo'),
      player: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&enablejsapi=1`,
      image: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      endpoint: oembed('https://www.youtube.com/oembed?format=json&url=', `https://www.youtube.com/watch?v=${id}`) }
  },
  (_url, host, path) => {
    if (!['pinterest.com', 'www.pinterest.com', 'ru.pinterest.com', 'pinterest.ru', 'www.pinterest.ru'].includes(host) ||
      path[0] !== 'pin' || !/^\d{6,25}$/.test(path[1] ?? '')) return
    return { provider: 'pinterest', title: t('pinterestPin'), player: `https://assets.pinterest.com/ext/embed.html?id=${path[1]}` }
  },
  (url, host, path) => {
    if (!['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) return
    const index = path.findIndex(part => /^\d{1,14}$/.test(part))
    if (index === -1 || !(!index || ['video', 'channels', 'groups', 'showcase', 'album'].includes(path[0]))) return
    const id = path[index]
    const hash = url.searchParams.get('h') || (index === 0 ? path[1] : undefined)
    const access = hash && /^[a-f\d]{6,16}$/i.test(hash) ? hash : undefined
    return { provider: 'vimeo', title: t('vimeoVideo'),
      player: `https://player.vimeo.com/video/${id}?autoplay=0${access ? `&h=${access}` : ''}`,
      endpoint: oembed('https://vimeo.com/api/oembed.json?url=', `https://vimeo.com/${id}${access ? '/' + access : ''}`) }
  },
  (_url, host, path) => {
    if (host !== 'open.spotify.com') return
    const [type, id] = path.filter(part => part !== 'embed' && !/^intl-/.test(part))
    if (!['track', 'album', 'artist', 'playlist', 'episode', 'show'].includes(type) || !/^[a-z\d]{22}$/i.test(id ?? '')) return
    const canonical = `https://open.spotify.com/${type}/${id}`
    return { provider: 'spotify', title: t('spotifyAudio'), player: `https://open.spotify.com/embed/${type}/${id}`,
      endpoint: oembed('https://open.spotify.com/oembed?url=', canonical) }
  },
  (url, host, path) => {
    if (host !== 'soundcloud.com' && host !== 'www.soundcloud.com' && host !== 'on.soundcloud.com') return
    if (host === 'on.soundcloud.com' ? path.length !== 1 : path.length < 2 || ['discover', 'search', 'you', 'charts', 'pages'].includes(path[0])) return
    const source = new URL(url)
    source.protocol = 'https:'
    return { provider: 'soundcloud', title: t('soundcloudAudio'),
      player: oembed('https://w.soundcloud.com/player/?auto_play=false&visual=false&url=', source.href),
      endpoint: oembed('https://soundcloud.com/oembed?format=json&url=', source.href) }
  },
  (url, host, path) => {
    if (!['figma.com', 'www.figma.com', 'embed.figma.com'].includes(host) || !['design', 'proto', 'file', 'board'].includes(path[0]) ||
      !/^[a-z\d]{7,50}$/i.test(path[1] ?? '')) return
    const type = path[0] === 'file' ? 'design' : path[0]
    const player = new URL(`https://embed.figma.com/${type}/${path[1]}/${path[2] || 'Workspace'}`)
    player.searchParams.set('embed-host', 'share')
    for (const key of ['node-id', 'page-id', 'starting-point-node-id', 'scaling', 'content-scaling']) {
      const value = url.searchParams.get(key)
      if (value) player.searchParams.set(key, value)
    }
    return { provider: 'figma', title: type === 'proto' ? t('figmaPrototype') : t('figmaFile'), player: player.href }
  },
  (_url, host, path) => {
    if (host !== 'github.com' && host !== 'www.github.com') return
    const [owner, name] = path
    if (!owner || !name || ['topics', 'features', 'settings', 'marketplace', 'orgs', 'sponsors', 'collections', 'about'].includes(owner) ||
      !/^[a-z\d-]{1,39}$/i.test(owner) || !slug.test(name) || name.length > 100) return
    const repo = name.replace(/\.git$/i, '')
    if (!repo || repo === '.' || repo === '..') return
    return { provider: 'github', title: `${owner}/${repo}`, endpoint: `https://api.github.com/repos/${owner}/${repo}` }
  },
  url => /\.(avif|gif|jpe?g|png|svg|webp|bmp|ico)$/i.test(url.pathname)
    ? { provider: 'image', title: t('linkedImage'), image: url.href } : undefined,
]

export function detectEmbed(value?: string): EmbedSource | undefined {
  const url = safeUrl(value)
  if (!url || url.username || url.password || url.port) return
  const path = url.pathname.split('/').filter(Boolean)
  for (const match of providers) {
    const source = match(url, url.hostname.toLowerCase(), path)
    if (source) return { ...source, original: url.href }
  }
}

export function embedHeight(source: EmbedSource) {
  if (source.provider === 'github') return 185
  if (source.provider === 'spotify' || source.provider === 'soundcloud') return 226
  return 294
}

const requests = new Map<string, Promise<EmbedMetadata | undefined>>()
function field(input: unknown, limit: number) {
  return typeof input === 'string' ? input.trim().slice(0, limit) || undefined : undefined
}

export function requestEmbedMetadata(source: EmbedSource) {
  const endpoint = source.endpoint
  if (!endpoint) return Promise.resolve(undefined)
  const cached = requests.get(endpoint)
  if (cached) return cached
  const request = fetch(endpoint, { referrerPolicy: 'no-referrer', credentials: 'omit', signal: AbortSignal.timeout(6500) })
    .then(async response => {
      if (!response.ok) return
      const row = await response.json()
      if (!row || typeof row !== 'object') return
      const metadata: EmbedMetadata = source.provider === 'github' ? {
        title: field(row.full_name, 160), description: field(row.description, 320), language: field(row.language, 80),
        stars: Number.isInteger(row.stargazers_count) && row.stargazers_count >= 0 ? row.stargazers_count : undefined,
      } : {
        title: field(row.title, 160), author: field(row.author_name, 130),
        image: imageAddress(row.thumbnail_url),
      }
      if (Object.values(metadata).some(value => value !== undefined)) return metadata
    }).catch(() => undefined)
  if (requests.size >= 128) requests.delete(requests.keys().next().value!)
  requests.set(endpoint, request)
  return request
}

function imageAddress(value: unknown) {
  const url = safeUrl(field(value, 2048))
  if (url?.protocol === 'https:' && !url.username && !url.password && !url.port) return url.href
}
