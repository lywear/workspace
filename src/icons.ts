import { AlignLeft, CheckSquare2, Columns2, FolderKanban, Group, Image, Link2, ScanLine, StickyNote } from 'lucide-react'
import type { Kind } from './model'
export const kindIcons = { note: AlignLeft, sticky: StickyNote, checklist: CheckSquare2, image: Image, link: Link2, column: Columns2, section: ScanLine, group: Group, board: FolderKanban } satisfies Record<Kind, typeof Image>
