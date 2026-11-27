import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useSpringSurface } from './springSurface'
import { useVerticalMorph } from './verticalMorph'

export type SelectOption<T> = { value: T; label: string }

export function GlassSelect<T extends string>({ label, value, options, change, disabled, compactIcon, compactLabel }: {
  label: string; value: T; options: readonly SelectOption<T>[]; change: (value: T) => void; disabled?: boolean; compactIcon?: ReactNode; compactLabel?: string
}) {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const id = useId()
  const menu = useSpringSurface(open, node => {
    if (node.matches(':popover-open')) node.hidePopover()
  })
  const keyboardOpening = useRef<number | null>(null)
  const search = useRef({ text: '', time: 0 })

  useLayoutEffect(() => {
    if (!open) return
    const button = anchor.current!
    const list = menu.current!
    if (!list.matches(':popover-open')) list.showPopover()
    const place = () => {
      const rect = (button.closest('.tool-settings') ?? button).getBoundingClientRect()
      const inset = 8, gap = 12
      const below = Math.max(0, window.innerHeight - rect.bottom - gap - inset)
      const above = Math.max(0, rect.top - gap - inset)
      const contentHeight = Math.min(330, list.scrollHeight + 2)
      if (compactIcon && button.closest('[data-edge="left"]') && window.innerWidth - rect.right >= 164) {
        list.dataset.side = 'right'
        list.style.minWidth = '144px'
        list.style.maxHeight = `${Math.min(330, window.innerHeight - 16)}px`
        const width = list.offsetWidth
        list.style.left = `${Math.max(inset, Math.min(rect.right + gap, window.innerWidth - width - inset))}px`
        list.style.top = `${Math.max(inset, Math.min(rect.top, window.innerHeight - list.offsetHeight - inset))}px`
        return
      }
      const prefersUp = button.closest('[data-edge="bottom"]') !== null
      const upward = (prefersUp || below < contentHeight) && (above >= contentHeight || above > below)
      const maxHeight = Math.min(330, upward ? above : below)
      list.dataset.side = upward ? 'top' : 'bottom'
      list.style.minWidth = `${Math.min(window.innerWidth - 2 * inset, Math.max(144, rect.width))}px`
      list.style.maxHeight = `${maxHeight}px`
      const width = list.offsetWidth
      list.style.left = `${Math.max(inset, Math.min(rect.left, window.innerWidth - width - inset))}px`
      list.style.top = `${upward ? Math.max(inset, rect.top - gap - list.offsetHeight) : rect.bottom + gap}px`
    }
    place()
    const rows = list.querySelectorAll<HTMLButtonElement>('[role="option"]')
    if (keyboardOpening.current !== null) rows[keyboardOpening.current]?.focus({ preventScroll: true })
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
    keyboardOpening.current = null
    const observer = new ResizeObserver(place)
    observer.observe(button)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { observer.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [compactIcon, menu, open])
  useVerticalMorph(menu, '.glass-option', '[aria-selected="true"]', open ? value : false)

  useEffect(() => {
    if (!open) return
    function dismiss(event: Event) {
      const target = event.target
      if (target instanceof Node && target !== anchor.current && !anchor.current?.contains(target) && !menu.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss, true)
    document.addEventListener('focusin', dismiss)
    return () => { document.removeEventListener('pointerdown', dismiss, true); document.removeEventListener('focusin', dismiss) }
  }, [menu, open])

  function close() {
    setOpen(false)
    anchor.current?.focus({ preventScroll: true })
  }

  function navigate(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return
    const { key } = event
    if (key === 'Escape' && open) {
      event.preventDefault(); event.stopPropagation(); close(); return
    }
    if (key === 'Tab' && open) { close(); return }
    const rows = [...menu.current!.querySelectorAll<HTMLButtonElement>('[role="option"]')]
    const focused = rows.indexOf(document.activeElement as HTMLButtonElement)
    const selected = Math.max(0, options.findIndex(option => option.value === value))
    const position = focused < 0 ? selected : focused
    let next: number
    if (key === 'ArrowDown') next = open ? Math.min(rows.length - 1, position + 1) : selected
    else if (key === 'ArrowUp') next = open ? Math.max(0, position - 1) : selected
    else if (key === 'Home') next = 0
    else if (key === 'End') next = rows.length - 1
    else if (!open && (key === 'Enter' || key === ' ')) next = selected
    else if (open && key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = performance.now()
      const text = (now - search.current.time >= 550 ? '' : search.current.text) + key.toLocaleLowerCase()
      search.current = { time: now, text }
      next = options.findIndex(option => option.label.toLocaleLowerCase().startsWith(text))
      if (next < 0) return
    } else return
    event.preventDefault()
    event.stopPropagation()
    if (!open) { keyboardOpening.current = next; setOpen(true) }
    else rows[next]?.focus({ preventScroll: true })
    if (open) rows[next]?.scrollIntoView({ block: 'nearest' })
  }

  return <div className="glass-select" data-compact-option={compactIcon ? true : undefined} onKeyDown={navigate}>
    <button ref={anchor} className="glass-select-trigger" type="button" role="combobox" aria-label={label}
      title={compactIcon ? options.find(option => option.value === value)?.label : undefined} aria-controls={id} aria-haspopup="listbox" aria-expanded={open} disabled={disabled || !options.length}
      onClick={() => setOpen(!open)}>
      {compactIcon && <i className="glass-compact-icon" aria-hidden="true">{compactIcon}</i>}<span>{options.find(option => option.value === value)?.label}</span><ChevronDown size={14} aria-hidden="true" />
    </button>
    {compactLabel && <span className="glass-compact-label" aria-hidden="true">{compactLabel}</span>}
    <div id={id} ref={menu} popover="manual" className="glass-list spring-surface" role="listbox" aria-label={label} aria-hidden={!open} inert={!open} data-overlay>
      <div className="menu-highlight" data-morph-marker aria-hidden="true" hidden />
      {options.map(option => <button type="button" role="option" className="glass-option" key={option.value} tabIndex={-1}
        aria-selected={option.value === value} onClick={() => { change(option.value); close() }}>
        <span>{option.label}</span>{option.value === value && <Check size={14} aria-hidden="true" />}
      </button>)}
    </div>
  </div>
}
