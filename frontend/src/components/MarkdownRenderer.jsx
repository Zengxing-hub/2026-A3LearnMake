/**
 * Markdown 渲染组件
 * 支持 GFM（表格/任务列表）、数学公式（KaTeX）、代码语法高亮（Prism）
 * @param {{ content: string, size?: 'sm'|'base' }} props
 */
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneLight } from 'react-syntax-highlighter/dist/esm/styles/prism'
import 'katex/dist/katex.min.css'

export default function MarkdownRenderer({ content, size = 'sm' }) {
  const proseClass = size === 'base' ? 'prose prose-base' : 'prose prose-sm'
  return (
    <div className={`${proseClass} max-w-none`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          // 自定义代码块渲染：带语言标记的使用语法高亮，否则折叠成普通代码块
          code({ node, inline, className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '')
            const codeStr = String(children).replace(/\n$/, '')
            if (!inline && match) {
              return (
                <SyntaxHighlighter
                  style={oneLight}
                  language={match[1]}
                  PreTag="div"
                  customStyle={{ fontSize: '0.8rem', borderRadius: '0.5rem' }}
                  {...props}
                >
                  {codeStr}
                </SyntaxHighlighter>
              )
            }
            if (!inline) {
              return (
                <SyntaxHighlighter
                  style={oneLight}
                  PreTag="div"
                  customStyle={{ fontSize: '0.8rem', borderRadius: '0.5rem' }}
                  {...props}
                >
                  {codeStr}
                </SyntaxHighlighter>
              )
            }
            // 行内代码直接用粉色背景包裹
            return (
              <code className="bg-slate-100 text-pink-600 px-1 py-0.5 rounded text-sm" {...props}>
                {children}
              </code>
            )
          },
        }}
      >
        {content || '...'}
      </ReactMarkdown>
    </div>
  )
}
