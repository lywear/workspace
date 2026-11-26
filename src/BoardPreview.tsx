import { FolderKanban } from 'lucide-react'
import { bounds, edgePath } from './geometry'
import { visibleCards } from './organization'
import { useImage } from './useImage'
import type { Board, Card } from './model'

function PreviewImage({ card }: { card: Card }) {
  const source = useImage(card.image)
  if (!source) return null
  const inset = 11
  return <svg x={card.x + inset} y={card.y + 28} width={Math.max(1, card.w - inset * 2)} height={Math.max(1, card.h - 52)}>
    <image href={source} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
  </svg>
}

export function BoardPreview({ board }: { board: Board }) {
  const cards = visibleCards(board.cards).slice(-24)
  const box = bounds(cards)
  const margin = Math.max(box.w, box.h) * .1
  const byId = new Map(cards.map(card => [card.id, card]))
  return <div className="board-preview" aria-hidden="true">
    {cards.length ? <svg viewBox={`${box.x - margin} ${box.y - margin} ${box.w + margin * 2} ${box.h + margin * 2}`}>
      {board.connections.map(line => {
        const from = byId.get(line.from)
        const to = byId.get(line.to)
        return from && to ? <path key={line.id} d={edgePath(from, to, line.fromSide, line.toSide).path} /> : null
      })}
      {cards.map(card => <g key={card.id} data-tone={card.tone} className={card.kind === 'sticky' ? 'preview-sticky' : undefined}>
        <rect x={card.x} y={card.y} width={card.w} height={card.h} rx={11} />
        {card.kind === 'image' ? <PreviewImage card={card} /> : <>
          <rect className="preview-title" x={card.x + 16} y={card.y + 24} width={card.w * .49} height={7} rx={3} />
          <rect className="preview-line" x={card.x + 16} y={card.y + 46} width={card.w * .65} height={5} rx={2} />
          <rect className="preview-line" x={card.x + 16} y={card.y + 59} width={card.w * .4} height={5} rx={2} />
        </>}
      </g>)}
    </svg> : <FolderKanban size={28} strokeWidth={1.25} />}
  </div>
}
