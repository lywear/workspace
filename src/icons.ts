import { AlignLeft, CheckSquare2, Columns2, File, FileText, FolderKanban, Group, Image, Link2, MoveUpRight, Palette, Pencil, ScanLine, Shapes, StickyNote, Table2 } from 'lucide-react'
import type { Kind } from './model'
export const kindIcons = { note: AlignLeft, sticky: StickyNote, checklist: CheckSquare2, image: Image, link: Link2, column: Columns2, section: ScanLine, group: Group, board: FolderKanban, drawing: Pencil, shape: Shapes, line: MoveUpRight, palette: Palette, file: File, document: FileText, table: Table2 } satisfies Record<Kind, typeof Image>
