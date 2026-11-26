import { Fragment, type ReactNode } from 'react'
import type { JSONContent } from '@tiptap/react'
import { safeUrl } from './model'

export function plainRichText(text: string): JSONContent {
  return { type: 'doc', content: text.split(/\r?\n/).map(line => ({
    type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {}),
  })) }
}

function renderNode(node: JSONContent): ReactNode {
  const children = node.content?.map((child, i) => <Fragment key={i}>{renderNode(child)}</Fragment>)
  switch (node.type) {
    case 'text': return node.marks?.reduce<ReactNode>((copy, mark) => {
      switch (mark.type) {
        case 'bold': return <strong>{copy}</strong>
        case 'italic': return <em>{copy}</em>
        case 'underline': return <u>{copy}</u>
        case 'strike': return <s>{copy}</s>
        case 'code': return <code>{copy}</code>
        case 'link': {
          const url = typeof mark.attrs?.href === 'string' ? safeUrl(mark.attrs.href) : undefined
          return url ? <a href={url.href} target="_blank" rel="noreferrer" onDoubleClick={event => event.stopPropagation()}>{copy}</a> : copy
        }
        case 'textStyle': return <span style={{ color: mark.attrs?.color }}>{copy}</span>
        default: return copy
      }
    }, node.text) ?? node.text
    case 'paragraph': return <p>{children}</p>
    case 'heading': return node.attrs?.level === 2 ? <h2>{children}</h2> : <h3>{children}</h3>
    case 'blockquote': return <blockquote>{children}</blockquote>
    case 'bulletList': return <ul>{children}</ul>
    case 'orderedList': return <ol start={Number(node.attrs?.start) || 1}>{children}</ol>
    case 'listItem': return <li>{children}</li>
    case 'codeBlock': return <pre><code>{children}</code></pre>
    case 'hardBreak': return <br />
    case 'horizontalRule': return <hr />
    default: return children
  }
}

export function RichPreview({ content }: { content: JSONContent }) {
  return <div className="rich-copy" data-inline-field="body">{renderNode(content)}</div>
}
