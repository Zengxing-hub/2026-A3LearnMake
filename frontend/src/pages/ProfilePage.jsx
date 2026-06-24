/**
 * 学生画像页面
 * 展示/编辑 6 维度画像，雷达图可视化完整度，支持手动填写和 AI 自动分析
 */
import { useState, useEffect } from 'react'
import { getProfile, analyzeProfile, updateProfile } from '../services/api.js'
import {
  RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer,
} from 'recharts'

// 6 个画像维度的定义（key 与后端字段对应）
const DIMENSIONS = [
  {
    key: 'knowledge_base',
    label: '知识基础',
    desc: '你现在会什么、不会什么？比如"会写简单的 for 循环，但不理解面向对象"',
    hint: '举例：学过一点Python基础语法，能写if/for，但函数和类完全不懂；或者：完全零基础，没接触过任何编程语言',
  },
  {
    key: 'cognitive_style',
    label: '认知风格',
    desc: '你学新东西时哪种方式最容易懂？看视频、看图文、动手做、还是听讲解？',
    hint: '举例：看视频教程学得最快，干看文档容易睡着；或者：必须自己敲一遍代码才能记住，光看记不住',
  },
  {
    key: 'learning_preference',
    label: '学习偏好',
    desc: '你喜欢学什么类型的内容？理论原理、代码实战、项目案例、还是刷题练习？',
    hint: '举例：不喜欢看理论，就想跟着做项目；或者：喜欢先把原理搞懂再动手，不然心里没底',
  },
  {
    key: 'error_patterns',
    label: '易错点',
    desc: '你经常在哪些地方出错？比如缩进搞混、中英文符号、变量名写错、逻辑想反了？',
    hint: '举例：总是忘记写冒号，缩进经常搞不清楚；或者：循环条件容易写成死循环，列表索引搞不清从0还是1开始',
  },
  {
    key: 'learning_goal',
    label: '学习目标',
    desc: '你学这个是为什么？找工作、做毕业设计、转行、纯兴趣、还是应付考试？',
    hint: '举例：想转行做数据分析，3个月内学到能找工作的水平；或者：大一计算机专业，想提前把Python学扎实',
  },
  {
    key: 'time_rhythm',
    label: '时间节奏',
    desc: '你每天/每周能投入多少时间学习？什么时间段精力最好？',
    hint: '举例：每天晚上8-10点能学2小时，周末可以全天；或者：工作忙只能周末抽3-4小时，平时晚上偶尔看半小时',
  },
]

/**
 * 根据描述文字长度估算该维度的信息丰富度（1-5 分）
 * 用于雷达图展示
 */
function scoreDimension(value) {
  if (!value || value === 'None' || value === '') return 1
  if (typeof value === 'string' && value.length > 200) return 5
  if (typeof value === 'string' && value.length > 100) return 4
  if (typeof value === 'string' && value.length > 50) return 3
  if (typeof value === 'string' && value.length > 10) return 2
  return 1
}

export default function ProfilePage({ studentId }) {
  const [profile, setProfile] = useState({})
  const [completeness, setCompleteness] = useState(0)
  const [summary, setSummary] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [editingDim, setEditingDim] = useState(null)  // 当前正在编辑的维度 key
  const [editValue, setEditValue] = useState('')       // 编辑中的文本
  const [savingDim, setSavingDim] = useState(null)     // 正在保存的维度 key

  // 刷新画像数据
  const refresh = () => {
    if (studentId) {
      getProfile().then((data) => {
        setProfile(data.profile || data.dimensions || {})
        setCompleteness(data.completeness || 0)
      }).catch(() => {})
    }
  }

  // 调用 AI 重新分析画像（基于对话历史）
  const handleAnalyze = async () => {
    if (!studentId || analyzing) return
    setAnalyzing(true)
    try {
      const data = await analyzeProfile()
      if (data.profile) setProfile(data.profile)
      if (data.completeness !== undefined) setCompleteness(data.completeness)
      if (data.analysis_summary) setSummary(data.analysis_summary)
    } catch { /* ignore */ }
    setAnalyzing(false)
  }

  // 开始编辑指定维度
  const startEdit = (key) => {
    setEditingDim(key)
    setEditValue(profile[key] || '')
  }

  const cancelEdit = () => {
    setEditingDim(null)
    setEditValue('')
  }

  // 保存编辑后的维度文本
  const saveEdit = async (key) => {
    if (!studentId || savingDim) return
    setSavingDim(key)
    const newProfile = { ...profile, [key]: editValue.trim() }
    try {
      await updateProfile(newProfile)
      setProfile(newProfile)
      setEditingDim(null)
    } catch { /* ignore */ }
    setSavingDim(null)
  }

  // 初始化加载 + 窗口聚焦时自动刷新
  useEffect(() => {
    refresh()
    const onFocus = () => refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [studentId])

  if (!studentId) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400">
        请先在对话页面开始对话以创建学生档案
      </div>
    )
  }

  const radarData = DIMENSIONS.map((dim) => ({
    dimension: dim.label,
    score: scoreDimension(profile[dim.key]),
    full: 5,
  }))
  const hasAnyData = DIMENSIONS.some((d) => profile[d.key] && profile[d.key].length > 0)

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xl font-semibold text-slate-800">学生画像</h2>
          <button
            onClick={handleAnalyze}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-600 text-xs hover:bg-indigo-50 disabled:opacity-50 transition-colors"
          >
            {analyzing ? (
              <><div className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" /> 分析中</>
            ) : (
              <>🔄 刷新分析</>
            )}
          </button>
        </div>
        <p className="text-sm text-slate-500 mb-1">6维度动态学生画像 · 根据对话/做题/学习路径自动更新</p>
        {summary && (
          <p className="text-xs text-indigo-600 bg-indigo-50 rounded-lg px-3 py-1.5 mb-4">{summary}</p>
        )}

        {/* 完成度进度条 */}
        <div className="mb-6 mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-slate-700">画像完成度</span>
            <span className="text-sm text-indigo-600 font-semibold">{Math.round(completeness * 100)}%</span>
          </div>
          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 rounded-full transition-all duration-500"
              style={{ width: `${completeness * 100}%` }}
            />
          </div>
        </div>

        {/* Radar chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 mb-6">
          <h3 className="text-sm font-semibold text-slate-700 mb-1">6维度能力雷达图</h3>
          <p className="text-xs text-slate-400 mb-4">维度值越高，信息越丰富</p>
          {hasAnyData ? (
            <div className="w-full" style={{ height: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="75%">
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <PolarRadiusAxis angle={90} domain={[0, 5]} tick={false} axisLine={false} />
                  <Radar
                    name="画像完整度"
                    dataKey="score"
                    stroke="#4f46e5"
                    fill="#4f46e5"
                    fillOpacity={0.25}
                    strokeWidth={2}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex items-center justify-center h-48 text-slate-400 text-sm">
              对话后自动生成雷达图，去对话页面聊几句吧
            </div>
          )}
        </div>

        {/* 6维度卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {DIMENSIONS.map((dim) => {
            const value = profile[dim.key] || ''
            const filled = value && value.length > 0
            const isEditing = editingDim === dim.key
            const isSaving = savingDim === dim.key

            return (
              <div
                key={dim.key}
                className={`profile-dim border rounded-xl p-4 transition-colors ${isEditing ? 'border-amber-300 bg-amber-50/30 ring-2 ring-amber-100' : filled ? 'border-indigo-200 bg-indigo-50/30' : 'border-slate-200 bg-white'}`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <h3 className="text-sm font-semibold text-slate-800">{dim.label}</h3>
                  <span className={`text-xs ${filled ? 'text-green-600' : 'text-slate-400'}`}>
                    {filled ? '已填写' : '待填写'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mb-2 leading-relaxed">{dim.desc}</p>

                {isEditing ? (
                  <div className="space-y-2">
                    <textarea
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 border border-amber-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 resize-none"
                      placeholder={dim.hint}
                      autoFocus
                    />
                    <p className="text-xs text-amber-600">💡 尽量用自己的话写，一两句就够，不用写多正式</p>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => saveEdit(dim.key)}
                        disabled={isSaving}
                        className="px-3 py-1.5 bg-amber-500 text-white rounded-lg text-xs font-medium hover:bg-amber-600 disabled:opacity-50 transition-colors"
                      >
                        {isSaving ? '保存中...' : '保存'}
                      </button>
                      <button
                        onClick={cancelEdit}
                        className="px-3 py-1.5 border border-slate-200 text-slate-500 rounded-lg text-xs hover:bg-slate-50 transition-colors"
                      >
                        取消
                      </button>
                    </div>
                  </div>
                ) : (
                  <p
                    className={`text-sm rounded-lg px-2 py-1.5 -mx-2 cursor-pointer hover:bg-white/60 transition-colors ${filled ? 'text-slate-700 leading-relaxed' : 'text-slate-400 italic'}`}
                    onClick={() => startEdit(dim.key)}
                    title="点击填写"
                  >
                    {filled ? value : '✏️ 点击填写（AI也会根据你的对话自动补充）'}
                  </p>
                )}
              </div>
            )
          })}
        </div>

        <p className="text-xs text-slate-400 text-center mt-6">
          点击任意卡片即可自己填写 · 不填也没关系，AI 会根据你的对话和做题记录自动分析
        </p>
      </div>
    </div>
  )
}
