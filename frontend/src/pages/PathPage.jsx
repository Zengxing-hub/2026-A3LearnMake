/**
 * 学习路径页面
 * 展示/编辑个性化学习路径，支持草稿预览编辑、步骤完成标记、知识总结生成
 */
import { useState, useEffect } from 'react'
import { getPath, updatePathProgress, generatePathSummary, generatePathDraft, savePath, getHistory } from '../services/api.js'
import MarkdownRenderer from '../components/MarkdownRenderer.jsx'

// 步骤编辑时可选资源类型列表
const RESOURCE_TYPES = [
  { value: 'doc', label: '📄 文档' },
  { value: 'mindmap', label: '🧠 思维导图' },
  { value: 'quiz', label: '📝 练习' },
  { value: 'code', label: '💻 代码' },
  { value: 'video', label: '🎬 视频' },
]

// 资源类型展示配置
const TYPE_CONFIG = {
  doc: { icon: '📄', label: '文档', color: 'bg-blue-100 text-blue-700' },
  mindmap: { icon: '🧠', label: '思维导图', color: 'bg-teal-100 text-teal-700' },
  quiz: { icon: '📝', label: '练习', color: 'bg-orange-100 text-orange-700' },
  code: { icon: '💻', label: '代码', color: 'bg-purple-100 text-purple-700' },
  video: { icon: '🎬', label: '视频', color: 'bg-pink-100 text-pink-700' },
}

/**
 * 环形进度条 SVG 组件
 * 显示当前路径完成百分比
 */
function CircularProgress({ pct }) {
  const r = 40
  const circ = 2 * Math.PI * r
  const offset = circ - (pct / 100) * circ
  return (
    <svg width="100" height="100" viewBox="0 0 100 100" className="flex-shrink-0">
      <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="6" />
      <circle cx="50" cy="50" r={r} fill="none" stroke="url(#pg)"
        strokeWidth="6" strokeLinecap="round"
        strokeDasharray={circ} strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        transform="rotate(-90 50 50)" />
      <defs>
        <linearGradient id="pg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6366f1" /><stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central"
        className="text-lg font-bold" fill="#4f46e5">{pct}%</text>
    </svg>
  )
}

export default function PathPage({ studentId, onStartNextPath }) {
  // 已保存路径相关状态
  const [pathData, setPathData] = useState(null)
  const [pathId, setPathId] = useState(null)
  const [progress, setProgress] = useState(0)
  const [updating, setUpdating] = useState(null)
  const [error, setError] = useState('')
  const [knowledgeSummary, setKnowledgeSummary] = useState('')
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [recentTopics, setRecentTopics] = useState([])

  // 草稿编辑模式状态
  const [draft, setDraft] = useState(null)
  const [draftLoading, setDraftLoading] = useState(false)
  const [draftSaving, setDraftSaving] = useState(false)

  // 自定义学习主题输入
  const [customTopic, setCustomTopic] = useState('')

  // 初始化：加载已保存路径和最近对话主题
  useEffect(() => {
    if (studentId) {
      getPath().then((data) => {
        setPathData(data.path)
        setPathId(data.id)
        setProgress(data.progress || 0)
      }).catch(() => setError('加载学习路径失败'))

      getHistory().then((data) => {
        if (data.messages?.length) {
          const userMsgs = data.messages.filter(m => m.role === 'user')
          setRecentTopics(userMsgs.slice(-3).map(m => m.content.slice(0, 60)))
        }
      }).catch(() => {})
    }
  }, [studentId])

  // 路径全部完成（100%）时自动触发知识总结生成
  useEffect(() => {
    const steps = pathData?.path || []
    if (steps.length > 0 && progress >= steps.length && pathId && !knowledgeSummary && !summaryLoading) {
      setSummaryLoading(true)
      generatePathSummary(pathId).then((data) => {
        if (data.summary) setKnowledgeSummary(data.summary)
        setSummaryLoading(false)
      }).catch(() => setSummaryLoading(false))
    }
  }, [progress, pathId, pathData])

  // 基于用户输入的自定义主题生成路径草稿
  const handleGenerateCustom = async () => {
    if (!customTopic.trim()) return
    setDraftLoading(true)
    setError('')
    try {
      const data = await generatePathDraft(null, customTopic.trim())
      if (data.draft) setDraft(data.draft)
      else setError(data.error || '生成失败')
    } catch { setError('网络错误，请重试') }
    setDraftLoading(false)
  }

  if (!studentId) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400 text-sm">
        请先在对话页面开始对话以创建学生档案
      </div>
    )
  }

  // ── 草稿编辑模式 ──
  if (draft) {
    const steps = draft.path || []
    const summary = draft.summary || ''

    // 更新草稿中某一步的指定字段
    const updateStep = (idx, field, value) => {
      setDraft(prev => {
        const newPath = [...prev.path]
        newPath[idx] = { ...newPath[idx], [field]: value }
        return { ...prev, path: newPath }
      })
    }

    // 更新草稿整体说明
    const updateSummary = (value) => setDraft(prev => ({ ...prev, summary: value }))

    // 删除某一步骤并重新编号
    const deleteStep = (idx) => {
      setDraft(prev => ({
        ...prev,
        path: prev.path.filter((_, i) => i !== idx).map((s, i) => ({ ...s, step: i + 1 })),
      }))
    }

    // 在末尾添加一个新的空白步骤
    const addStep = () => {
      setDraft(prev => ({
        ...prev,
        path: [...prev.path, { step: prev.path.length + 1, topic: '', resource_type: 'doc', what_to_do: '', how_to_do: '', attention: '', reason: '', estimated_time: '' }],
      }))
    }

    // 确认草稿，保存到后端并切回查看模式
    const handleConfirm = async () => {
      setDraftSaving(true)
      try {
        const result = await savePath(draft)
        if (!result.error) {
          setPathData(result.path)
          setPathId(result.id)
          setProgress(0)
          setDraft(null)
          setKnowledgeSummary('')
        } else {
          setError(result.error)
        }
      } catch { setError('保存失败，请重试') }
      setDraftSaving(false)
    }

    // 重新生成草稿
    const handleRegenerate = async () => {
      setDraftLoading(true)
      try {
        const data = await generatePathDraft()
        if (data.draft) setDraft(data.draft)
        else setError(data.error || '生成失败')
      } catch { setError('网络错误，请重试') }
      setDraftLoading(false)
    }

    return (
      <div className="h-full overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto">

          {/* 草稿头部 */}
          <div className="bg-gradient-to-br from-amber-50 via-white to-yellow-50 border border-amber-200 rounded-2xl p-6 mb-4">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">草稿</span>
              <h2 className="text-lg font-bold text-slate-800">预览学习路径</h2>
            </div>
            <p className="text-xs text-slate-500 mb-3">请检查并修改路径内容，确认无误后点击"确认生成"保存</p>
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600">路径说明</label>
              <input
                value={summary}
                onChange={(e) => updateSummary(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                placeholder="整体规划说明..."
              />
            </div>
          </div>

          {draftLoading && (
            <div className="mb-4 flex items-center gap-3 text-sm text-amber-600 bg-amber-50 rounded-xl px-4 py-3">
              <div className="w-5 h-5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
              正在重新生成...
            </div>
          )}

          {error && (
            <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">{error}</div>
          )}

          {/* 步骤编辑列表 */}
          <div className="space-y-3 mb-4">
            {steps.map((step, i) => (
              <div key={i} className="bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors">
                <div className="flex items-start gap-3">
                  <span className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm font-bold">
                    {i + 1}
                  </span>
                  <div className="flex-1 space-y-3">
                    {/* 主题 */}
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">学习主题</label>
                      <input value={step.topic || ''}
                        onChange={(e) => updateStep(i, 'topic', e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        placeholder="输入学习主题..." />
                    </div>
                    {/* 具体做什么 */}
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">具体要做什么</label>
                      <textarea value={step.what_to_do || ''}
                        onChange={(e) => updateStep(i, 'what_to_do', e.target.value)}
                        rows={5}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                        placeholder="用大白话告诉学生这步做啥..." />
                    </div>
                    {/* 怎么做 */}
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">详细操作步骤</label>
                      <textarea value={step.how_to_do || ''}
                        onChange={(e) => updateStep(i, 'how_to_do', e.target.value)}
                        rows={8}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                        placeholder="1234分步写清楚..." />
                    </div>
                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="text-xs text-slate-400 mb-1 block">资源类型</label>
                        <select value={step.resource_type || 'doc'}
                          onChange={(e) => updateStep(i, 'resource_type', e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400">
                          {RESOURCE_TYPES.map(rt => (
                            <option key={rt.value} value={rt.value}>{rt.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="w-28">
                        <label className="text-xs text-slate-400 mb-1 block">预计时长</label>
                        <input value={step.estimated_time || ''}
                          onChange={(e) => updateStep(i, 'estimated_time', e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                          placeholder="如 20分钟" />
                      </div>
                    </div>
                    {/* 注意事项 */}
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">⚠️ 注意事项</label>
                      <textarea value={step.attention || ''}
                        onChange={(e) => updateStep(i, 'attention', e.target.value)}
                        rows={4}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                        placeholder="新手常犯的错误和避坑指南..." />
                    </div>
                    {/* 学习理由 */}
                    <div>
                      <label className="text-xs text-slate-400 mb-1 block">学习理由</label>
                      <input value={step.reason || ''}
                        onChange={(e) => updateStep(i, 'reason', e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                        placeholder="为什么先学这个..." />
                    </div>
                  </div>
                  <button onClick={() => deleteStep(i)}
                    className="flex-shrink-0 w-7 h-7 rounded-full bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600 flex items-center justify-center text-sm transition-colors"
                    title="删除此步骤">×</button>
                </div>
              </div>
            ))}
          </div>

          {/* 添加步骤 */}
          <button
            onClick={addStep}
            className="w-full py-3 border-2 border-dashed border-slate-200 rounded-xl text-sm text-slate-400 hover:border-indigo-300 hover:text-indigo-500 transition-colors mb-6"
          >+ 添加步骤</button>

          {/* 操作按钮 */}
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={handleRegenerate}
              disabled={draftLoading}
              className="px-5 py-2.5 border border-slate-200 text-slate-600 rounded-xl text-sm hover:bg-slate-50 transition-colors"
            >🔄 重新生成</button>
            <button
              onClick={handleConfirm}
              disabled={draftSaving}
              className="px-6 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-sm shadow-indigo-200"
            >{draftSaving ? '保存中...' : '✅ 确认生成'}</button>
          </div>
        </div>
      </div>
    )
  }

  // ── 空状态（无路径、无草稿）──
  if (!pathData || !pathData.path || pathData.path.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center p-8">
        <div className="text-5xl mb-4">🧭</div>
        <p className="text-slate-500 mb-1">还没有学习路径</p>

        {/* ── 自定义学习主题 ── */}
        <div className="w-full max-w-md mb-6">
          <p className="text-sm text-slate-600 mb-3 font-medium">✏️ 我想学什么</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleGenerateCustom()}
              placeholder="输入你想学的任何内容，如：机器学习入门、做网站、数据分析..."
              disabled={draftLoading}
              className="flex-1 px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent disabled:bg-slate-50"
            />
            <button
              onClick={handleGenerateCustom}
              disabled={draftLoading || !customTopic.trim()}
              className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors shadow-sm shadow-emerald-200 flex-shrink-0"
            >
              {draftLoading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                '开始学习'
              )}
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-2">系统会把你当完全不懂的小白，从零开始给你详细的步骤</p>
        </div>

        {/* ── 分隔线 ── */}
        <div className="flex items-center gap-3 w-full max-w-md mb-6">
          <div className="flex-1 h-px bg-slate-200" />
          <span className="text-xs text-slate-400">或者</span>
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        <p className="text-sm text-slate-400 mb-3">
          {recentTopics.length > 0 ? '根据你的对话记录生成个性化学习路径' : '在对话中讨论学习内容后，可智能推荐学习路径'}
        </p>
        <button
          onClick={async () => {
            setDraftLoading(true)
            try {
              const data = await generatePathDraft()
              if (data.draft) setDraft(data.draft)
              else setError(data.error || '生成失败')
            } catch { setError('网络错误，请重试') }
            setDraftLoading(false)
          }}
          disabled={draftLoading}
          className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-sm shadow-indigo-200"
        >
          {draftLoading ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              正在分析学习画像和对话记录...
            </>
          ) : (
            <><span>🧭</span> 智能推荐学习路径</>
          )}
        </button>
      </div>
    )
  }

  // ── 已保存路径（查看模式）──
  const steps = pathData.path || []
  const summary = pathData.summary || ''
  const pct = steps.length > 0 ? Math.round((progress / steps.length) * 100) : 0
  const totalTime = steps.reduce((sum, s) => {
    const m = (s.estimated_time || '').match(/(\d+)/)
    return sum + (m ? parseInt(m[1]) : 0)
  }, 0)

  // 切换步骤完成状态（点击已完成的步骤可取消，点击未完成的标记为完成）
  const handleToggle = async (stepIdx) => {
    if (!pathId || updating !== null) return
    setError('')
    const newProgress = stepIdx + 1 <= progress ? stepIdx : stepIdx + 1
    setUpdating(stepIdx)
    try {
      const result = await updatePathProgress(pathId, newProgress)
      if (!result.error) setProgress(newProgress)
      else setError(result.error)
    } catch { setError('网络错误，请重试') }
    setUpdating(null)
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-4xl mx-auto">

        {/* 顶部概览 */}
        <div className="bg-gradient-to-br from-indigo-50 via-white to-violet-50 border border-indigo-100/60 rounded-2xl p-6 mb-6">
          <div className="flex items-start gap-6">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 mb-2">
                <h2 className="text-xl font-bold text-slate-800">学习路径</h2>
                <button
                  onClick={async () => {
                    setDraftLoading(true)
                    try {
                      const data = await generatePathDraft()
                      if (data.draft) setDraft(data.draft)
                      else setError(data.error || '生成失败')
                    } catch { setError('网络错误，请重试') }
                    setDraftLoading(false)
                  }}
                  className="text-xs px-2.5 py-1 rounded-lg border border-indigo-200 text-indigo-600 hover:bg-indigo-50 transition-colors"
                >🔄 重新规划</button>
              </div>
              {summary && (
                <div className="mb-3"><MarkdownRenderer size="base" content={summary} /></div>
              )}
              {recentTopics.length > 0 && (
                <div className="mb-4 flex items-start gap-2 text-xs text-slate-400 bg-white/60 rounded-lg px-3 py-2">
                  <span className="flex-shrink-0 mt-0.5">💬</span>
                  <div className="min-w-0">
                    <span className="text-slate-500 font-medium">依据对话生成 · </span>
                    {recentTopics.map((t, i) => (
                      <span key={i} className="text-slate-400">"{t}"{i < recentTopics.length - 1 ? '、' : ''}</span>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-5 text-sm">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-indigo-400" /><span>{steps.length} 个步骤</span>
                </div>
                {totalTime > 0 && (
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <span className="w-2 h-2 rounded-full bg-amber-400" /><span>约 {totalTime} 分钟</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" /><span>已完成 {progress} 步</span>
                </div>
              </div>
            </div>
            <CircularProgress pct={pct} />
          </div>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">{error}</div>
        )}

        {/* 自定义学习主题（已有路径时也可发起新路径） */}
        <div className="mb-4 bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500 mb-2 font-medium">✏️ 想学点别的？输入你想学的内容，从零开始给你规划</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleGenerateCustom()}
              placeholder="比如：机器学习入门、做网站、数据分析..."
              disabled={draftLoading}
              className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:border-transparent disabled:bg-slate-50"
            />
            <button
              onClick={handleGenerateCustom}
              disabled={draftLoading || !customTopic.trim()}
              className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors flex-shrink-0"
            >
              {draftLoading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                '开始学习'
              )}
            </button>
          </div>
        </div>

        {/* 步骤时间线 */}
        <div className="relative">
          {steps.map((step, i) => {
            const isDone = i < progress
            const isCurrent = i === progress
            const busy = updating === i

            return (
              <div key={i} className="flex gap-5">
                <div className="flex flex-col items-center flex-shrink-0 pt-2">
                  <button onClick={() => handleToggle(i)} disabled={busy}
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-base font-bold transition-all flex-shrink-0
                      ${isDone ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-200'
                        : isCurrent ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-200 ring-4 ring-indigo-100'
                        : 'bg-white border-2 border-slate-200 text-slate-400 hover:border-indigo-300 hover:text-indigo-500'}
                      ${busy ? 'opacity-50' : 'cursor-pointer'}`}
                    title={isDone ? '点击取消完成' : '点击标记完成'}>
                    {isDone ? '✓' : step.step || i + 1}
                  </button>
                  {i < steps.length - 1 && (
                    <div className={`w-0.5 flex-1 min-h-[24px] my-1.5 ${isDone ? 'bg-emerald-300' : 'bg-slate-200'}`} />
                  )}
                </div>

                <div className={`flex-1 mb-6 rounded-2xl border transition-all
                  ${isDone ? 'border-emerald-200 bg-emerald-50/50'
                    : isCurrent ? 'border-indigo-300 bg-indigo-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                  <div className="px-6 py-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <h3 className={`text-lg font-semibold leading-snug ${isDone ? 'text-emerald-800' : isCurrent ? 'text-indigo-800' : 'text-slate-800'}`}>
                          {step.topic}
                        </h3>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          {step.resource_type && TYPE_CONFIG[step.resource_type] && (
                            <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full ${TYPE_CONFIG[step.resource_type].color}`}>
                              {TYPE_CONFIG[step.resource_type].icon} {TYPE_CONFIG[step.resource_type].label}
                            </span>
                          )}
                          {step.estimated_time && (
                            <span className="text-sm text-slate-400">⏱ {step.estimated_time}</span>
                          )}
                        </div>
                        {/* 具体做什么——步骤的主要说明 */}
                        {step.what_to_do && (
                          <div className="mt-4 bg-indigo-50/80 rounded-2xl px-5 py-4 border border-indigo-100">
                            <MarkdownRenderer size="base" content={step.what_to_do} />
                          </div>
                        )}
                      </div>
                      <button onClick={() => handleToggle(i)} disabled={busy}
                        className={`flex-shrink-0 px-3 py-1.5 rounded-lg text-sm font-medium transition-all
                          ${isDone ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                            : 'bg-slate-100 text-slate-500 hover:bg-indigo-100 hover:text-indigo-600'}
                          ${busy ? 'opacity-50' : ''}`}>
                        {isDone ? '已完成' : '标记完成'}
                      </button>
                    </div>
                    {/* 详细引导内容 */}
                    {step.how_to_do && (
                      <div className="mt-4 bg-gradient-to-r from-indigo-50 to-blue-50 rounded-2xl px-5 py-4 border border-indigo-100">
                        <p className="text-sm text-indigo-700 font-semibold mb-2">📋 具体操作步骤</p>
                        <MarkdownRenderer size="base" content={step.how_to_do} />
                      </div>
                    )}
                    {step.attention && (
                      <div className="mt-3 bg-gradient-to-r from-amber-50 to-orange-50 rounded-2xl px-5 py-4 border border-amber-200">
                        <p className="text-sm text-amber-700 font-semibold mb-2">⚠️ 避坑指南</p>
                        <MarkdownRenderer size="base" content={step.attention} />
                      </div>
                    )}
                    {step.reason && (
                      <div className="mt-3 bg-slate-50 rounded-2xl px-5 py-4 border border-slate-200">
                        <p className="text-sm text-slate-500 font-semibold mb-2">💡 为什么学这个</p>
                        <MarkdownRenderer size="base" content={step.reason} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* 底部完成提示 */}
        {pct === 100 && (
          <div className="mt-6 space-y-4">
            <div className="text-center py-8 bg-emerald-50 border border-emerald-200 rounded-2xl">
              <div className="text-4xl mb-2">🎉</div>
              <p className="text-emerald-700 font-medium">全部完成！</p>
              <p className="text-sm text-emerald-600 mt-1">你已经完成了所有学习步骤，太棒了</p>
            </div>

            {(summaryLoading || knowledgeSummary) && (
              <div className="bg-gradient-to-br from-blue-50 via-white to-indigo-50 border border-blue-200 rounded-2xl p-6">
                <h3 className="text-sm font-semibold text-blue-800 mb-3 flex items-center gap-2">
                  <span>📋</span> 知识总结
                </h3>
                {summaryLoading ? (
                  <div className="flex items-center gap-3 text-sm text-blue-600">
                    <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                    正在生成知识总结...
                  </div>
                ) : (
                  <MarkdownRenderer size="base" content={knowledgeSummary} />
                )}
              </div>
            )}

            <div className="text-center space-y-3">
              <button
                onClick={async () => {
                  setDraftLoading(true)
                  try {
                    const data = await generatePathDraft(pathData)
                    if (data.draft) setDraft(data.draft)
                    else setError(data.error || '生成失败')
                  } catch { setError('网络错误，请重试') }
                  setDraftLoading(false)
                }}
                disabled={draftLoading}
                className="inline-flex items-center gap-2 px-6 py-3 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-sm shadow-indigo-200"
              >
                {draftLoading ? (
                  <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> 正在基于已学内容规划下一阶段...</>
                ) : (
                  <><span>🧭</span> 生成下一阶段学习路径</>
                )}
              </button>
              <br />
              <button
                onClick={() => onStartNextPath?.()}
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-indigo-200 text-indigo-600 rounded-xl text-sm font-medium hover:bg-indigo-50 transition-colors"
              >
                <span>💬</span> 和 AI 讨论下一步学什么
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
