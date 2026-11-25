import { AlignLeft, CheckSquare2, Image, Link2, StickyNote } from 'lucide-react'
import type { Kind } from './model'
export const kindIcons = { note: AlignLeft, sticky: StickyNote, checklist: CheckSquare2, image: Image, link: Link2 } satisfies Record<Kind, typeof Image>
