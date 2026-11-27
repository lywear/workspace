import { localDate, type WidgetOf } from './widgets'

// Noon avoids local DST changes when moving between calendar dates.
export function parseDate(value: string) {
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(2000, 0, 1, 12)
  date.setFullYear(year, month - 1, day)
  return date
}
export function shiftDate(value: string, days: number) {
  const date = parseDate(value)
  date.setDate(date.getDate() + days)
  return localDate(date)
}
export function dayDiff(a: string, b: string) {
  const utc = (value: string) => {
    const [year, month, day] = value.split('-').map(Number)
    const date = new Date(0)
    date.setUTCFullYear(year, month - 1, day)
    return date.getTime()
  }
  return Math.round((utc(a) - utc(b)) / 86_400_000)
}
export function occurs(
  event: WidgetOf<'planner'>['events'][number],
  date: string,
) {
  if (date < event.date) return false
  return (
    event.date === date ||
    event.recurrence === 'daily' ||
    (event.recurrence === 'weekly' && dayDiff(date, event.date) % 7 === 0) ||
    (event.recurrence === 'monthly' &&
      parseDate(date).getDate() === parseDate(event.date).getDate())
  )
}
export function habitScheduled(
  data: Pick<WidgetOf<'habits'>, 'schedule' | 'days'>,
  date: string,
) {
  return (
    data.schedule === 'daily' || data.days.includes(parseDate(date).getDay())
  )
}
export function habitStreak(
  completions: string[],
  data: Pick<WidgetOf<'habits'>, 'schedule' | 'days'>,
  today: string,
) {
  if (!completions.length || (data.schedule === 'weekly' && !data.days.length))
    return 0
  const previousScheduled = (from: string) => {
    let date = shiftDate(from, -1)
    while (!habitScheduled(data, date)) date = shiftDate(date, -1)
    return date
  }
  const completed = new Set(completions)
  let expected =
    habitScheduled(data, today) && completed.has(today)
      ? today
      : previousScheduled(today)
  let count = 0
  while (completed.has(expected)) {
    count++
    expected = previousScheduled(expected)
  }
  return count
}
