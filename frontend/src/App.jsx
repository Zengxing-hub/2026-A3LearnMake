/**
 * 应用根组件
 * 管理全局路由（tab 切换）、认证状态、导航栏布局
 */
import { useState, useEffect } from 'react'
import ChatPage from './pages/ChatPage.jsx'
import ProfilePage from './pages/ProfilePage.jsx'
import ResourcesPage from './pages/ResourcesPage.jsx'
import PathPage from './pages/PathPage.jsx'
import KnowledgePage from './pages/KnowledgePage.jsx'
import EvaluationPage from './pages/EvaluationPage.jsx'
import QApage from './pages/QApage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import { verifyToken } from './services/api.js'
import ErrorBoundary from './components/ErrorBoundary.jsx'

// 顶部导航 Tab 配置
const TABS = [
  { key: 'chat', label: '对话' },
  { key: 'profile', label: '学习画像' },
  { key: 'resources', label: '学习资源' },
  { key: 'path', label: '学习路径' },
  { key: 'evaluation', label: '学习评估' },
  { key: 'knowledge', label: '知识库' },
  { key: 'qa', label: 'AI提问' },
]

export default function App() {
  const [tab, setTab] = useState('chat')
  const [studentId, setStudentId] = useState('')
  const [checking, setChecking] = useState(true)
  const [loggedIn, setLoggedIn] = useState(false)
  const [chatPrefill, setChatPrefill] = useState('')
  const [chatInput, setChatInput] = useState('')
  // 日间/夜间模式
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme')
    return saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)
  })

  /** 切换日间/夜间模式，添加过渡动画避免刺眼 */
  const toggleTheme = () => {
    const html = document.documentElement
    html.classList.add('theme-switching')
    setDark((prev) => {
      const next = !prev
      html.classList.toggle('dark', next)
      localStorage.setItem('theme', next ? 'dark' : 'light')
      return next
    })
    setTimeout(() => html.classList.remove('theme-switching'), 500)
  }

  // 首次渲染时同步 dark class 到 <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  // 启动时检查已有 token 或遗留 studentId
  useEffect(() => {
    const token = localStorage.getItem('token')
    if (token) {
      verifyToken().then((data) => {
        if (data?.student_id) {
          setStudentId(data.student_id)
          setLoggedIn(true)
        } else {
          // token 无效则清理
          localStorage.removeItem('token')
          localStorage.removeItem('studentId')
        }
        setChecking(false)
      })
    } else {
      // 兼容旧版无登录模式：UUID 长度 > 20 视为有效
      const sid = localStorage.getItem('studentId')
      if (sid && sid.length > 20) {
        setStudentId(sid)
        setLoggedIn(false)
      }
      setChecking(false)
    }
  }, [])

  const handleLogin = (sid) => {
    setStudentId(sid)
    setLoggedIn(true)
  }

  const handleLogout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('studentId')
    setStudentId('')
    setLoggedIn(false)
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!loggedIn) {
    return <LoginPage onLogin={handleLogin} />
  }

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-slate-900">
      {/* 顶部导航 */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-lg">
            L
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-800 dark:text-slate-100">LearnMate</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">多智能体个性化学习系统</p>
          </div>
        </div>
        <nav className="flex gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t.key
                  ? 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            onClick={toggleTheme}
            className="px-3 py-2 rounded-lg text-sm transition-colors text-slate-400 dark:text-slate-500 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/30"
            title={dark ? '切换日间模式' : '切换夜间模式'}
          >
            {dark ? '☀️' : '🌙'}
          </button>
          <button
            onClick={handleLogout}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-400 dark:text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors ml-1"
          >
            退出
          </button>
        </nav>
      </header>

      {/* 内容区 - 保持所有板块挂载避免切换顿挫 */}
      <main className="flex-1 overflow-hidden">
        <ErrorBoundary>
        <div className={tab === 'chat' ? '' : 'hidden'}>
          <ChatPage studentId={studentId} setStudentId={setStudentId} prefillMessage={chatPrefill} onPrefillDone={() => setChatPrefill('')} chatInput={chatInput} setChatInput={setChatInput} />
        </div>
        <div className={tab === 'profile' ? '' : 'hidden'}>
          <ProfilePage studentId={studentId} />
        </div>
        <div className={tab === 'resources' ? '' : 'hidden'}>
          <ResourcesPage studentId={studentId} />
        </div>
        <div className={tab === 'path' ? '' : 'hidden'}>
          <PathPage studentId={studentId} onStartNextPath={() => { setChatPrefill('帮我规划下一个学习路径'); setTab('chat') }} />
        </div>
        <div className={tab === 'evaluation' ? '' : 'hidden'}>
          <EvaluationPage studentId={studentId} />
        </div>
        <div className={tab === 'knowledge' ? '' : 'hidden'}>
          <KnowledgePage />
        </div>
        <div className={tab === 'qa' ? '' : 'hidden'}>
          <QApage studentId={studentId} />
        </div>
        </ErrorBoundary>
      </main>
    </div>
  )
}
