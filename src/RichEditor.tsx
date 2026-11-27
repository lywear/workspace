import { t } from './language'
import { useState } from 'react'
import { EditorContent, useEditor, useEditorState, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Color, TextStyle } from '@tiptap/extension-text-style'
import { Bold, Braces, Italic, Link2, List, ListOrdered, Quote, Underline } from 'lucide-react'
import { safeUrl } from './model'
import { GlassSelect } from './GlassSelect'

const extensions = [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }), TextStyle, Color]

export default function RichEditor({ value, onChange, autofocus = false }: {
  value: JSONContent; onChange: (document: JSONContent, text: string) => void; autofocus?: boolean
}) {
  const editor = useEditor({
    extensions, content: value, autofocus: autofocus ? 'end' : false,
    editorProps: { attributes: { role: 'textbox', 'aria-label': t('richText'), 'aria-multiline': 'true', 'data-editor-field': 'body' } },
    onUpdate: ({ editor }) => onChange(editor.getJSON(), editor.getText({ blockSeparator: '\n' })),
  })
  const active = useEditorState({ editor, selector: ({ editor }) => ({
    bold: editor.isActive('bold'), italic: editor.isActive('italic'), underline: editor.isActive('underline'),
    words: editor.isActive('bulletList'), ordered: editor.isActive('orderedList'), quote: editor.isActive('blockquote'),
    code: editor.isActive('code'), link: editor.isActive('link'), color: editor.getAttributes('textStyle').color,
    heading: editor.isActive('heading', { level: 2 }) ? '2' : editor.isActive('heading', { level: 3 }) ? '3' : '0',
  }) })
  const [address, setAddress] = useState<string>()
  const [linkError, setLinkError] = useState(false)
  const [selection, setSelection] = useState<{ from: number; to: number }>()
  const actions = [
    { title: t('bold'), icon: Bold, active: active.bold, action: () => editor.chain().focus().toggleBold().run() },
    { title: t('italic'), icon: Italic, active: active.italic, action: () => editor.chain().focus().toggleItalic().run() },
    { title: t('underline'), icon: Underline, active: active.underline, action: () => editor.chain().focus().toggleUnderline().run() },
    { title: t('bulletedList'), icon: List, active: active.words, action: () => editor.chain().focus().toggleBulletList().run() },
    { title: t('numberedList'), icon: ListOrdered, active: active.ordered, action: () => editor.chain().focus().toggleOrderedList().run() },
    { title: t('blockQuote'), icon: Quote, active: active.quote, action: () => editor.chain().focus().toggleBlockquote().run() },
    { title: t('code'), icon: Braces, active: active.code, action: () => editor.chain().focus().toggleCode().run() },
    { title: t('inlineLink'), icon: Link2, active: active.link, action: () => {
      setSelection({ from: editor.state.selection.from, to: editor.state.selection.to })
      setAddress(editor.getAttributes('link').href ?? '')
      setLinkError(false)
    } },
  ]

  function saveLink(remove = false) {
    const url = safeUrl(address)
    if (!remove && !url) { setLinkError(true); return }
    const chain = editor.chain().focus()
    if (selection) chain.setTextSelection(selection)
    if (remove) chain.extendMarkRange('link').unsetLink().run()
    else if (selection?.from === selection?.to && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: address!.trim(), marks: [{ type: 'link', attrs: { href: url!.href } }] }).run()
    } else chain.extendMarkRange('link').setLink({ href: url!.href }).run()
    setAddress(undefined)
  }

  return <div className="rich-editor">
    <div className="rich-toolbar" aria-label={t('textFormatting')}>
      <GlassSelect label={t('paragraphStyle')} value={active.heading} options={[{ value: '0', label: t('paragraph') }, { value: '2', label: t('title') }, { value: '3', label: t('subheading') }]} change={value => {
        const chain = editor.chain().focus()
        if (value === '0') chain.setParagraph().run()
        else chain.setHeading({ level: value === '2' ? 2 : 3 }).run()
      }} />
      {actions.map(({ title, icon: Icon, active, action }) => <button key={title} type="button" className="icon-button" title={title} aria-label={title} aria-pressed={active}
        onMouseDown={event => event.preventDefault()} onClick={action}><Icon size={15} /></button>)}
      <input type="color" title={t('textColor')} aria-label={t('textColor')} value={/^#[\da-f]{6}$/i.test(active.color ?? '') ? active.color : '#e3e3e3'}
        onChange={event => editor.chain().setColor(event.target.value).run()} />
      {active.color && <button type="button" className="inline-task-add" onClick={() => editor.chain().focus().unsetColor().run()}>{t('resetColor')}</button>}
    </div>
    {address !== undefined && <div className="rich-link">
      <input autoFocus inputMode="url" aria-label={t('linkAddress')} placeholder="https://" value={address} onChange={event => setAddress(event.target.value)}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') { event.stopPropagation(); setAddress(undefined); editor.commands.focus() }
          if (event.key === 'Enter') { event.preventDefault(); saveLink() }
        }} />
      <button type="button" className="inline-task-add" onClick={() => saveLink()}>{t('apply')}</button>
      {active.link && <button type="button" className="inline-task-add" onClick={() => saveLink(true)}>{t('removeLink')}</button>}
      {linkError && <span role="alert" className="field-error">{t('enterAWebsiteAddress')}</span>}
    </div>}
    <EditorContent className="rich-copy" editor={editor} />
  </div>
}
