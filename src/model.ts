import type { Artwork } from './artwork'
import type { EmbedMetadata } from './embeds'
import type { JSONContent } from '@tiptap/react'

import { t, type MessageKey } from './language'

export type Kind = 'note' | 'sticky' | 'checklist' | 'image' | 'link' | 'column' | 'section' | 'group' | 'board' | 'drawing' | 'shape' | 'line' | 'palette' | 'file' | 'document' | 'table' | 'video' | 'audio' | 'pdf' | 'embed'
export type CardTone = 'sand' | 'sage' | 'slate' | 'rose'
export type Task = { id: string; text: string; done: boolean }
export type ImageView = { turn: number; ratio: 'original' | '1:1' | '4:3' | '16:9' | '3:4'; left: number; right: number; top: number; bottom: number }
export type ImageAnnotation = { id: string; color: string; width: number; points: { x: number; y: number }[] }
export type LinkPreview = { title?: string; description?: string; image?: string; site?: string }
export type TableData = { columns: { id: string; width: number }[]; rows: { id: string; cells: Record<string, string> }[] }
export type Card = {
  id: string; kind: Kind; x: number; y: number; w: number; h: number
  art?: Artwork; swatches?: string[]; attachment?: File; imageView?: ImageView; imageAnnotations?: ImageAnnotation[]; linkPreview?: LinkPreview; embedMetadata?: EmbedMetadata; richText?: JSONContent; table?: TableData
  linkedNoteId?: string; parentId?: string; order?: number; collapsed?: boolean; locked?: boolean; boardId?: string
  title: string; body: string; tone?: CardTone; tasks?: Task[]; image?: Blob | string; url?: string
}
export type PortSide = 'top' | 'right' | 'bottom' | 'left'
export type Connection = { id: string; from: string; to: string; fromSide?: PortSide; toSide?: PortSide }
export type Camera = { x: number; y: number; scale: number; viewport?: 'full' }
export type Board = {
  id: string; name: string; color: string; updated: number
  trash?: { root: string; deletedAt: number }
  cards: Card[]; connections: Connection[]; camera?: Camera; nested?: boolean; nestedModified?: boolean; favorite?: boolean; formerInbox?: boolean; releasedBoardIds?: string[]
}

export const kinds: Record<Kind, MessageKey> = {
  note: 'textNote', sticky: 'stickyNote', checklist: 'checklist', image: 'image', link: 'link',
  column: 'columnCard', section: 'section', group: 'groupCard', board: 'nestedBoard',
  drawing: 'drawing', shape: 'shape', line: 'line', palette: 'palette', file: 'file', document: 'document', table: 'table', video: 'video', audio: 'audio', pdf: 'pdf', embed: "embed"
}

export function kindLabel(kind: Kind) {
  return t(kinds[kind])
}

export const colors = ['#aa91f0', '#79b2a0', '#d5a485', '#8ca4dd', '#c592ba']
export const uid = () => crypto.randomUUID()
export const demoId = 'creative-lab'

export const demo: Board = {
  id: demoId, name: 'Творческая лаборатория', color: colors[0], updated: Date.now(),
  cards: [
    { id: 'sticky', kind: 'sticky', x: 0, y: 45, w: 234, h: 192, title: 'Идея дня', body: 'А что, если оставить только самое важное?' },
    { id: 'note', kind: 'note', x: 314, y: 0, w: 312, h: 208, title: 'Концепция проекта', body: 'Исследовать, как форма, свет и пространство влияют на восприятие.\n\nСобрать визуальные референсы и найти общий ритм.' },
    { id: 'photo', kind: 'image', x: 710, y: 48, w: 290, h: 268, title: 'Форма и свет', body: 'Архитектура · Мудборд', image: import.meta.env.BASE_URL + 'architecture.webp' },
    { id: 'tasks', kind: 'checklist', x: 54, y: 307, w: 288, h: 196, title: 'Следующие шаги', body: '', tasks: [
      { id: 'task-1', text: 'Собрать референсы', done: true },
      { id: 'task-2', text: 'Набросать композицию', done: false },
      { id: 'task-3', text: 'Выбрать направление', done: false },
    ] },
    { id: 'link', kind: 'link', x: 446, y: 376, w: 282, h: 135, title: 'Are.na', body: 'Коллекции для вдохновения', url: 'https://www.are.na/' },
  ],
  connections: [
    { id: 'edge-1', from: 'sticky', to: 'note' },
    { id: 'edge-2', from: 'note', to: 'photo' },
    { id: 'edge-3', from: 'sticky', to: 'tasks' },
    { id: 'edge-4', from: 'tasks', to: 'link' },
    { id: 'edge-5', from: 'photo', to: 'link' },
  ],
}

export function newCard(kind: Kind, x: number, y: number): Card {
  const sizes: Record<Kind, [number, number]> = {
    note: [292, 208], sticky: [234, 192], checklist: [288, 196], image: [290, 268], link: [282, 135],
    column: [320, 82], section: [480, 300], group: [240, 170], board: [272, 215],
    drawing: [150, 100], shape: [160, 128], line: [220, 28], palette: [260, 180], file: [292, 133], document: [312, 196], table: [358, 220], video: [336, 306], audio: [316, 160], pdf: [292, 153], embed: [344, 294],
  }
  const [w, h] = sizes[kind]
  return {
    id: uid(), kind, x: x - w / 2, y: y - h / 2, w, h, title: '', body: '',
    ...(kind === 'palette' ? { swatches: ['#dedede', '#818181', '#353535'] } : {}),
    ...(kind === 'checklist' ? { tasks: [{ id: uid(), text: '', done: false }] } : {}),
    ...(kind === 'table' ? { table: {
      columns: Array.from({ length: 3 }, () => ({ id: uid(), width: 96 })),
      rows: Array.from({ length: 3 }, () => ({ id: uid(), cells: {} })),
    } } : {}),
  }
}

export function safeUrl(value?: string) {
  if (!value?.trim()) return undefined
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value.trim()) ? value.trim() : 'https://' + value.trim())
    if (url.protocol === 'http:' || url.protocol === 'https:') return url
  } catch { /* Invalid links stay inactive until corrected. */ }
}
