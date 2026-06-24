const TYPE_CONFIG = {
  doc: { icon: '📄', label: '文档', color: 'bg-blue-100 text-blue-700' },
  mindmap: { icon: '🧠', label: '思维导图', color: 'bg-teal-100 text-teal-700' },
  quiz: { icon: '📝', label: '练习', color: 'bg-orange-100 text-orange-700' },
  code: { icon: '💻', label: '代码', color: 'bg-purple-100 text-purple-700' },
  video: { icon: '🎬', label: '视频', color: 'bg-pink-100 text-pink-700' },
}

export default function PathTimeline({ content }) {
  let pathData = null
  let parseError = false

  try {
    pathData = JSON.parse(content)
  } catch {
    parseError = true
  }

  if (parseError || !pathData) {
    return (
      <div>
        <div className="text-amber-600 text-xs mb-1">路径数据解析失败</div>
        <pre className="text-xs overflow-x-auto whitespace-pre-wrap bg-slate-50 p-3 rounded-lg">{content}</pre>
      </div>
    )
  }

  const steps = pathData.path || []
  const summary = pathData.summary || ''

  if (steps.length === 0) {
    return <p className="text-sm text-slate-500">学习路径规划中...</p>
  }

  return (
    <div className="space-y-3">
      {summary && (
        <div className="text-sm text-slate-600 bg-gradient-to-r from-indigo-50 to-violet-50 border border-indigo-100 rounded-lg p-3">
          {summary}
        </div>
      )}

      <div className="relative">
        {steps.map((step, i) => (
          <div key={i} className="flex gap-3 pb-2.5 last:pb-0">
            <div className="flex flex-col items-center flex-shrink-0 pt-0.5">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold
                  ${i === 0
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border-2 border-slate-200 text-slate-500'
                  }`}
              >
                {step.step || i + 1}
              </div>
              {i < steps.length - 1 && (
                <div className="w-0.5 flex-1 bg-slate-200 my-0.5 min-h-[14px]" />
              )}
            </div>

            <div className="flex-1 min-w-0 pb-1">
              <h4 className="text-sm font-semibold text-slate-800">{step.topic}</h4>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {step.resource_type && TYPE_CONFIG[step.resource_type] && (
                  <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full ${TYPE_CONFIG[step.resource_type].color}`}>
                    {TYPE_CONFIG[step.resource_type].icon} {TYPE_CONFIG[step.resource_type].label}
                  </span>
                )}
                {step.estimated_time && (
                  <span className="text-[10px] text-slate-400">{step.estimated_time}</span>
                )}
              </div>
              {step.reason && (
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{step.reason}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
