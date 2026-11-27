import { isWidgetKind, newWidget, type WidgetData, type WidgetKind } from './widgets'
import type { Artwork } from './artwork'
import type { EmbedMetadata } from './embeds'
import type { JSONContent } from '@tiptap/react'

import { t, type MessageKey } from './language'

export type Kind = WidgetKind | 'note' | 'sticky' | 'checklist' | 'image' | 'link' | 'column' | 'section' | 'group' | 'board' | 'drawing' | 'shape' | 'line' | 'palette' | 'file' | 'document' | 'table' | 'video' | 'audio' | 'pdf' | 'embed'
export type CardTone = 'sand' | 'sage' | 'slate' | 'rose'
export type Task = { id: string; text: string; done: boolean }
export type ImageView = { turn: number; ratio: 'original' | '1:1' | '4:3' | '16:9' | '3:4'; left: number; right: number; top: number; bottom: number }
export type ImageAnnotation = { id: string; color: string; width: number; points: { x: number; y: number }[] }
export type LinkPreview = { title?: string; description?: string; image?: string; site?: string }
export type TableData = { columns: { id: string; width: number }[]; rows: { id: string; cells: Record<string, string> }[] }
export type Card = {
  id: string; kind: Kind; x: number; y: number; w: number; h: number
  widget?: WidgetData; art?: Artwork; swatches?: string[]; attachment?: File; imageView?: ImageView; imageAnnotations?: ImageAnnotation[]; linkPreview?: LinkPreview; embedMetadata?: EmbedMetadata; richText?: JSONContent; table?: TableData
  linkedNoteId?: string; parentId?: string; order?: number; collapsed?: boolean; locked?: boolean; boardId?: string
  title: string; body: string; tone?: CardTone; tasks?: Task[]; image?: Blob | string; url?: string
}
export type PortSide = 'top' | 'right' | 'bottom' | 'left'
export type Connection = { id: string; from: string; to: string; fromSide?: PortSide; toSide?: PortSide }
export type Camera = { x: number; y: number; scale: number; viewport?: 'full' }
export type Board = {
  id: string; name: string; color: string; updated: number
  welcome?: true
  trash?: { root: string; deletedAt: number }
  cards: Card[]; connections: Connection[]; camera?: Camera; nested?: boolean; nestedModified?: boolean; favorite?: boolean; formerInbox?: boolean; releasedBoardIds?: string[]
}

export const kinds: Record<Kind, MessageKey> = {
  progress: 'widgetProgress', focus: 'widgetFocus', planner: 'widgetPlanner', analytics: 'widgetAnalytics', habits: 'widgetHabits', kanban: 'widgetKanban',
  note: 'textNote', sticky: 'stickyNote', checklist: 'checklist', image: 'image', link: 'link',
  column: 'columnCard', section: 'section', group: 'groupCard', board: 'nestedBoard',
  drawing: 'drawing', shape: 'shape', line: 'line', palette: 'palette', file: 'file', document: 'document', table: 'table', video: 'video', audio: 'audio', pdf: 'pdf', embed: "embed"
}

export function kindLabel(kind: Kind) {
  return t(kinds[kind])
}

export const colors = ['#aa91f0', '#79b2a0', '#d5a485', '#8ca4dd', '#c592ba']
export const uid = () => crypto.randomUUID()
export function newCard(kind: Kind, x: number, y: number): Card {
  const sizes: Record<Kind, [number, number]> = {
    progress: [320, 260], focus: [320, 310], planner: [390, 460], analytics: [380, 330], habits: [360, 380], kanban: [650, 430],
    note: [292, 208], sticky: [234, 192], checklist: [288, 196], image: [290, 268], link: [282, 135],
    column: [320, 82], section: [480, 300], group: [240, 170], board: [272, 215],
    drawing: [150, 100], shape: [160, 128], line: [220, 28], palette: [260, 180], file: [292, 133], document: [312, 196], table: [358, 220], video: [336, 306], audio: [316, 160], pdf: [292, 153], embed: [344, 294],
  }
  const [w, h] = sizes[kind]
  return {
    id: uid(), kind, x: x - w / 2, y: y - h / 2, w, h, title: '', body: '',
    ...(isWidgetKind(kind) ? { widget: newWidget(kind) } : {}),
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
