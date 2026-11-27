import { z } from 'zod'
import { localDate } from './widgets'

const id = z.string().min(1).max(200)
const finite = z.number().finite()
const positive = finite.positive()
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) => {
      const parsed = new Date(`${value}T12:00:00`)
      return Number.isFinite(parsed.getTime()) && localDate(parsed) === value
    },
    { message: 'Invalid calendar date' },
  )
export const widgetSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('progress'),
    current: finite,
    target: positive,
    unit: z.string(),
    mode: z.enum(['bar', 'ring']),
    sourceId: id.optional(),
  }),
  z.object({
    type: z.literal('focus'),
    mode: z.enum(['timer', 'stopwatch', 'pomodoro']),
    duration: positive,
    breakDuration: positive,
    phase: z.enum(['work', 'break']),
    elapsed: finite.nonnegative(),
    startedAt: finite.nonnegative().optional(),
    history: z.array(
      z.object({
        id,
        endedAt: finite.nonnegative(),
        seconds: finite.nonnegative(),
        mode: z.enum(['timer', 'stopwatch', 'pomodoro']),
        phase: z.enum(['work', 'break']),
      }),
    ),
  }),
  z.object({
    type: z.literal('planner'),
    view: z.enum(['month', 'week', 'agenda']),
    date,
    events: z.array(
      z.object({
        id,
        title: z.string(),
        date,
        done: z.boolean(),
        recurrence: z.enum(['none', 'daily', 'weekly', 'monthly']),
        deadline: z.boolean(),
        completedDates: z.array(date).optional(),
      }),
    ),
  }),
  z.object({
    type: z.literal('analytics'),
    mode: z.enum(['line', 'bar', 'donut']),
    unit: z.string(),
    sourceId: id.optional(),
    dataset: z.array(z.object({ id, label: z.string(), value: finite })),
  }),
  z.object({
    type: z.literal('habits'),
    schedule: z.enum(['daily', 'weekly']),
    days: z.array(z.number().int().min(0).max(6)),
    habits: z.array(
      z.object({ id, title: z.string(), completions: z.array(date) }),
    ),
  }),
  z.object({
    type: z.literal('kanban'),
    columns: z.array(z.object({ id, title: z.string() })),
    tasks: z.array(
      z.object({
        id,
        title: z.string(),
        columnId: id,
        priority: z.enum(['low', 'normal', 'high']),
        deadline: z.union([date, z.literal('')]),
      }),
    ),
  }),
])
