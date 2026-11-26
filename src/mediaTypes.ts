export type LocalMedia = 'video' | 'audio' | 'pdf'
export type ImportKind = LocalMedia | 'image' | 'file'

export const mediaAccept: Record<LocalMedia, string> = { video: 'video/*,.webm,.mp4,.ogv', audio: 'audio/*,.mp3,.wav,.m4a,.oga,.flac', pdf: 'application/pdf,.pdf' }

export function fileKind(file: File): ImportKind {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  if (file.type.startsWith('audio/')) return 'audio'
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf'
  if (/\.(webm|mp4|ogv|m4v|mov)$/i.test(file.name)) return 'video'
  if (/\.(mp3|wav|m4a|oga|ogg|flac|aac)$/i.test(file.name)) return 'audio'
  if (!file.type && /\.(png|jpe?g|gif|webp|bmp|avif|svg)$/i.test(file.name)) return 'image'
  return 'file'
}
