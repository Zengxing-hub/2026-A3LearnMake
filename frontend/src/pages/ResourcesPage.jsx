/**
 * 学习资源列表页面
 * 展示 AI 多智能体生成的各种类型学习资源，支持按类型筛选和查看详情
 */
import { useState, useEffect } from 'react'
import { getResources, getResourceDetail } from '../services/api.js'
import MermaidRenderer from '../components/MermaidRenderer.jsx'
import QuizCard from '../components/QuizCard.jsx'
import MarkdownRenderer from '../components/MarkdownRenderer.jsx'

// 资源类型配置：标签、颜色、图标
const TYPE_CONFIG = {
  doc: { label: '讲解文档', color: 'bg-blue-100 text-blue-700', border: 'border-blue-200', icon: '📄', bg: 'bg-blue-50/30' },
  mindmap: { label: '思维导图', color: 'bg-teal-100 text-teal-700', border: 'border-teal-200', icon: '🗺️', bg: 'bg-teal-50/30' },
  quiz: { label: '练习题库', color: 'bg-orange-100 text-orange-700', border: 'border-orange-200', icon: '📝', bg: 'bg-orange-50/30' },
  code: { label: '代码实操', color: 'bg-slate-100 text-slate-700', border: 'border-slate-200', icon: '💻', bg: 'bg-slate-50/30' },
  video: { label: '视频脚本', color: 'bg-pink-100 text-pink-700', border: 'border-pink-200', icon: '🎬', bg: 'bg-pink-50/30' },
}

/**
 * 根据资源类型生成卡片上的内容预览文字
 * - 题库：显示题目数量和题型
 * - 思维导图：提取根节点主题
 * - 其他：截取前 150 字符
 */
function getPreview(content, type) {
  if (type === 'quiz') {
    try {
      const data = JSON.parse(content)
      const count = data.quizzes?.length || 0
      const types = [...new Set(data.quizzes?.map(q => q.type) || [])].join('、')
      return `包含 ${count} 道题目（${types}）`
    } catch {
      return content?.slice(0, 100) || ''
    }
  }
  if (type === 'mindmap') {
    const match = content?.match(/root\(\((.+?)\)\)/)
    if (match) return `核心主题：${match[1]}`
    return '思维导图'
  }
  return content?.slice(0, 150)?.replace(/[#*`\n]/g, ' ') || ''
}

export default function ResourcesPage({ studentId }) {
  const [resources, setResources] = useState([])
  const [filter, setFilter] = useState(null)
  const [detail, setDetail] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // 筛选或 studentId 变化时重新加载资源列表
  useEffect(() => {
    if (studentId) {
      getResources(filter).then((data) => {
        setResources(data.resources || [])
      })
    }
  }, [studentId, filter])

  // 打开资源详情弹窗
  const openDetail = async (resourceId) => {
    setLoadingDetail(true)
    try {
      const data = await getResourceDetail(resourceId)
      setDetail(data)
    } catch {
      setDetail(null)
    }
    setLoadingDetail(false)
  }

  if (!studentId) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400">
        请先在对话页面开始对话以创建学生档案
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xl font-semibold text-slate-800">学习资源</h2>
          <span className="text-xs text-slate-400">{resources.length} 个资源</span>
        </div>
        <p className="text-sm text-slate-500 mb-6">多智能体协同生成的个性化学习材料，点击卡片查看详情</p>

        {/* 筛选 */}
        <div className="flex gap-2 mb-6 flex-wrap">
          <button
            onClick={() => setFilter(null)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              !filter ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            全部
          </button>
          {Object.entries(TYPE_CONFIG).map(([key, val]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filter === key ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              {val.icon} {val.label}
            </button>
          ))}
        </div>

        {/* 资源列表 */}
        {resources.length === 0 ? (
          <div className="text-center py-16">
            <div className="text-4xl mb-3">📚</div>
            <p className="text-slate-500 mb-1">还没有学习资源</p>
            <p className="text-sm text-slate-400">在对话中和 AI 老师互动，生成的资源会自动收集到这里</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {resources.map((r) => {
              const cfg = TYPE_CONFIG[r.type] || TYPE_CONFIG.doc
              return (
                <div
                  key={r.id}
                  onClick={() => openDetail(r.id)}
                  className={`group bg-white border ${cfg.border} rounded-xl p-4 hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer ${cfg.bg}`}
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-lg">{cfg.icon}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${cfg.color}`}>
                      {cfg.label}
                    </span>
                    <span className="text-xs text-slate-400 ml-auto">{r.created_at?.slice(0, 10)}</span>
                  </div>
                  <h3 className="text-sm font-medium text-slate-800 mb-1.5 line-clamp-1">
                    {r.topic?.replace(/^[#*\s]+/, '') || '未命名'}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">
                    {getPreview(r.content, r.type)}
                  </p>
                  <div className="mt-3 text-xs text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity">
                    点击查看详情 →
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* 详情弹窗 */}
        {detail && (
          <div
            className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center pt-8 pb-8 overflow-y-auto"
            onClick={() => setDetail(null)}
          >
            <div
              className={`bg-white rounded-2xl shadow-2xl w-full mx-4 ${
                detail.type === 'mindmap' ? 'max-w-4xl' : 'max-w-2xl'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 sticky top-0 bg-white rounded-t-2xl z-10">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{TYPE_CONFIG[detail.type]?.icon || '📄'}</span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${TYPE_CONFIG[detail.type]?.color || 'bg-slate-100'}`}>
                        {TYPE_CONFIG[detail.type]?.label || detail.type}
                      </span>
                      <span className="text-xs text-slate-400">{detail.created_at?.slice(0, 10)}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-800 mt-1">{detail.topic?.replace(/^[#*\s]+/, '') || '未命名'}</h3>
                  </div>
                </div>
                <button
                  onClick={() => setDetail(null)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 text-lg transition-colors"
                >
                  ✕
                </button>
              </div>

              {/* Content */}
              <div className="p-6 max-h-[70vh] overflow-y-auto">
                {loadingDetail ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full mr-2" />
                    <span className="text-slate-400 text-sm">加载中...</span>
                  </div>
                ) : (
                  <div>
                    {detail.type === 'mindmap' ? (
                      <MermaidRenderer content={detail.content || ''} />
                    ) : detail.type === 'quiz' ? (
                      <QuizCard content={detail.content || ''} studentId={studentId} />
                    ) : (
                      <div className="prose prose-slate prose-sm max-w-none">
                        <MarkdownRenderer content={detail.content || '(无内容)'} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
