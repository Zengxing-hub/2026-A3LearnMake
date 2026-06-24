/**
 * 对话页面（核心交互界面）
 * 支持 SSE 流式响应、打字机效果、多种消息类型渲染（文本/思维导图/题库/路径等）
 */
import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { chatStream, getHistory, getProfile, getCourseProgress } from '../services/api.js'
import MermaidRenderer from '../components/MermaidRenderer.jsx'
import QuizCard from '../components/QuizCard.jsx'
import MarkdownRenderer from '../components/MarkdownRenderer.jsx'
import PathTimeline from '../components/PathTimeline.jsx'
import VideoScript from '../components/VideoScript.jsx'

// 空状态下的快捷引导按钮
const SUGGESTIONS = [
  { text: '我是零基础，想从头开始学Python', chapter: 1 },
  { text: '📖 我之前学过一点，想继续深入学习', chapter: 0 },
  { text: '❓ 我有具体的Python问题想问', chapter: -1 },
]

/**
 * 提取消息摘要（去除 markdown 标记和代码块）
 */
function messageSummary(msg) {
  if (!msg.content) return ''
  const t = msg.content.replace(/```[\s\S]*?```/g, '').replace(/[#*>\-`\[\]()]/g, '')
  return t.slice(0, 60).trim()
}

export default function ChatPage({ studentId, setStudentId, prefillMessage, onPrefillDone, chatInput, setChatInput }) {
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [profile, setProfile] = useState({})
  const [courseProgress, setCourseProgress] = useState(null)
  const [collapsed, setCollapsed] = useState({})
  const [activeNav, setActiveNav] = useState(0)
  const [hoveredNav, setHoveredNav] = useState(null)
  const [tooltipPos, setTooltipPos] = useState({ top: 0 })
  const endRef = useRef(null)
  const abortRef = useRef(null)
  const chatRef = useRef(null)
  const msgRefs = useRef({})
  const streamBufferRef = useRef('')
  const displayPosRef = useRef(0)
  const typeTimerRef = useRef(null)

  // 构建导航项：每个 user→assistant 消息对生成一个导航按钮
  const navItems = []
  let pairIndex = 0
  for (let i = 0; i < messages.length; i++) {
    if (messages[i].role === 'user') {
      const fullText = messages[i].content || '提问'
      navItems.push({
        index: pairIndex,
        msgIndex: i,
        text: messageSummary(messages[i]).slice(0, 20) || '提问',
        fullText,
      })
      pairIndex++
    }
  }

  // 初始化加载：画像、对话历史、课程进度
  useEffect(() => {
    if (studentId) {
      getProfile().then((data) => {
        if (data.profile) setProfile(data.profile)
      }).catch(() => {})

      getHistory().then((data) => {
        if (data.messages?.length) {
          setMessages(data.messages.map((m) => ({
            role: m.role,
            content: m.content,
            type: m.type || 'text',
          })))
        }
      }).catch(() => {})

      getCourseProgress().then((data) => {
        if (data.current_chapter) setCourseProgress(data)
      }).catch(() => {})
    }
  }, [studentId])

  // 消息更新后自动滚动到底部（requestAnimationFrame 确保 DOM 已渲染）
  useEffect(() => {
    requestAnimationFrame(() => {
      endRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' })
    })
  }, [messages])

  // 滚动监听：高亮当前可见消息对应的导航按钮
  useEffect(() => {
    const el = chatRef.current
    if (!el || navItems.length === 0) return
    const handleScroll = () => {
      const items = navItems
      let closest = 0
      let minDist = Infinity
      for (let i = 0; i < items.length; i++) {
        const ref = msgRefs.current[items[i].msgIndex]
        if (ref) {
          const rect = ref.getBoundingClientRect()
          const dist = Math.abs(rect.top - el.getBoundingClientRect().top - 120)
          if (dist < minDist) { minDist = dist; closest = i }
        }
      }
      setActiveNav(closest)
    }
    el.addEventListener('scroll', handleScroll, { passive: true })
    return () => el.removeEventListener('scroll', handleScroll)
  }, [messages.length])

  // 接收外部传入的预填充消息，触发自动发送（如从路径页面跳转过来）
  useEffect(() => {
    if (prefillMessage && !loading) {
      handleSend(prefillMessage)
      onPrefillDone?.()
    }
  }, [prefillMessage])

  // 停止打字机效果，清空缓冲区
  const stopTyping = () => {
    if (typeTimerRef.current) {
      clearInterval(typeTimerRef.current)
      typeTimerRef.current = null
    }
    streamBufferRef.current = ''
    displayPosRef.current = 0
  }

  // 启动打字机效果：每隔 15ms 将缓冲区内容逐步显示
  const startTyping = () => {
    if (typeTimerRef.current) return
    typeTimerRef.current = setInterval(() => {
      const total = streamBufferRef.current.length
      if (displayPosRef.current >= total) {
        stopTyping()
        return
      }
      const backlog = total - displayPosRef.current
      // 积压越多每次跳的字符数越多，营造"先快后慢"的流畅感
      const charsPerTick = backlog > 50 ? 4 : 2
      displayPosRef.current = Math.min(displayPosRef.current + charsPerTick, total)
      const displayed = streamBufferRef.current.slice(0, displayPosRef.current)
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1].content = displayed
        return updated
      })
    }, 15)
  }

  // 中止 AI 回复（中断网络请求并停止打字机）
  const handleStop = () => {
    if (abortRef.current) {
      abortRef.current()
      abortRef.current = null
    }
    stopTyping()
    setLoading(false)
  }

  /**
   * 发送用户消息并处理 AI 流式响应
   * 消息类型分为流式（打字机逐字显示）和非流式（整块渲染如思维导图/题库）
   */
  const handleSend = async (text) => {
    if (!text.trim() || loading) return

    // 停掉可能残留的打字动画，添加用户消息和占位 AI 消息
    stopTyping()
    const userMsg = { role: 'user', content: text }
    const aiMsg = { role: 'assistant', content: '', type: 'text' }
    setMessages((prev) => [...prev, userMsg, aiMsg])
    setChatInput('')
    setLoading(true)

    const abort = chatStream(
      text,
      profile,
      (data) => {
        // 流式文本类型：追加到缓冲区，由打字机逐步显示
        if (data.type === 'text' || data.type === 'code' || data.type === 'doc') {
          streamBufferRef.current += data.content
          startTyping()
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1].type = data.type
            return updated
          })
          return
        }

        // 非流式类型（状态/调度/画像/思维导图/题库等）：停掉打字机，直接整块显示
        stopTyping()
        setMessages((prev) => {
          const updated = [...prev]
          const last = updated[updated.length - 1]

          if (data.type === 'status') {
            last.content = data.content
            last.type = 'status'
          } else if (data.type === 'route') {
            last.content = `[智能体调度] ${data.intent}`
            last.type = 'route'
          } else if (data.type === 'profile_update') {
            setProfile(data.profile || {})
            last.content = '画像已更新'
            last.type = 'profile'
          } else if (data.type === 'mindmap') {
            last.content = data.content
            last.type = 'mindmap'
          } else if (data.type === 'quiz') {
            last.content = data.content
            last.type = 'quiz'
          } else if (data.type === 'video_script') {
            last.content = data.content
            last.type = 'video'
          } else if (data.type === 'path') {
            last.content = data.content
            last.type = 'path'
          }

          return updated
        })
      },
      () => {
        // 流结束：停止打字机，刷掉缓冲区剩余内容，更新画像
        stopTyping()
        const remaining = streamBufferRef.current
        streamBufferRef.current = ''
        displayPosRef.current = 0
        if (remaining) {
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1].content = remaining
            return updated
          })
        }
        setLoading(false); abortRef.current = null
        getProfile().then((data) => {
          if (data.profile) setProfile(data.profile)
        }).catch(() => {})
      },
    )
    abortRef.current = abort
  }

  /**
   * 渲染单条对话消息
   * 用户消息右对齐紫色气泡；AI 消息根据 type 选择对应的渲染组件和标签样式
   */
  const renderMessage = (msg, i) => {
    if (msg.role === 'user') {
      return (
        <div className="flex justify-end mb-4">
          <div className="max-w-[70%] bg-indigo-600 text-white rounded-2xl rounded-br-md px-4 py-2.5">
            {msg.content}
          </div>
        </div>
      )
    }

    // 各类 AI 消息的标签名称和颜色
    const typeLabel = {
      status: { text: '处理中', color: 'bg-amber-50 text-amber-600' },
      route: { text: '调度', color: 'bg-purple-50 text-purple-600' },
      profile: { text: '画像', color: 'bg-green-50 text-green-600' },
      text: { text: '回答', color: 'bg-slate-100 text-slate-600' },
      doc: { text: '文档', color: 'bg-blue-50 text-blue-600' },
      mindmap: { text: '思维导图', color: 'bg-teal-50 text-teal-600' },
      quiz: { text: '题库', color: 'bg-orange-50 text-orange-600' },
      code: { text: '代码', color: 'bg-slate-100 text-slate-700' },
      video: { text: '视频', color: 'bg-pink-50 text-pink-600' },
      path: { text: '路径', color: 'bg-indigo-50 text-indigo-600' },
    }

    const label = typeLabel[msg.type] || typeLabel.status
    const isCollapsed = collapsed[i] !== false  // 默认折叠
    const summary = messageSummary(msg)

    return (
      <div className="flex justify-start mb-4 chat-message">
        <div className="max-w-[75%]">
          <div className="flex items-center gap-2 mb-1">
            <span className={`inline-block text-xs px-2 py-0.5 rounded-full ${label.color}`}>
              {label.text}
            </span>
            {(msg.type !== 'status' && msg.type !== 'route' && msg.type !== 'profile') && (
              <button
                onClick={() => setCollapsed(prev => ({ ...prev, [i]: isCollapsed ? false : true }))}
                className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
              >
                {isCollapsed ? '展开 ▼' : '折叠 ▲'}
              </button>
            )}
          </div>
          {isCollapsed ? (
            <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-md px-4 py-2.5 cursor-pointer hover:border-slate-300 transition-colors"
              onClick={() => setCollapsed(prev => ({ ...prev, [i]: false }))}>
              <span className="text-xs text-slate-500 line-clamp-1">{summary}</span>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-md px-4 py-3">
              {msg.type === 'mindmap' ? (
                <MermaidRenderer content={msg.content} />
              ) : msg.type === 'quiz' ? (
                <QuizCard content={msg.content} studentId={studentId} />
              ) : msg.type === 'path' ? (
                <PathTimeline content={msg.content} />
              ) : msg.type === 'video' ? (
                <VideoScript content={msg.content} />
              ) : (
                <MarkdownRenderer content={msg.content} />
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-[calc(100vh-65px)]">
      {/* 顶部横向对话导航条 */}
      {navItems.length > 0 && (
        <div className="flex-shrink-0 border-b border-slate-100 bg-white/90 px-6 py-2">
          <div className="flex gap-1.5 overflow-x-auto items-center">
            {navItems.map((item) => (
              <button
                key={item.msgIndex}
                onClick={() => {
                  msgRefs.current[item.msgIndex]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  setActiveNav(item.index)
                }}
                onMouseEnter={(e) => {
                  setHoveredNav(item.index)
                  const rect = e.currentTarget.getBoundingClientRect()
                  setTooltipPos({ top: rect.top - 10, left: rect.left + rect.width / 2 })
                }}
                onMouseLeave={() => setHoveredNav(null)}
                className={`flex-shrink-0 px-2.5 py-1 rounded-full text-xs transition-all
                  ${activeNav === item.index
                    ? 'bg-indigo-100 text-indigo-700 font-medium'
                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                  }`}
              >
                {item.text}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Portal tooltip for nav hover */}
      {hoveredNav !== null && navItems[hoveredNav] && createPortal(
        <div
          className="fixed z-[9999] pointer-events-none"
          style={{ top: tooltipPos.top, left: tooltipPos.left, transform: 'translate(-50%, -100%)' }}
        >
          <div className="bg-slate-800 text-white text-xs px-3 py-2 rounded-lg shadow-lg max-w-72 whitespace-pre-wrap break-words leading-relaxed">
            {navItems[hoveredNav].fullText}
          </div>
        </div>,
        document.body
      )}

      {/* 消息列表 */}
      <div ref={chatRef} className="flex-1 overflow-y-auto px-6 py-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-indigo-600 flex items-center justify-center text-white text-3xl font-bold mb-4">
              L
            </div>
            <h2 className="text-xl font-semibold text-slate-800 mb-2">Python 零基础入门课程</h2>
            <p className="text-slate-500 mb-2">12章系统课程，从安装Python到综合项目实战</p>
            {courseProgress?.completed_chapters?.length > 0 && (
              <p className="text-sm text-indigo-600 mb-4">
                已完成 {courseProgress.completed_chapters.length}/12 章，正在学习第{courseProgress.current_chapter}章
              </p>
            )}
            <div className="grid grid-cols-1 gap-2 max-w-md w-full">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.text}
                  onClick={() => handleSend(s.text)}
                  className="text-left px-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 transition-colors"
                >
                  {s.text}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, i) => (
              <div key={i} ref={el => { if (el) msgRefs.current[i] = el }}>
                {renderMessage(msg, i)}
              </div>
            ))}
            <div ref={endRef} />
          </>
        )}
      </div>

      {/* 快捷操作按钮：基于最近对话内容，提供练题/思维导图/继续学习等上下文感知入口 */}
      {!loading && messages.length > 0 && (() => {
        const recentUserMsgs = messages.filter(m => m.role === 'user')
        const lastUserMsg = recentUserMsgs[recentUserMsgs.length - 1]?.content || ''
        const topic = lastUserMsg.length > 40 ? lastUserMsg.slice(0, 40) + '...' : lastUserMsg
        const ctx = topic ? `（关于"${topic}"）` : ''

        return (
        <div className="border-t border-slate-100 bg-slate-50 px-6 py-3">
          <div className="flex gap-2 flex-wrap max-w-4xl mx-auto">
            <button
              onClick={() => handleSend(`根据我们刚才讨论的内容，出几道练习题${ctx}`)}
              className="px-4 py-2 bg-white border border-amber-200 text-amber-700 rounded-full text-sm hover:bg-amber-50 transition-colors shadow-sm"
            >
              💪 {topic ? `练练「${topic}」` : '出几道题练练'}
            </button>
            <button
              onClick={() => handleSend(`生成关于当前学习内容的思维导图${ctx}`)}
              className="px-4 py-2 bg-white border border-teal-200 text-teal-700 rounded-full text-sm hover:bg-teal-50 transition-colors shadow-sm"
            >
              🗺️ 生成思维导图
            </button>
            <button
              onClick={() => handleSend('继续学习下一章')}
              className="px-4 py-2 bg-white border border-green-200 text-green-700 rounded-full text-sm hover:bg-green-50 transition-colors shadow-sm"
            >
              📖 继续下一章
            </button>
            <button
              onClick={() => handleSend(`给我看一个具体的代码例子${ctx}`)}
              className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-full text-sm hover:bg-slate-100 transition-colors shadow-sm"
            >
              💻 {topic ? `${topic} 代码实例` : '代码实例'}
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-2 text-center">点击上方按钮快速学习，也可以直接输入问题</p>
        </div>
        )
      })()}

      {/* 输入框 */}
      <div className="border-t border-slate-200 bg-white px-6 py-4">
        <div className="flex gap-3 max-w-4xl mx-auto">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend(chatInput)}
            placeholder="输入你的学习需求..."
            disabled={loading}
            className="flex-1 px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
          {loading && (
            <button
              onClick={handleStop}
              className="px-4 py-2.5 bg-red-500 text-white rounded-xl text-sm font-medium hover:bg-red-600 transition-colors"
            >
              停止生成
            </button>
          )}
          <button
            onClick={() => handleSend(chatInput)}
            disabled={loading || !chatInput.trim()}
            className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? '生成中...' : '发送'}
          </button>
        </div>
      </div>
    </div>
  )
}
