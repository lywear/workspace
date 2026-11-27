import { z } from 'zod'
import { isWidgetKind } from './widgets'
import { widgetSchema } from './widgetSchema'
import { kinds, type Kind } from './model'
import { accents, themes } from './preferences'
import { languages } from './language'

const text = z.string()
const id = text.min(1).max(200)
const camera = z.object({ x: z.number(), y: z.number(), scale: z.number().positive(), viewport: z.literal('full').optional() })
const assetRef = z.object({ asset: id })
const rgba = z.string().regex(/^#[a-f\d]{6}$/i)
const point = z.object({ x: z.number(), y: z.number() })
const imageView = z.object({
  turn: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  ratio: z.enum(['original', '1:1', '4:3', '16:9', '3:4']),
  top: z.number().nonnegative(), bottom: z.number().nonnegative(), left: z.number().nonnegative(), right: z.number().nonnegative(),
}).refine(value => value.left + value.right < 100 && value.top + value.bottom < 100)
const artwork = z.object({
  mode: z.enum(['brush', 'marker', 'shape', 'line']), shape: z.enum(['rectangle', 'rounded', 'circle', 'ellipse', 'triangle']),
  color: rgba, width: z.number().positive(), fill: rgba, filled: z.boolean(), dashed: z.boolean(),
  arrows: z.enum(['none', 'end', 'start', 'both']), points: z.array(point).min(1),
}).refine(value => value.mode !== 'line' || value.points.length >= 2)
const attrs = z.record(text, z.union([text, z.number(), z.boolean(), z.null()]))
const rich: z.ZodType = z.lazy(() => z.object({
  type: z.enum(['doc', 'paragraph', 'text', 'hardBreak', 'heading', 'blockquote', 'bulletList', 'orderedList', 'listItem', 'codeBlock', 'horizontalRule']).optional(),
  attrs: attrs.optional(), text: text.optional(), content: z.array(rich).optional(),
  marks: z.array(z.object({ type: z.enum(['textStyle', 'bold', 'italic', 'underline', 'strike', 'code', 'link']), attrs: attrs.optional() })).optional(),
}))
const note = z.object({ title: text, body: text, richText: rich.optional() })
const side = z.enum(['top', 'right', 'bottom', 'left'])
const card = note.extend({
  id, kind: z.enum(Object.keys(kinds) as [Kind, ...Kind[]]), x: z.number(), y: z.number(), w: z.number().positive(), h: z.number().positive(),
  tone: z.enum(['sand', 'sage', 'slate', 'rose']).optional(), linkedNoteId: id.optional(),
  parentId: id.optional(), boardId: id.optional(), order: z.number().optional(), collapsed: z.boolean().optional(), locked: z.boolean().optional(),
  url: text.optional(), image: z.union([assetRef, text.refine(value => {
    try { return /^https?:$/.test(new URL(value, location.href).protocol) } catch { return false }
  })]).optional(), attachment: assetRef.optional(), imageView: imageView.optional(),
  imageAnnotations: z.array(z.object({ id, color: rgba, width: z.number().positive(), points: z.array(point).min(1) })).optional(),
  linkPreview: z.object({ title: text.optional(), description: text.optional(), image: text.optional(), site: text.optional() }).optional(),
  embedMetadata: z.object({ title: text.optional(), author: text.optional(), description: text.optional(), image: text.optional(),
    language: text.optional(), stars: z.number().int().nonnegative().optional() }).optional(),
  widget: widgetSchema.optional(),
  art: artwork.optional(), swatches: z.array(rgba).optional(),
  tasks: z.array(z.object({ id, text, done: z.boolean() })).optional(),
  table: z.object({ columns: z.array(z.object({ id, width: z.number().positive() })).min(1),
    rows: z.array(z.object({ id, cells: z.record(id, text) })).min(1) }).optional(),
}).refine(value => !isWidgetKind(value.kind) || value.widget?.type === value.kind, { message: 'Widget data must match card kind' })
const board = z.object({
  id, name: text, color: text, updated: z.number(), nested: z.boolean().optional(), nestedModified: z.boolean().optional(), favorite: z.boolean().optional(), formerInbox: z.boolean().optional(),
  cards: z.array(card), connections: z.array(z.object({ id, from: id, to: id, fromSide: side.optional(), toSide: side.optional() })),
  releasedBoardIds: z.array(id).optional(), camera: camera.optional(),
  welcome: z.literal(true).optional(),
  trash: z.object({ root: id, deletedAt: z.number().int().min(0).max(8_640_000_000_000_000) }).optional(),
})
const template = z.object({ id, name: text, board, branches: z.array(board) })

const brief = z.object({id,title:text,description:text,category:text,tags:text,platform:id,boardId:z.union([id,z.literal('')])})
const studioSchema = z.object({platforms:z.array(z.object({value:id,label:text.min(1),deleted:z.boolean().optional()})).optional(),ideas:z.array(brief),projects:z.array(brief.extend({
  format:z.enum(['short','long','review','experiment']),status:z.enum(['idea','prep','shoot','edit','ready','published']),date:text,
  script:z.partialRecord(z.enum(['hook','main','ending']),z.object({body:text,richText:rich.optional()})),
  scenes:z.array(z.object({id,title:text,frame:text,voice:text,duration:z.number().nonnegative(),mediaId:id.optional()})),
  tasks:z.array(z.object({id,text,done:z.boolean()})),
}))})
export const backupManifest = z.object({
  format: z.literal('workspace-backup'),
  version: z.union([z.literal(1), z.literal(2)]),
  workspace: z.object({ active: id, boards: z.array(board), templates: z.array(template).optional(), sharedNotes: z.record(id, note).optional(), studio:studioSchema.optional() }),
  media: z.array(z.object({ path: text.regex(/^media\/\d+$/), size: z.number().int().nonnegative(), type: text,
    sha256: text.regex(/^[a-f\d]{64}$/), name: text.optional(), modified: z.number().optional() })),
  cameras: z.array(z.tuple([id, camera])),
  preferences: z.object({ dock: z.enum(['bottom', 'top', 'left', 'right']).transform(edge => edge === 'left' ? 'right' as const : edge), snap: z.boolean(), appearance: z.object({ theme: z.enum(themes), accent: z.enum(accents) }).optional(), language: z.enum(languages).optional() }),
})
