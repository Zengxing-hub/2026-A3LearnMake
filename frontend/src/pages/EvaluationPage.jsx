/**
 * 学习评估页面
 * 包含评估报告（正确率/薄弱环节/AI 分析）和练习模式（题型练习）两个子页面
 */
import { useState, useEffect, useCallback } from 'react'
import { getEvaluation, getRecords } from '../services/api.js'
import QuizTest from '../components/QuizTest.jsx'
import ErrorBoundary from '../components/ErrorBoundary.jsx'

// 题型颜色映射
const TYPE_MAP = {
  选择: { color: 'bg-blue-50 text-blue-600' },
  填空: { color: 'bg-purple-50 text-purple-600' },
  简答: { color: 'bg-teal-50 text-teal-600' },
  应用: { color: 'bg-orange-50 text-orange-600' },
}

// 难度颜色映射
const DIFFICULTY_MAP = {
  简单: { color: 'bg-green-50 text-green-600' },
  中等: { color: 'bg-amber-50 text-amber-600' },
  困难: { color: 'bg-red-50 text-red-600' },
}

// 子页面 Tab
const SUB_TABS = [
  { key: 'report', label: '📊 评估报告' },
  { key: 'practice', label: '📝 练习模式' },
]

export default function EvaluationPage({ studentId }) {
  const [report, setReport] = useState(null)
  const [records, setRecords] = useState([])
  const [showRecords, setShowRecords] = useState(false)
  const [subTab, setSubTab] = useState('report')
  const [refreshKey, setRefreshKey] = useState(0)

  // 获取评估报告和答题记录
  const fetchData = useCallback(() => {
    if (!studentId) return
    getEvaluation().then(setReport).catch(() => setReport(null))
    getRecords().then((d) => setRecords(d.records || [])).catch(() => setRecords([]))
  }, [studentId])

  useEffect(() => {
    fetchData()
  }, [fetchData, refreshKey])

  // 练习完成后刷新评估数据
  const handleQuizComplete = () => {
    setRefreshKey((k) => k + 1)
  }

  if (!studentId) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400">
        <div className="text-center">
          <div className="text-5xl mb-3">📊</div>
          <p className="text-lg font-medium text-slate-600">请先在对话页面开始对话以创建学生档案</p>
        </div>
      </div>
    )
  }

  const hasReport = report && report.total_questions > 0

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto p-6 space-y-6">
        {/* Page header */}
        <div>
          <h2 className="text-xl font-semibold text-slate-800">学习评估</h2>
          <p className="text-sm text-slate-500 mt-1">测评练习与学习效果分析</p>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
          {SUB_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setSubTab(t.key)}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${
                subTab === t.key
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ── Practice Mode ── */}
        {subTab === 'practice' && (
          <div className="space-y-4">
            {/* Context from evaluation */}
            {hasReport && (
              <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
                <div className="flex items-start gap-3">
                  <span className="text-lg mt-0.5">🎯</span>
                  <div>
                    <h3 className="text-sm font-semibold text-indigo-800">针对性练习</h3>
                    <p className="text-xs text-indigo-600 mt-1">
                      当前正确率 <strong>{Math.round(report.correct_rate * 100)}%</strong>
                      {report.weak_topics?.length > 0 && (
                        <>，薄弱环节：{report.weak_topics.slice(0, 3).join('、')}</>
                      )}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <ErrorBoundary>
              <QuizTest
                studentId={studentId}
                topic={report?.weak_topics?.[0] || ''}
                onQuizComplete={handleQuizComplete}
              />
            </ErrorBoundary>
          </div>
        )}

        {/* ── Report Mode ── */}
        {subTab === 'report' && !hasReport && (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <div className="text-5xl mb-4">📊</div>
            <p className="text-lg font-medium text-slate-600 mb-2">暂无答题数据</p>
            <p className="text-sm text-slate-400 mb-6">
              在对话中生成练习题并作答，或切换到「练习模式」直接开始练习
            </p>
            <button
              onClick={() => setSubTab('practice')}
              className="px-6 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
            >
              进入练习模式
            </button>
          </div>
        )}

        {subTab === 'report' && hasReport && (
          <>
            {/* Quick stats bar */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-center hover:shadow-sm transition-shadow">
                <div className="text-2xl font-bold text-indigo-600">{report.total_questions}</div>
                <div className="text-xs text-slate-500 mt-1">总答题数</div>
              </div>
              <OverviewCard
                value={`${Math.round((report.correct_rate || 0) * 100)}%`}
                label="正确率"
                color={getRateColor(report.correct_rate)}
                bg={getRateBg(report.correct_rate)}
              />
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-center hover:shadow-sm transition-shadow">
                <div className="text-2xl font-bold text-green-600">{report.strong_topics?.length || 0}</div>
                <div className="text-xs text-slate-500 mt-1">已掌握知识点</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-center hover:shadow-sm transition-shadow">
                <div className="text-2xl font-bold text-red-500">{report.weak_topics?.length || 0}</div>
                <div className="text-xs text-slate-500 mt-1">薄弱知识点</div>
              </div>
            </div>

            {/* Correct rate bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">正确率</h3>
              <div className="w-full h-5 bg-slate-100 rounded-full overflow-hidden relative">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    report.correct_rate >= 0.8 ? 'bg-gradient-to-r from-green-400 to-green-500' :
                    report.correct_rate >= 0.6 ? 'bg-gradient-to-r from-amber-400 to-amber-500' :
                    'bg-gradient-to-r from-red-400 to-red-500'
                  }`}
                  style={{ width: `${Math.round(report.correct_rate * 100)}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-700">
                  {Math.round(report.correct_rate * 100)}%
                </span>
              </div>
              <div className="flex justify-between mt-2 text-xs text-slate-400">
                <span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span>
              </div>
            </div>

            {/* Summary */}
            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
              <div className="flex items-start gap-3">
                <span className="text-lg mt-0.5">📋</span>
                <div>
                  <h3 className="text-sm font-semibold text-indigo-800">综合评估</h3>
                  <p className="text-sm text-indigo-700 mt-1">{report.summary}</p>
                  {report.improvement && (
                    <p className="text-xs text-indigo-600 mt-2 flex items-center gap-1">
                      <span>📈</span> {report.improvement}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* By type + By difficulty side by side */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Object.keys(report.by_type || {}).length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-700 mb-4">按题型分析</h3>
                  <div className="space-y-3">
                    {Object.entries(report.by_type).map(([type, stats]) => {
                      const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0
                      return <AnalysisBar key={type} label={type} stats={stats} pct={pct} labelMap={TYPE_MAP} />
                    })}
                  </div>
                </div>
              )}
              {Object.keys(report.by_difficulty || {}).length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-700 mb-4">按难度分析</h3>
                  <div className="space-y-3">
                    {Object.entries(report.by_difficulty).map(([diff, stats]) => {
                      const pct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0
                      return <AnalysisBar key={diff} label={diff} stats={stats} pct={pct} labelMap={DIFFICULTY_MAP} />
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Knowledge mastery */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {report.strong_topics?.length > 0 && (
                <div className="bg-white border border-green-200 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-green-700 mb-3 flex items-center gap-1">
                    ✅ 已掌握知识点
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {report.strong_topics.map((t, i) => (
                      <span key={i} className="text-xs px-2.5 py-1.5 rounded-lg bg-green-50 text-green-700 border border-green-200">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {report.weak_topics?.length > 0 && (
                <div className="bg-white border border-red-200 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-red-700 mb-3 flex items-center gap-1">
                    ⚠️ 薄弱知识点
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {report.weak_topics.map((t, i) => (
                      <span key={i} className="text-xs px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Suggestions */}
            {report.suggestions?.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <span>💡</span> 改进建议
                </h3>
                <ul className="space-y-2">
                  {report.suggestions.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                      <span className="text-indigo-500 mt-0.5 flex-shrink-0">▸</span>
                      {s}
                    </li>
                  ))}
                </ul>
                {report.next_step && (
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-start gap-2">
                    <span className="text-sm">👉</span>
                    <div>
                      <span className="text-xs text-slate-500">下一步建议：</span>
                      <span className="text-sm text-indigo-600 font-medium">{report.next_step}</span>
                    </div>
                  </div>
                )}
                {/* CTA to practice */}
                <div className="mt-4">
                  <button
                    onClick={() => setSubTab('practice')}
                    className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-xl hover:bg-indigo-700 transition-colors"
                  >
                    针对薄弱点开始练习
                  </button>
                </div>
              </div>
            )}

            {/* AI analysis */}
            {(report.ai_analysis || report.ai_suggestions?.length > 0) && (
              <div className="bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-200 rounded-xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-lg">🤖</span>
                  <h3 className="text-sm font-semibold text-violet-800">AI 深度分析</h3>
                </div>
                {report.ai_analysis && (
                  <p className="text-sm text-violet-700 leading-relaxed">{report.ai_analysis}</p>
                )}
                {report.ai_suggestions?.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {report.ai_suggestions.map((s, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-violet-700">
                        <span className="text-violet-400 mt-0.5">✦</span>
                        {s}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Records toggle */}
            <div>
              <button
                onClick={() => setShowRecords(!showRecords)}
                className="text-sm text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1"
              >
                {showRecords ? '收起' : '查看'}答题记录 ({records.length} 条)
                <span className={`text-xs transition-transform ${showRecords ? 'rotate-180' : ''}`}>▼</span>
              </button>
              {showRecords && records.length > 0 && (
                <div className="mt-3 space-y-2">
                  {records.slice(0, 30).map((r, i) => (
                    <div
                      key={r.id || i}
                      className={`bg-white border rounded-lg p-3.5 text-sm transition-colors ${
                        r.is_correct ? 'border-green-200 hover:border-green-300' : 'border-red-200 hover:border-red-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <span className={`text-xs px-1.5 py-0.5 rounded ${TYPE_MAP[r.quiz_type]?.color || 'bg-slate-100'}`}>
                          {r.quiz_type}
                        </span>
                        <span className={`text-xs px-1.5 py-0.5 rounded ${DIFFICULTY_MAP[r.difficulty]?.color || 'bg-slate-100'}`}>
                          {r.difficulty}
                        </span>
                        <span className={`text-xs font-semibold ${r.is_correct ? 'text-green-600' : 'text-red-500'}`}>
                          {r.is_correct ? '✓ 正确' : '✗ 错误'}
                        </span>
                        <span className="text-xs text-slate-400 ml-auto">{r.created_at?.slice(0, 16)}</span>
                      </div>
                      <p className="text-slate-700 text-sm leading-relaxed">{r.question}</p>
                      {r.student_answer && (
                        <div className="mt-1.5 text-xs">
                          <span className="text-slate-400">你的答案：</span>
                          <span className={r.is_correct ? 'text-green-600 font-medium' : 'text-red-500 font-medium'}>
                            {r.student_answer}
                          </span>
                        </div>
                      )}
                      {!r.is_correct && r.correct_answer && (
                        <div className="mt-0.5 text-xs">
                          <span className="text-slate-400">正确答案：</span>
                          <span className="text-green-600 font-medium">{r.correct_answer}</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── 小型辅助组件 ──

/**
 * 概览统计卡片
 * @param {{ value: string, label: string, color: string, bg: string }} props
 */
function OverviewCard({ value, label, color, bg }) {
  return (
    <div className={`border rounded-xl p-4 text-center hover:shadow-sm transition-shadow ${bg}`}>
      <div className={`text-2xl font-bold ${color}`}>{value}</div>
      <div className="text-xs text-slate-500 mt-1">{label}</div>
    </div>
  )
}

/**
 * 分析柱状条（按题型或难度显示正确率）
 * @param {{ label: string, stats: { correct: number, total: number }, pct: number, labelMap: Object }} props
 */
function AnalysisBar({ label, stats, pct, labelMap }) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className={`text-xs px-2 py-0.5 rounded-full ${labelMap[label]?.color || 'bg-slate-100 text-slate-600'}`}>
          {label}
        </span>
        <span className="text-xs text-slate-500">
          {stats.correct}/{stats.total}
          <span className={`ml-1 font-medium ${pct >= 80 ? 'text-green-600' : pct >= 60 ? 'text-amber-600' : 'text-red-500'}`}>
            ({pct}%)
          </span>
        </span>
      </div>
      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            pct >= 80 ? 'bg-green-400' : pct >= 60 ? 'bg-amber-400' : 'bg-red-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

function getRateColor(rate) {
  if (rate >= 0.8) return 'text-green-600'
  if (rate >= 0.6) return 'text-amber-600'
  return 'text-red-600'
}

function getRateBg(rate) {
  if (rate >= 0.8) return 'bg-green-50 border-green-200'
  if (rate >= 0.6) return 'bg-amber-50 border-amber-200'
  return 'bg-red-50 border-red-200'
}
