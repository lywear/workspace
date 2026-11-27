import type { z } from 'zod'
import type { widgetSchema } from './widgetSchema'
import type { Card } from './model'

export const widgetKinds = [
  'progress',
  'focus',
  'planner',
  'analytics',
  'habits',
  'kanban',
] as const
export type WidgetKind = (typeof widgetKinds)[number]
export type WidgetData = z.infer<typeof widgetSchema>
export type WidgetOf<T extends WidgetKind> = Extract<WidgetData, { type: T }>
export function isWidgetKind(kind: string): kind is WidgetKind {
  return (widgetKinds as readonly string[]).includes(kind)
}
export function localDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
export function newWidget(type: WidgetKind): WidgetData {
  switch (type) {
    case 'progress':
      return { type, current: 0, target: 100, unit: '', mode: 'bar' }
    case 'focus':
      return {
        type,
        mode: 'timer',
        duration: 25 * 60,
        breakDuration: 5 * 60,
        phase: 'work',
        elapsed: 0,
        history: [],
      }
    case 'planner':
      return { type, view: 'month', date: localDate(), events: [] }
    case 'analytics':
      return { type, mode: 'bar', unit: '', dataset: [] }
    case 'habits':
      return {
        type,
        schedule: 'daily',
        days: [0, 1, 2, 3, 4, 5, 6],
        habits: [],
      }
    case 'kanban':
      return {
        type,
        columns: [
          { id: crypto.randomUUID(), title: '' },
          { id: crypto.randomUUID(), title: '' },
          { id: crypto.randomUUID(), title: '' },
        ],
        tasks: [],
      }
  }
}
export function remapWidget(
  data: WidgetData | undefined,
  ids: Map<string, string>,
  keepExternal = true,
): WidgetData | undefined {
  if (!data) return undefined
  const copy = structuredClone(data)
  if ('sourceId' in copy && copy.sourceId)
    copy.sourceId =
      ids.get(copy.sourceId) ?? (keepExternal ? copy.sourceId : undefined)
  return copy
}
export function progressValues(
  data: WidgetOf<'progress'>,
  cards: readonly Card[],
) {
  if (!data.sourceId)
    return { current: data.current, target: data.target, missing: false }
  const source = cards.find(
    (card) => card.id === data.sourceId && card.kind === 'checklist',
  )
  const tasks = source?.tasks?.filter((task) => task.text.trim()) ?? []
  return {
    current: tasks.filter((task) => task.done).length,
    target: tasks.length,
    missing: !source,
  }
}
export function analyticsValues(
  data: WidgetOf<'analytics'>,
  cards: readonly Card[],
) {
  if (!data.sourceId) return { dataset: data.dataset, missing: false }
  const source = cards.find(
    (card) => card.id === data.sourceId && card.kind === 'table',
  )
  const columns = source?.table?.columns ?? []
  return {
    missing: !source,
    dataset:
      source?.table?.rows.flatMap((row) => {
        const raw = row.cells[columns[1]?.id]?.trim() ?? ''
        const value = Number(raw)
        return raw && Number.isFinite(value)
          ? [{ id: row.id, label: row.cells[columns[0]?.id] ?? '', value }]
          : []
      }) ?? [],
  }
}

export function focusElapsed(data: WidgetOf<'focus'>, now: number) {
  return (
    data.elapsed +
    (data.startedAt === undefined
      ? 0
      : Math.max(0, now - data.startedAt) / 1000)
  )
}
