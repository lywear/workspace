import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import type { Card } from './model'
import {
  analyticsValues,
  focusElapsed,
  localDate,
  newWidget,
  progressValues,
  type WidgetData,
  type WidgetOf,
  type WidgetKind,
} from './widgets'
import { GlassSelect } from './GlassSelect'
import { wt, widgetLocale, type WidgetWord } from './widgetLanguage'
import {
  parseDate,
  shiftDate,
  dayDiff,
  occurs,
  habitScheduled,
  habitStreak,
} from './widgetDates'
import './widgets.css'

const uid = () => crypto.randomUUID()
const number = (n: number) =>
  n.toLocaleString(widgetLocale(), { maximumFractionDigits: 2 })
const clockListeners = new Set<() => void>()
let clockTimer: ReturnType<typeof setInterval> | undefined
let clockNow = Date.now()
function subscribeClock(fn: () => void) {
  clockListeners.add(fn)
  if (!clockTimer) {
    clockNow = Date.now()
    clockTimer = setInterval(() => {
      clockNow = Date.now()
      clockListeners.forEach((f) => f())
    }, 1000)
  }
  return () => {
    clockListeners.delete(fn)
    if (!clockListeners.size) {
      clearInterval(clockTimer)
      clockTimer = undefined
    }
  }
}
function useClock(active: boolean) {
  return useSyncExternalStore(
    active ? subscribeClock : () => () => {},
    () => clockNow,
  )
}
function Select<T extends string>({
  value,
  values,
  change,
  label,
}: {
  value: T
  values: readonly T[]
  change: (v: T) => void
  label: WidgetWord
}) {
  return (
    <GlassSelect
      label={wt(label)}
      value={value}
      options={values.map((v) => ({ value: v, label: wt(v as WidgetWord) }))}
      change={change}
    />
  )
}
function Field({
  label,
  children,
}: {
  label: WidgetWord
  children: ReactNode
}) {
  return (
    <label className="widget-field">
      <span>{wt(label)}</span>
      {children}
    </label>
  )
}
function Settings({ children }: { children: ReactNode }) {
  return (
    <details className="widget-settings">
      <summary>{wt('settings')}</summary>
      <div className="widget-config">{children}</div>
    </details>
  )
}
function Add({
  label,
  onAdd,
}: {
  label: WidgetWord
  onAdd: (s: string) => void
}) {
  const [s, set] = useState('')
  return (
    <form
      className="widget-add"
      onSubmit={(e) => {
        e.preventDefault()
        if (s.trim()) {
          onAdd(s.trim())
          set('')
        }
      }}
    >
      <input
        aria-label={wt(label)}
        placeholder={wt(label)}
        value={s}
        onChange={(e) => set(e.target.value)}
      />
      <button disabled={!s.trim()}>{wt('add')}</button>
    </form>
  )
}
function Delete({ click }: { click: () => void }) {
  return (
    <button className="widget-delete" aria-label={wt('remove')} onClick={click}>
      ×
    </button>
  )
}
export function WidgetCard({
  card,
  cards,
  onChange,
}: {
  card: Card
  cards: readonly Card[]
  onChange: (data: WidgetData) => void
}) {
  const data = card.widget ?? newWidget(card.kind as WidgetKind)
  return (
    <div
      className={`widget-body widget-${data.type}`}
      data-widget-interactive
      data-wheel-local
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {data.type === 'progress' ? (
        <Progress data={data} cards={cards} save={onChange} />
      ) : data.type === 'focus' ? (
        <Focus data={data} save={onChange} />
      ) : data.type === 'planner' ? (
        <Planner data={data} save={onChange} />
      ) : data.type === 'analytics' ? (
        <Analytics data={data} cards={cards} save={onChange} />
      ) : data.type === 'habits' ? (
        <Habits data={data} save={onChange} />
      ) : (
        <Kanban data={data} save={onChange} />
      )}
    </div>
  )
}
type Props<T extends WidgetKind> = {
  data: WidgetOf<T>
  save: (data: WidgetData) => void
  cards?: readonly Card[]
}
function Progress({ data: d, save, cards = [] }: Props<'progress'>) {
  const v = progressValues(d, cards),
    pct = v.target
      ? Math.max(0, Math.min(100, (v.current / v.target) * 100))
      : 0
  return (
    <>
      <div className="widget-progress-hero">
        {d.mode === 'ring' && (
          <svg
            role="img"
            aria-label={`${Math.round(pct)}%`}
            className="widget-ring"
            viewBox="0 0 100 100"
          >
            <circle cx="50" cy="50" r="42" />
            <circle
              cx="50"
              cy="50"
              r="42"
              pathLength="100"
              strokeDasharray={`${pct} 100`}
            />
            <text x="50" y="55">
              {Math.round(pct)}%
            </text>
          </svg>
        )}
        <div>
          <strong className="widget-number">
            {number(v.current)}
            <small> / {number(v.target)}</small>
          </strong>
          <p>{d.unit || `${Math.round(pct)}%`}</p>
        </div>
      </div>
      {d.mode === 'bar' && (
        <div
          className="widget-progress-track"
          role="progressbar"
          aria-label={wt('remaining')}
          aria-valuemin={0}
          aria-valuenow={pct}
          aria-valuemax={100}
        >
          <i style={{ width: `${pct}%` }} />
        </div>
      )}
      {v.missing && <p className="widget-warning">{wt('missing')}</p>}
      <Settings>
        <Select
          label="settings"
          value={d.mode}
          values={['bar', 'ring']}
          change={(mode) => save({ ...d, mode })}
        />
        <GlassSelect
          label={wt('source')}
          value={d.sourceId ?? ''}
          options={[
            { value: '', label: wt('manual') },
            ...cards
              .filter((c) => c.kind === 'checklist')
              .map((c) => ({ value: c.id, label: c.title || wt('source') })),
          ]}
          change={(sourceId) => save({ ...d, sourceId: sourceId || undefined })}
        />
        {!d.sourceId && (
          <div className="widget-row">
            <Field label="current">
              <input
                type="number"
                value={d.current}
                onChange={(e) =>
                  save({ ...d, current: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="target">
              <input
                type="number"
                min="0.01"
                value={d.target}
                onChange={(e) =>
                  save({ ...d, target: Math.max(0.01, Number(e.target.value)) })
                }
              />
            </Field>
          </div>
        )}
        <Field label="unit">
          <input
            value={d.unit}
            onChange={(e) => save({ ...d, unit: e.target.value })}
          />
        </Field>
      </Settings>
    </>
  )
}
function Focus({ data: d, save }: Props<'focus'>) {
  const now = useClock(d.startedAt !== undefined),
    elapsed = focusElapsed(d, now),
    limit = d.phase === 'break' ? d.breakDuration : d.duration,
    remaining = d.mode === 'stopwatch' ? elapsed : Math.max(0, limit - elapsed)
  const finish = () => {
    const actualElapsed = focusElapsed(d, Date.now())
    save({
      ...d,
      elapsed: 0,
      startedAt: undefined,
      phase:
        d.mode === 'pomodoro'
          ? d.phase === 'work'
            ? 'break'
            : 'work'
          : d.phase,
      history: [
        {
          id: uid(),
          endedAt:
            d.mode !== 'stopwatch' &&
            d.startedAt !== undefined &&
            actualElapsed >= limit
              ? d.startedAt + Math.max(0, limit - d.elapsed) * 1000
              : Date.now(),
          seconds:
            d.mode === 'stopwatch'
              ? actualElapsed
              : Math.min(actualElapsed, limit),
          mode: d.mode,
          phase: d.phase,
        },
        ...d.history,
      ],
    })
  }
  useEffect(() => {
    if (d.startedAt !== undefined && d.mode !== 'stopwatch' && elapsed >= limit)
      finish()
  }, [now])
  const time =
    d.mode === 'stopwatch' ? Math.floor(remaining) : Math.ceil(remaining)
  return (
    <>
      <Select
        label="settings"
        value={d.mode}
        values={['timer', 'stopwatch', 'pomodoro']}
        change={(mode) =>
          save({ ...d, mode, elapsed: 0, startedAt: undefined, phase: 'work' })
        }
      />
      <div className="widget-timer">
        <span>{wt(d.phase)}</span>
        <strong>
          {Math.floor(time / 3600) > 0 ? `${Math.floor(time / 3600)}:` : ''}
          {String(Math.floor(time / 60) % 60).padStart(2, '0')}:
          {String(time % 60).padStart(2, '0')}
        </strong>
      </div>
      <div className="widget-row widget-actions">
        <button
          className="widget-primary"
          onClick={() =>
            save({
              ...d,
              elapsed: focusElapsed(d, Date.now()),
              startedAt: d.startedAt === undefined ? Date.now() : undefined,
            })
          }
        >
          {wt(d.startedAt === undefined ? 'start' : 'pause')}
        </button>
        <button
          onClick={() => save({ ...d, elapsed: 0, startedAt: undefined })}
        >
          {wt('reset')}
        </button>
        <button disabled={elapsed === 0} onClick={finish}>
          {wt('finish')}
        </button>
      </div>
      <Settings>
        <div className="widget-row">
          <Field label="work">
            <input
              type="number"
              min="1"
              value={d.duration / 60}
              onChange={(e) =>
                save({
                  ...d,
                  duration: Math.max(1, Number(e.target.value)) * 60,
                })
              }
            />
          </Field>
          <Field label="break">
            <input
              type="number"
              min="1"
              value={d.breakDuration / 60}
              onChange={(e) =>
                save({
                  ...d,
                  breakDuration: Math.max(1, Number(e.target.value)) * 60,
                })
              }
            />
          </Field>
        </div>
        <small>{wt('minutes')}</small>
      </Settings>
      <details className="widget-settings">
        <summary>
          {wt('history')} · {d.history.length}
        </summary>
        <div className="widget-history">
          {d.history.length ? (
            d.history.map((h) => (
              <div className="widget-row" key={h.id}>
                <span>
                  {new Date(h.endedAt).toLocaleString(widgetLocale(), {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
                <span>
                  {wt(h.mode)}
                  {h.mode === 'pomodoro' ? ` · ${wt(h.phase)}` : ''} ·{' '}
                  {number(h.seconds)} {wt('seconds')}
                </span>
              </div>
            ))
          ) : (
            <p className="widget-empty">{wt('emptyHistory')}</p>
          )}
        </div>
      </details>
    </>
  )
}
function Planner({ data: d, save }: Props<'planner'>) {
  const today = localDate(),
    [selected, setSelected] = useState(d.date),
    [draft, setDraft] = useState({
      date: d.date,
      recurrence: 'none' as 'none' | 'daily' | 'weekly' | 'monthly',
      deadline: false,
    })
  const month = parseDate(d.date)
  const start = new Date(month.getFullYear(), month.getMonth(), 1, 12)
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  const week = shiftDate(d.date, -(month.getDay() + 6) % 7)
  const dates = Array.from(
    { length: d.view === 'month' ? 42 : d.view === 'week' ? 7 : 14 },
    (_, i) =>
      shiftDate(
        d.view === 'month'
          ? localDate(start)
          : d.view === 'week'
            ? week
            : d.date,
        i,
      ),
  )
  const events = dates.flatMap((date) =>
    d.events
      .filter((e) => occurs(e, date))
      .map((e) => ({ ...e, occurrenceDate: date })),
  )
  const complete = (e: (typeof events)[number]) =>
    e.recurrence === 'none'
      ? e.done
      : (e.completedDates ?? []).includes(e.occurrenceDate)
  const update = (
    id: string,
    patch: Partial<WidgetOf<'planner'>['events'][number]>,
  ) =>
    save({
      ...d,
      events: d.events.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    })
  return (
    <>
      <div className="widget-row">
        <Select
          label="settings"
          value={d.view}
          values={['month', 'week', 'agenda']}
          change={(view) => save({ ...d, view })}
        />
        <button
          onClick={() => {
            save({ ...d, date: today })
            setSelected(today)
            setDraft({ ...draft, date: today })
          }}
        >
          {wt('today')}
        </button>
      </div>
      <div className="widget-row widget-between">
        <button
          aria-label={wt('previous')}
          onClick={() => {
            const x = parseDate(d.date)
            if (d.view === 'month') x.setMonth(x.getMonth() - 1, 1)
            else x.setDate(x.getDate() - (d.view === 'week' ? 7 : 14))
            const date = localDate(x)
            save({ ...d, date })
            setSelected(date)
            setDraft({ ...draft, date })
          }}
        >
          ‹
        </button>
        <strong>
          {month.toLocaleDateString(widgetLocale(), {
            month: 'long',
            year: 'numeric',
          })}
        </strong>
        <button
          aria-label={wt('next')}
          onClick={() => {
            const x = parseDate(d.date)
            if (d.view === 'month') x.setMonth(x.getMonth() + 1, 1)
            else x.setDate(x.getDate() + (d.view === 'week' ? 7 : 14))
            const date = localDate(x)
            save({ ...d, date })
            setSelected(date)
            setDraft({ ...draft, date })
          }}
        >
          ›
        </button>
      </div>
      {d.view !== 'agenda' && (
        <div className="widget-calendar">
          {dates.slice(0, 7).map((date) => (
            <small key={date}>
              {parseDate(date).toLocaleDateString(widgetLocale(), {
                weekday: 'short',
              })}
            </small>
          ))}
          {dates.map((date) => (
            <button
              key={date}
              className={`${date === today ? 'is-today' : ''} ${date === selected ? 'is-selected' : ''} ${parseDate(date).getMonth() !== month.getMonth() ? 'is-muted' : ''}`}
              onClick={() => {
                setSelected(date)
                setDraft({ ...draft, date })
              }}
            >
              {parseDate(date).getDate()}
              {d.events.some((e) => occurs(e, date)) && <i />}
            </button>
          ))}
        </div>
      )}
      <div className="widget-event-list">
        {(d.view === 'agenda'
          ? events
          : events.filter((e) => e.occurrenceDate === selected)
        ).map((e) => (
          <div className="widget-event" key={`${e.id}:${e.occurrenceDate}`}>
            <input
              aria-label={wt('complete')}
              type="checkbox"
              checked={complete(e)}
              onChange={(v) =>
                update(
                  e.id,
                  e.recurrence === 'none'
                    ? { done: v.target.checked }
                    : {
                        completedDates: v.target.checked
                          ? [...(e.completedDates ?? []), e.occurrenceDate]
                          : (e.completedDates ?? []).filter(
                              (date) => date !== e.occurrenceDate,
                            ),
                      },
                )
              }
            />
            <div>
              <input
                aria-label={wt('title')}
                className={complete(e) ? 'widget-done' : ''}
                value={e.title}
                onChange={(v) => update(e.id, { title: v.target.value })}
              />
              <small>
                {parseDate(e.occurrenceDate).toLocaleDateString(
                  widgetLocale(),
                  { month: 'short', day: 'numeric' },
                )}
                {e.deadline
                  ? ` · ${dayDiff(e.occurrenceDate, today)} ${wt('days')}`
                  : ''}
                {e.recurrence !== 'none' ? ` · ${wt(e.recurrence)}` : ''}
              </small>
              <details>
                <summary>{wt('settings')}</summary>
                <input
                  aria-label={wt('deadline')}
                  type="date"
                  value={e.date}
                  onChange={(v) =>
                    update(e.id, {
                      date: v.target.value
                        ? localDate(parseDate(v.target.value))
                        : e.date,
                    })
                  }
                />
                <Select
                  label="schedule"
                  value={e.recurrence}
                  values={['none', 'daily', 'weekly', 'monthly']}
                  change={(recurrence) => update(e.id, { recurrence })}
                />
                <label>
                  <input
                    type="checkbox"
                    checked={e.deadline}
                    onChange={(v) =>
                      update(e.id, { deadline: v.target.checked })
                    }
                  />
                  {wt('deadline')}
                </label>
              </details>
            </div>
            <Delete
              click={() =>
                save({ ...d, events: d.events.filter((x) => x.id !== e.id) })
              }
            />
          </div>
        ))}
        {!(
          d.view === 'agenda'
            ? events
            : events.filter((e) => e.occurrenceDate === selected)
        ).length && <p className="widget-empty">{wt('noEvents')}</p>}
      </div>
      <Add
        label="event"
        onAdd={(title) =>
          save({
            ...d,
            events: [...d.events, { id: uid(), title, ...draft, done: false }],
          })
        }
      />
      <div className="widget-row">
        <input
          aria-label={wt('deadline')}
          type="date"
          value={draft.date}
          onChange={(e) =>
            setDraft({
              ...draft,
              date: e.target.value
                ? localDate(parseDate(e.target.value))
                : today,
            })
          }
        />
        <Select
          label="schedule"
          value={draft.recurrence}
          values={['none', 'daily', 'weekly', 'monthly']}
          change={(recurrence) => setDraft({ ...draft, recurrence })}
        />
      </div>
      <label className="widget-check">
        <input
          type="checkbox"
          checked={draft.deadline}
          onChange={(e) => setDraft({ ...draft, deadline: e.target.checked })}
        />
        {wt('deadline')}
      </label>
    </>
  )
}
function Analytics({ data: d, save, cards = [] }: Props<'analytics'>) {
  const { dataset, missing } = analyticsValues(d, cards),
    max = dataset.reduce((value, x) => Math.max(value, Math.abs(x.value)), 1),
    total = dataset.reduce((s, x) => s + Math.max(0, x.value), 0)
  let offset = 0
  return (
    <>
      <div className="widget-row widget-between">
        <Select
          label="settings"
          value={d.mode}
          values={['line', 'bar', 'donut']}
          change={(mode) => save({ ...d, mode })}
        />
        <span className="widget-muted">{d.unit}</span>
      </div>
      {dataset.length ? (
        <>
          <svg
            className="widget-chart"
            viewBox="0 0 300 160"
            role="img"
            aria-label={`${wt(d.mode)}: ${dataset.map((x) => `${x.label} ${number(x.value)}`).join(', ')}`}
          >
            {d.mode === 'donut' ? (
              <>
                {dataset.map((x, i) => {
                  const length = total
                    ? (Math.max(0, x.value) / total) * 100
                    : 0
                  const old = offset
                  offset += length
                  return (
                    <circle
                      key={x.id}
                      cx="150"
                      cy="80"
                      r="58"
                      fill="none"
                      stroke="var(--accent)"
                      opacity={1 - (i / Math.max(1, dataset.length)) * 0.7}
                      strokeWidth="24"
                      pathLength="100"
                      strokeDasharray={`${length} ${100 - length}`}
                      strokeDashoffset={-old}
                      transform="rotate(-90 150 80)"
                    />
                  )
                })}
                <text x="150" y="85" textAnchor="middle">
                  {number(total)}
                </text>
              </>
            ) : (
              <>
                <path d="M12 80H288" stroke="var(--edge)" />
                {d.mode === 'bar' ? (
                  dataset.map((x, i) => (
                    <rect
                      key={x.id}
                      x={12 + (i * 276) / dataset.length}
                      y={x.value >= 0 ? 80 - (x.value / max) * 68 : 80}
                      width={Math.max(1, 276 / dataset.length - 5)}
                      height={(Math.abs(x.value) / max) * 68}
                      rx="3"
                      fill="var(--accent)"
                    />
                  ))
                ) : (
                  <polyline
                    points={dataset
                      .map(
                        (x, i) =>
                          `${12 + (i * 276) / Math.max(1, dataset.length - 1)},${80 - (x.value / max) * 68}`,
                      )
                      .join(' ')}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="3"
                  />
                )}
                {d.mode === 'line' &&
                  dataset.map((x, i) => (
                    <circle
                      key={x.id}
                      cx={12 + (i * 276) / Math.max(1, dataset.length - 1)}
                      cy={80 - (x.value / max) * 68}
                      r="3.5"
                      fill="var(--accent)"
                    />
                  ))}
              </>
            )}
          </svg>
          {d.mode === 'donut' && dataset.some((x) => x.value < 0) && (
            <small>{wt('positiveOnly')}</small>
          )}
          <div className="widget-data-list">
            {dataset.map((x) => (
              <div key={x.id} className="widget-row widget-between">
                <span>{x.label}</span>
                <strong>
                  {number(x.value)} {d.unit}
                </strong>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="widget-empty">{wt('noData')}</p>
      )}
      {missing && <p className="widget-warning">{wt('missing')}</p>}
      <Settings>
        <GlassSelect
          label={wt('source')}
          value={d.sourceId ?? ''}
          options={[
            { value: '', label: wt('manual') },
            ...cards
              .filter((c) => c.kind === 'table')
              .map((c) => ({ value: c.id, label: c.title || wt('source') })),
          ]}
          change={(sourceId) => save({ ...d, sourceId: sourceId || undefined })}
        />
        <Field label="unit">
          <input
            value={d.unit}
            onChange={(e) => save({ ...d, unit: e.target.value })}
          />
        </Field>
        {!d.sourceId && (
          <>
            {d.dataset.map((x) => (
              <div className="widget-row" key={x.id}>
                <input
                  aria-label={wt('label')}
                  value={x.label}
                  onChange={(e) =>
                    save({
                      ...d,
                      dataset: d.dataset.map((v) =>
                        v.id === x.id ? { ...v, label: e.target.value } : v,
                      ),
                    })
                  }
                />
                <input
                  aria-label={wt('value')}
                  type="number"
                  value={x.value}
                  onChange={(e) =>
                    save({
                      ...d,
                      dataset: d.dataset.map((v) =>
                        v.id === x.id
                          ? { ...v, value: Number(e.target.value) }
                          : v,
                      ),
                    })
                  }
                />
                <Delete
                  click={() =>
                    save({
                      ...d,
                      dataset: d.dataset.filter((v) => v.id !== x.id),
                    })
                  }
                />
              </div>
            ))}
            <Add
              label="label"
              onAdd={(label) =>
                save({
                  ...d,
                  dataset: [...d.dataset, { id: uid(), label, value: 0 }],
                })
              }
            />
          </>
        )}
      </Settings>
    </>
  )
}
function Habits({ data: d, save }: Props<'habits'>) {
  const today = localDate(),
    dates = Array.from({ length: 28 }, (_, i) => shiftDate(today, i - 27))
  const scheduled = (date: string) => habitScheduled(d, date)
  const toggle = (id: string, date: string) =>
    save({
      ...d,
      habits: d.habits.map((h) =>
        h.id === id
          ? {
              ...h,
              completions: h.completions.includes(date)
                ? h.completions.filter((x) => x !== date)
                : [...h.completions, date],
            }
          : h,
      ),
    })
  const streak = (completions: string[]) => habitStreak(completions, d, today)
  return (
    <>
      <div className="widget-row widget-between">
        <strong>
          {parseDate(today).toLocaleDateString(widgetLocale(), {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          })}
        </strong>
        <span className="widget-muted">
          {d.habits.filter((h) => h.completions.includes(today)).length}/
          {d.habits.length}
        </span>
      </div>
      {!d.habits.length && <p className="widget-empty">{wt('noHabits')}</p>}
      {d.habits.map((h) => (
        <section className="widget-habit" key={h.id}>
          <div className="widget-row">
            <input
              type="checkbox"
              aria-label={wt('complete')}
              checked={h.completions.includes(today)}
              disabled={!scheduled(today)}
              onChange={() => toggle(h.id, today)}
            />
            <input
              aria-label={wt('title')}
              value={h.title}
              onChange={(e) =>
                save({
                  ...d,
                  habits: d.habits.map((v) =>
                    v.id === h.id ? { ...v, title: e.target.value } : v,
                  ),
                })
              }
            />
            <Delete
              click={() =>
                save({ ...d, habits: d.habits.filter((v) => v.id !== h.id) })
              }
            />
          </div>
          <small>
            {wt('streak')} · {streak(h.completions)} {wt('days')}
          </small>
          <div className="widget-habit-grid">
            {dates.map((date) => (
              <button
                key={date}
                title={parseDate(date).toLocaleDateString(widgetLocale())}
                aria-label={`${h.title}: ${date}`}
                aria-pressed={h.completions.includes(date)}
                className={h.completions.includes(date) ? 'is-selected' : ''}
                disabled={!scheduled(date)}
                onClick={() => toggle(h.id, date)}
              >
                {parseDate(date).getDate()}
              </button>
            ))}
          </div>
        </section>
      ))}
      <Add
        label="habit"
        onAdd={(title) =>
          save({
            ...d,
            habits: [...d.habits, { id: uid(), title, completions: [] }],
          })
        }
      />
      <Settings>
        <Select
          label="schedule"
          value={d.schedule}
          values={['daily', 'weekly']}
          change={(schedule) => save({ ...d, schedule })}
        />
        {d.schedule === 'weekly' && (
          <div className="widget-row">
            {Array.from({ length: 7 }, (_, i) => (
              <button
                key={i}
                aria-pressed={d.days.includes(i)}
                className={d.days.includes(i) ? 'is-selected' : ''}
                onClick={() =>
                  save({
                    ...d,
                    days: d.days.includes(i)
                      ? d.days.filter((x) => x !== i)
                      : [...d.days, i],
                  })
                }
              >
                {new Date(2024, 0, 7 + i).toLocaleDateString(widgetLocale(), {
                  weekday: 'short',
                })}
              </button>
            ))}
          </div>
        )}
      </Settings>
    </>
  )
}
function Kanban({ data: d, save }: Props<'kanban'>) {
  const [drag, setDrag] = useState<string>()
  const update = (
    id: string,
    patch: Partial<WidgetOf<'kanban'>['tasks'][number]>,
  ) =>
    save({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    })
  return (
    <>
      <div className="widget-kanban-columns">
        {d.columns.map((column, index) => (
          <section
            className="widget-kanban-column"
            key={column.id}
            onDragOver={(e) => {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
            }}
            onDrop={(e) => {
              e.preventDefault()
              const id = drag || e.dataTransfer.getData('text/x-widget-task')
              if (d.tasks.some((t) => t.id === id))
                update(id, { columnId: column.id })
              setDrag(undefined)
            }}
          >
            <div className="widget-row">
              <input
                aria-label={wt('column')}
                value={column.title}
                placeholder={wt(
                  (['todo', 'doing', 'done'] as const)[index % 3],
                )}
                onChange={(e) =>
                  save({
                    ...d,
                    columns: d.columns.map((c) =>
                      c.id === column.id ? { ...c, title: e.target.value } : c,
                    ),
                  })
                }
              />
              <small>
                {d.tasks.filter((t) => t.columnId === column.id).length}
              </small>
              <Delete
                click={() =>
                  save({
                    ...d,
                    columns: d.columns.filter((c) => c.id !== column.id),
                    tasks: d.tasks.map((t) =>
                      t.columnId === column.id
                        ? {
                            ...t,
                            columnId:
                              d.columns.find((c) => c.id !== column.id)?.id ??
                              t.columnId,
                          }
                        : t,
                    ),
                  })
                }
              />
            </div>
            {d.tasks
              .filter((t) => t.columnId === column.id)
              .map((t) => (
                <article
                  draggable
                  key={t.id}
                  onDragStart={(e) => {
                    setDrag(t.id)
                    e.dataTransfer.setData('text/x-widget-task', t.id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragEnd={() => setDrag(undefined)}
                  className={`widget-kanban-task ${drag === t.id ? 'is-dragging' : ''}`}
                >
                  <div className="widget-row">
                    <input
                      aria-label={wt('title')}
                      value={t.title}
                      onChange={(e) => update(t.id, { title: e.target.value })}
                    />
                    <Delete
                      click={() =>
                        save({
                          ...d,
                          tasks: d.tasks.filter((x) => x.id !== t.id),
                        })
                      }
                    />
                  </div>
                  <div className="widget-row">
                    <span className={`widget-priority priority-${t.priority}`}>
                      {wt(t.priority)}
                    </span>
                    {t.deadline && (
                      <small
                        className={
                          t.deadline < localDate() ? 'widget-warning' : ''
                        }
                      >
                        {parseDate(t.deadline).toLocaleDateString(
                          widgetLocale(),
                          { month: 'short', day: 'numeric' },
                        )}
                      </small>
                    )}
                  </div>
                  <details>
                    <summary>{wt('settings')}</summary>
                    <Select
                      label="priority"
                      value={t.priority}
                      values={['low', 'normal', 'high']}
                      change={(priority) => update(t.id, { priority })}
                    />
                    <input
                      aria-label={wt('deadline')}
                      type="date"
                      value={t.deadline}
                      onChange={(e) =>
                        update(t.id, { deadline: e.target.value })
                      }
                    />
                    <GlassSelect
                      label={wt('column')}
                      value={t.columnId}
                      options={d.columns.map((c, i) => ({
                        value: c.id,
                        label:
                          c.title ||
                          wt((['todo', 'doing', 'done'] as const)[i % 3]),
                      }))}
                      change={(columnId) => update(t.id, { columnId })}
                    />
                  </details>
                </article>
              ))}
            {!d.tasks.some((t) => t.columnId === column.id) && (
              <p className="widget-empty">{wt('noTasks')}</p>
            )}
            <Add
              label="task"
              onAdd={(title) =>
                save({
                  ...d,
                  tasks: [
                    ...d.tasks,
                    {
                      id: uid(),
                      title,
                      columnId: column.id,
                      priority: 'normal',
                      deadline: '',
                    },
                  ],
                })
              }
            />
          </section>
        ))}
      </div>
      <Add
        label="column"
        onAdd={(title) =>
          save({ ...d, columns: [...d.columns, { id: uid(), title }] })
        }
      />
      {d.tasks
        .filter((t) => !d.columns.some((c) => c.id === t.columnId))
        .map((t) => (
          <div key={t.id} className="widget-row">
            <span>{t.title}</span>
            <GlassSelect
              label={wt('column')}
              value={t.columnId}
              options={d.columns.map((c) => ({
                value: c.id,
                label: c.title || wt('column'),
              }))}
              change={(columnId) => update(t.id, { columnId })}
            />
            <Delete
              click={() =>
                save({ ...d, tasks: d.tasks.filter((x) => x.id !== t.id) })
              }
            />
          </div>
        ))}
    </>
  )
}
