/**
 * Mermaid 思维导图渲染组件
 * 支持 mindmap 语法渲染、SVG 样式增强、缩放控制、源码容错处理
 */
import { useEffect, useRef, useState } from 'react'
import mermaid from 'mermaid'

let initialized = false

// 初始化 Mermaid（全局只执行一次）
function ensureInitialized() {
  if (!initialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      themeVariables: {
        primaryColor: '#f5f3ff',
        primaryBorderColor: '#7c3aed',
        primaryTextColor: '#3b0764',
        lineColor: '#c4b5fd',
        secondaryColor: '#ecfeff',
        tertiaryColor: '#fff7ed',
        fontFamily: 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '25px',
      },
      mindmap: {
        padding: 8,
        maxWidth: 900,
      },
    })
    initialized = true
  }
}

/**
 * 增强渲染后的 SVG 视觉效果
 * - 添加阴影滤镜
 * - 圆角矩形节点
 * - 连接线加粗
 * - 文字加粗
 */
function enhanceSvg(svgEl) {
  if (!svgEl) return
  // 添加投影滤镜定义
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
  defs.innerHTML = `
    <filter id="mm-shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#4c1d95" flood-opacity="0.12"/>
    </filter>
    <filter id="mm-shadow-root" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#7c3aed" flood-opacity="0.25"/>
    </filter>
  `
  svgEl.insertBefore(defs, svgEl.firstChild)

  // 连接线样式
  svgEl.querySelectorAll('path').forEach(p => {
    p.setAttribute('stroke-width', '2')
    p.setAttribute('stroke-linecap', 'round')
  })

  // 分支矩形节点：圆角 + 阴影
  svgEl.querySelectorAll('g.node > rect, rect.node').forEach((r, i) => {
    r.setAttribute('rx', '10')
    r.setAttribute('ry', '10')
    r.setAttribute('filter', 'url(#mm-shadow)')
    r.style.transition = 'all 0.2s ease'
  })

  // 根节点圆形：阴影
  svgEl.querySelectorAll('circle').forEach(c => {
    c.setAttribute('filter', 'url(#mm-shadow-root)')
    c.style.transition = 'all 0.2s ease'
  })

  // 文字加粗
  svgEl.querySelectorAll('text').forEach(t => {
    t.style.fontWeight = '600'
  })
}

/**
 * 清理/规范化 mindmap 代码
 * 解决 Mermaid 解析器对中文括号和缩进敏感的问题
 * - 将中文括号保护为占位符
 * - 根据缩进重建树结构，统一输出 2 空格缩进
 * - 去掉空行，避免解析器中断
 */
function sanitizeMindmapCode(code) {
  const lines = code.split('\n')
    .map(l => l.trimEnd())
    .filter(l => l.trim().length > 0)

  if (lines.length < 2) return lines.join('\n')

  // Separate mindmap declaration from content
  const isMindmap = lines[0].trim() === 'mindmap'
  const contentLines = isMindmap ? lines.slice(1) : lines
  const indents = contentLines.map(l => (l.match(/^(\s*)/) || [''])[1].length)

  // Build tree from indent levels
  const root = { children: [], indent: -1 }
  const stack = [root]

  for (let i = 0; i < contentLines.length; i++) {
    let text = contentLines[i].trim()
    const indent = indents[i]

    // Mermaid mindmap parser treats any lone ) as NODE_DEND
    // Protect shape markers (((...))  ))at-end  ((at-anywhere) then replace rest
    const hasBangEnd = text.endsWith('))')
    let inner = text.replace(/\(\(/g, '\x00OPEN\x00')
    if (hasBangEnd) {
      inner = inner.slice(0, -2) + '\x00CLOSE\x00'
    }
    inner = inner.replace(/\(/g, '（').replace(/\)/g, '）')
    inner = inner.replace(/\x00OPEN\x00/g, '((').replace(/\x00CLOSE\x00/g, '))')
    text = inner

    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
      stack.pop()
    }

    const node = { text, indent, children: [] }
    stack[stack.length - 1].children.push(node)
    stack.push(node)
  }

  // Re-emit with consistent 2-space indentation
  const SPACES = 2
  const result = []
  if (isMindmap) result.push('mindmap')

  function emit(node, level) {
    result.push(' '.repeat(level * SPACES) + node.text)
    for (const child of node.children) {
      emit(child, level + 1)
    }
  }

  // Only first content line can be the mindmap root; push secondary roots deeper
  const baseLevel = isMindmap ? 1 : 0
  for (let i = 0; i < root.children.length; i++) {
    emit(root.children[i], i === 0 ? baseLevel : baseLevel + 1)
  }

  return result.join('\n')
}

export default function MermaidRenderer({ content }) {
  const containerRef = useRef(null)
  const [error, setError] = useState(null)
  const [zoom, setZoom] = useState(100)  // 缩放百分比
  const idRef = useRef(`mm-${Math.random().toString(36).slice(2, 9)}`)
  const prevCodeRef = useRef('')  // 缓存上一次渲染的代码，避免重复渲染

  useEffect(() => {
    ensureInitialized()

    if (!content || !content.trim()) return

    // 从 markdown 代码块中提取 mermaid 源码
    let code = content.trim()
    const fenceMatch = code.match(/```mermaid\s*([\s\S]*?)\s*```/im)
    if (fenceMatch) {
      code = fenceMatch[1].trim()
    }

    if (!code) return

    // mindmap 类型需要额外清理（去空行、保护括号）
    if (code.trim().startsWith('mindmap')) {
      code = sanitizeMindmapCode(code)
    }

    // 内容没变时跳过渲染
    if (code === prevCodeRef.current) return
    prevCodeRef.current = code

    if (containerRef.current) {
      containerRef.current.innerHTML = ''
    }

    mermaid
      .render(`${idRef.current}-svg`, code)
      .then(({ svg, bindFunctions }) => {
        if (containerRef.current) {
          containerRef.current.innerHTML = svg
          const svgEl = containerRef.current.querySelector('svg')
          if (svgEl) {
            svgEl.style.maxWidth = '100%'
            svgEl.style.height = 'auto'
          }
          enhanceSvg(svgEl)
          if (bindFunctions) {
            bindFunctions(containerRef.current)
          }
        }
        setError(null)
      })
      .catch((err) => {
        console.error('Mermaid error:', err)
        setError(err.message || String(err) || '渲染失败')
      })
  }, [content])

  if (error) {
    return (
      <div className="border border-red-200 bg-red-50/50 rounded-xl p-4">
        <div className="text-red-600 text-sm font-medium mb-2">思维导图渲染失败</div>
        <div className="text-xs text-red-500 mb-3 bg-red-100 rounded-lg px-3 py-2 font-mono">{error}</div>
        <details className="text-xs text-slate-500">
          <summary className="cursor-pointer hover:text-slate-700">查看原始代码</summary>
          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap bg-white border border-red-100 rounded-lg p-3 text-slate-600">{content}</pre>
        </details>
      </div>
    )
  }

  return (
    <div className="mermaid-wrapper group">
      <div className="flex items-center justify-between mb-3 px-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-violet-400" />
          <span className="text-xs text-slate-500 font-medium tracking-wide">思维导图</span>
        </div>
        <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => setZoom(z => Math.max(30, z - 20))}
            className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-500 text-sm hover:bg-slate-50 hover:border-slate-300 transition-all"
            title="缩小"
          >−</button>
          <span className="text-xs text-slate-400 w-10 text-center font-mono">{zoom}%</span>
          <button
            onClick={() => setZoom(z => Math.min(200, z + 20))}
            className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-500 text-sm hover:bg-slate-50 hover:border-slate-300 transition-all"
            title="放大"
          >+</button>
        </div>
      </div>
      <div
        ref={containerRef}
        className="mermaid-container overflow-auto bg-gradient-to-br from-white via-white to-violet-50/30 rounded-2xl p-8 flex justify-center border border-slate-200/80 shadow-sm"
        style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
      />
    </div>
  )
}
