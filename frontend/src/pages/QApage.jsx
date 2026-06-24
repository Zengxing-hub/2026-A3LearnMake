/**
 * AI 提问页面
 * 根据学习进度自动生成思考题，支持先作答后查看 AI 解答，加深理解
 */
import { useState, useEffect, useCallback } from 'react'
import { generateQA, getQARecords } from '../services/api.js'
import MarkdownRenderer from '../components/MarkdownRenderer.jsx'

export default function QApage({ studentId }) {
  const [qaData, setQaData] = useState(null)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [expanded, setExpanded] = useState({})
  // User answer state: { 'current-0': 'user answer text', ... }
  const [userAnswers, setUserAnswers] = useState({})
  const [showAnswer, setShowAnswer] = useState({})
  const [customTopic, setCustomTopic] = useState('')

  // 加载历史记录
  const loadRecords = useCallback(async () => {
    if (!studentId) return
    try {
      const data = await getQARecords()
      if (data.records) setRecords(data.records)
    } catch {}
  }, [studentId])

  useEffect(() => { loadRecords() }, [loadRecords])

  // 生成新的思考题
  const handleGenerate = async () => {
    setLoading(true)
    setError(null)
    setUserAnswers({})
    setShowAnswer({})
    setExpanded({})
    try {
      const data = await generateQA( customTopic.trim() || undefined)
      if (data.error) {
        setError(data.error)
      } else {
        // 兼容两种返回格式（questions_json 包装或直接数据）
        setQaData(data.questions_json || data)
        loadRecords()
      }
    } catch (e) {
      setError('生成失败，请重试')
    }
    setLoading(false)
  }

  const toggleExpand = (key) => {
    setExpanded(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const handleUserAnswerChange = (key, value) => {
    setUserAnswers(prev => ({ ...prev, [key]: value }))
  }

  // 展开并显示 AI 解答
  const handleRevealAnswer = (key) => {
    setShowAnswer(prev => ({ ...prev, [key]: true }))
    setExpanded(prev => ({ ...prev, [key]: true }))
  }

  const renderQuestions = (questions, prefix = '', isHistory = false) => (
    <div className="space-y-3">
      {questions.map((q, i) => {
        const key = `${prefix}${i}`
        const isOpen = expanded[key]
        const userAnswer = userAnswers[key] || ''
        const answerRevealed = showAnswer[key] || isHistory

        return (
          <div
            key={key}
            className="border border-slate-200 rounded-xl overflow-hidden bg-white hover:border-indigo-200 transition-colors"
          >
            {/* Question header - always visible */}
            <button
              onClick={() => toggleExpand(key)}
              className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50/50 transition-colors"
            >
              <span className="flex-shrink-0 w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 text-xs font-bold flex items-center justify-center mt-0.5">
                {i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-slate-800 pr-6">{q.question}</div>
                {q.knowledge_point && (
                  <span className="inline-block mt-1 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-600">
                    {q.knowledge_point}
                  </span>
                )}
              </div>
              <span className={`flex-shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}>
                ▼
              </span>
            </button>

            {/* Expanded content */}
            {isOpen && (
              <div className="px-4 pb-4 border-t border-slate-100 pt-3 bg-slate-50/30">
                {/* User answer input (only for non-history questions) */}
                {!isHistory && (
                  <div className="mb-3">
                    <div className="text-xs text-slate-500 mb-1.5 font-medium">✍️ 你的回答</div>
                    <textarea
                      value={userAnswer}
                      onChange={(e) => handleUserAnswerChange(key, e.target.value)}
                      disabled={answerRevealed}
                      placeholder="在此输入你的思考与回答..."
                      rows={3}
                      className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 resize-none ${
                        answerRevealed
                          ? 'border-slate-200 bg-slate-100 text-slate-500'
                          : 'border-slate-200 focus:ring-indigo-400 focus:border-indigo-400'
                      }`}
                    />
                    {!answerRevealed && (
                      <button
                        onClick={() => handleRevealAnswer(key)}
                        disabled={!userAnswer.trim()}
                        className="mt-2 px-3 py-1.5 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        查看 AI 解答
                      </button>
                    )}
                  </div>
                )}

                {/* AI answer */}
                {answerRevealed && (
                  <div>
                    {!isHistory && userAnswer.trim() && (
                      <div className="mb-3 p-3 bg-white border border-indigo-200 rounded-lg">
                        <div className="text-xs text-indigo-500 mb-1 font-medium">你的回答</div>
                        <div className="text-sm text-slate-700 whitespace-pre-wrap">{userAnswer}</div>
                      </div>
                    )}
                    <div className="text-xs text-slate-400 mb-1 font-medium">🤖 AI 解答</div>
                    <div className="prose prose-sm max-w-none text-slate-700">
                      <MarkdownRenderer content={q.answer} />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )

  if (!studentId) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400">
        <div className="text-center">
          <div className="text-5xl mb-3">💡</div>
          <p className="text-lg font-medium text-slate-600">请先在对话页面开始对话以创建学生档案</p>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-semibold text-slate-800">AI提问</h2>
          <span className="text-xs text-slate-400">{records.length} 次记录</span>
        </div>
        <p className="text-sm text-slate-500 mb-4">
          AI 根据你的学习进度和聊天记录，生成思考题并给出详细解答。先写下你的思考，再查看 AI 解答，加深理解。
        </p>

        {/* 自定义主题 */}
        <div className="mb-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
              placeholder="想被提问什么？如：Python装饰器、多线程、数据库设计..."
              disabled={loading}
              className="flex-1 px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent disabled:bg-slate-50"
            />
          </div>
          <p className="text-xs text-slate-400 mt-1.5">留空则由 AI 根据你的学习进度自动选择主题</p>
        </div>

        {/* 生成按钮 */}
        <button
          onClick={handleGenerate}
          disabled={loading}
          className="w-full py-3 bg-indigo-600 text-white text-sm rounded-xl hover:bg-indigo-700 disabled:opacity-50 font-medium mb-6 transition-colors"
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
              AI 正在分析学习情况，生成思考题...
            </span>
          ) : (
            '✨ 生成思考题'
          )}
        </button>

        {/* 错误提示 */}
        {error && (
          <div className="mb-6 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
            {error}
          </div>
        )}

        {/* 当前生成的 Q&A */}
        {qaData && (
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                最新生成
              </span>
              {qaData.topic && (
                <span className="text-sm font-medium text-slate-700">{qaData.topic}</span>
              )}
            </div>
            {qaData.questions?.length > 0 ? (
              renderQuestions(qaData.questions, 'current-')
            ) : (
              <div className="text-center py-8 text-slate-400 text-sm">未能生成问题，请重试</div>
            )}
          </div>
        )}

        {/* 历史记录 */}
        {records.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-700 mb-3">历史记录</h3>
            <div className="space-y-2">
              {records.map((r) => {
                const qj = r.questions_json || {}
                const topic = qj.topic || '未分类'
                const count = qj.questions?.length || 0
                const isOpen = expanded[`rec-${r.id}`]
                return (
                  <div key={r.id} className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                    <button
                      onClick={() => toggleExpand(`rec-${r.id}`)}
                      className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50/50 transition-colors"
                    >
                      <span className="text-lg">💡</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-slate-800 truncate">{topic}</div>
                        <div className="text-xs text-slate-400">
                          {count} 个问题 · {r.created_at?.slice(0, 10)}
                        </div>
                      </div>
                      <span className={`flex-shrink-0 text-slate-400 text-xs transition-transform ${isOpen ? 'rotate-180' : ''}`}>
                        ▼
                      </span>
                    </button>
                    {isOpen && qj.questions?.length > 0 && (
                      <div className="px-4 pb-4 border-t border-slate-100 pt-3">
                        {renderQuestions(qj.questions, `rec-${r.id}-`, true)}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* 空状态 */}
        {!qaData && records.length === 0 && (
          <div className="text-center py-16">
            <div className="text-4xl mb-3">💡</div>
            <p className="text-slate-500 mb-1">还没有生成过思考题</p>
            <p className="text-sm text-slate-400">点击上方按钮，AI 会根据你的学习情况生成 3 个思考题</p>
          </div>
        )}
      </div>
    </div>
  )
}
