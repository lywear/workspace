import { t } from './language'
import { Fragment, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react'
import { clamp, morphLead as lead, morphTrail as trail, snap, spring, springLoop } from './spring'

type Tool = {
  label: string; shortcut?: string; icon: ReactNode; action: () => void
  controls?: string; buttonRef?: Ref<HTMLButtonElement>
  divider?: boolean; primary?: boolean; disabled?: boolean; pressed?: boolean; expanded?: boolean
}

export function MorphToolbar({ tools, suppressText = false }: { tools: Tool[]; suppressText?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const controller = useRef<{ point: (index: number, pop?: boolean) => void; leave: () => void }>(null)

  useLayoutEffect(() => {
    const bar = root.current!
    const tip = bar.querySelector<HTMLElement>('.morph-tip')!
    const tail = bar.querySelector<HTMLElement>('.morph-tail')!
    const highlight = bar.querySelector<HTMLElement>('.morph-highlight')!
    const buttons = [...bar.querySelectorAll<HTMLButtonElement>('.tool-button')]
    const icons = [...bar.querySelectorAll<HTMLElement>('.tool-icon')]
    const labels = [...tip.querySelectorAll<HTMLElement>('.morph-label')].map(node => ({ node, alpha: spring(0, 420, 32), direction: 0 }))
    const pop = buttons.map(() => spring(1, 520, 16))
    const left = spring(0, lead.k, lead.c)
    const right = spring(0, lead.k, lead.c)
    const leadingHighlight = spring(0, lead.k, lead.c)
    const trailingHighlight = spring(0, lead.k, lead.c)
    const center = spring(0, 300, 22)
    const alpha = spring(0, 420, 24)
    let current = -1
    let hideTimer = 0
    let minX = -Infinity
    let maxX = Infinity
    const values = [left, right, leadingHighlight, trailingHighlight, center, alpha, ...pop, ...labels.map(label => label.alpha)]

    const loop = springLoop(() => values, () => {
      const a = clamp(alpha.x, 0, 1.15)
      const opacity = clamp(alpha.x, 0, 1)
      const start = Math.min(left.x, right.x - 30)
      const width = Math.min(right.x - start, maxX - minX)
      const x = clamp(start, minX, maxX - width)
      tip.style.width = `${width}px`
      tip.style.opacity = String(opacity)
      tip.style.transform = `translate(${x}px, ${(1 - a) * 6}px) scale(${.72 + .28 * a})`
      tail.style.opacity = String(opacity)
      tail.style.transform = `translate(${clamp(center.x, x + 12, x + width - 12) - 5}px, ${(1 - a) * 8}px) rotate(45deg) scale(${a})`
      const hx = Math.min(leadingHighlight.x, trailingHighlight.x - 20)
      highlight.style.transform = `translateX(${hx}px)`
      highlight.style.width = `${trailingHighlight.x - hx}px`
      highlight.style.opacity = String(opacity)
      labels.forEach(({ node, alpha, direction }) => {
        const opacity = clamp(alpha.x, 0, 1)
        node.style.opacity = String(opacity)
        node.style.transform = `translateX(calc(-50% + ${direction * (1 - opacity) * 14}px))`
      })
      icons.forEach((icon, index) => { icon.style.transform = `scale(${pop[index].x})` })
    })

    controller.current = {
      point(index, pressed = false) {
        window.clearTimeout(hideTimer)
        if (index !== current) {
          const button = buttons[index]
          const rail = bar.getBoundingClientRect()
          const canvas = bar.closest('.canvas')?.getBoundingClientRect()
          if (canvas) {
            minX = canvas.left - rail.left + 6
            maxX = canvas.right - rail.left - 6
          }
          const direction = current < 0 ? 0 : Math.sign(index - current)
          const first = alpha.x < .3
          const half = labels[index].node.offsetWidth / 2
          center.t = button.offsetLeft + button.offsetWidth / 2
          left.t = center.t - half
          right.t = center.t + half
          leadingHighlight.t = button.offsetLeft
          trailingHighlight.t = button.offsetLeft + button.offsetWidth
          if (first) [left, right, center, leadingHighlight, trailingHighlight].forEach(snap)
          else {
            ;[right, trailingHighlight].forEach(s => Object.assign(s, direction >= 0 ? lead : trail))
            ;[left, leadingHighlight].forEach(s => Object.assign(s, direction >= 0 ? trail : lead))
          }
          labels.forEach((label, i) => {
            if (i === index) label.direction = direction
            else if (label.alpha.t === 1) label.direction = -direction
            label.alpha.t = i === index ? 1 : 0
            if (first) snap(label.alpha)
          })
          current = index
        }
        alpha.t = 1
        if (pressed) {
          pop[index].x = .78
          alpha.x = Math.min(alpha.x, .9)
        }
        loop.wake()
      },
      leave() {
        window.clearTimeout(hideTimer)
        const hide = () => { current = -1; alpha.t = 0; loop.wake() }
        if (loop.reduced()) hide()
        else hideTimer = window.setTimeout(hide, 140)
      },
    }
    return () => { window.clearTimeout(hideTimer); loop.dispose(); controller.current = null }
  }, [])

  return <div ref={root} className="tools" data-text-hidden={suppressText || undefined} role="toolbar" aria-label={t('canvasTools')} onPointerLeave={() => controller.current?.leave()}>
    <div className="morph-highlight" aria-hidden="true" />
    {tools.map((tool, index) => <Fragment key={tool.label}>
      {tool.divider && <i aria-hidden="true" />}
      <button ref={tool.buttonRef} type="button" className={`tool-button${tool.primary ? ' add-tool' : ''}${tool.pressed ? ' active-tool' : ''}`}
        aria-label={tool.label} aria-keyshortcuts={tool.shortcut?.replace('Ctrl', 'Control')} aria-pressed={tool.pressed} aria-expanded={tool.expanded} aria-controls={tool.controls} disabled={tool.disabled}
        onPointerEnter={() => controller.current?.point(index)} onFocus={() => controller.current?.point(index)}
        onBlur={() => controller.current?.leave()} onClick={() => { controller.current?.point(index, true); tool.action() }}>
        <span className="tool-icon">{tool.icon}</span>
      </button>
    </Fragment>)}
    <div className="morph-tail" aria-hidden="true" />
    <div className="morph-tip" aria-hidden="true">
      {tools.map(tool => <span className="morph-label" key={tool.label}>{tool.label}{tool.shortcut && <kbd>{tool.shortcut}</kbd>}</span>)}
    </div>
  </div>
}
