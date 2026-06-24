export default function VideoScript({ content }) {
  let script = null
  let parseError = false

  try {
    script = JSON.parse(content)
  } catch {
    parseError = true
  }

  if (parseError || !script) {
    return (
      <div>
        <div className="text-amber-600 text-xs mb-1">视频脚本解析失败</div>
        <pre className="text-xs overflow-x-auto whitespace-pre-wrap bg-slate-50 p-3 rounded-lg">{content}</pre>
      </div>
    )
  }

  const scenes = script.scenes || []

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-gradient-to-r from-pink-50 to-rose-50 border border-pink-100 rounded-xl p-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🎬</span>
          <div>
            <h3 className="text-base font-semibold text-slate-800">{script.title || '教学视频'}</h3>
            {script.duration && (
              <span className="text-xs text-slate-500">预计时长: {script.duration}</span>
            )}
          </div>
        </div>
        {script.summary && (
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">{script.summary}</p>
        )}
      </div>

      {/* Scene cards */}
      {scenes.length > 0 && (
        <div className="space-y-3">
          {scenes.map((scene, i) => (
            <div
              key={i}
              className="border border-slate-200 rounded-xl overflow-hidden bg-white"
            >
              {/* Scene header */}
              <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border-b border-slate-100">
                <span className="w-6 h-6 rounded-full bg-pink-500 text-white text-xs flex items-center justify-center font-bold">
                  {scene.scene_num || i + 1}
                </span>
                <span className="text-xs font-medium text-slate-600">
                  第{scene.scene_num || i + 1}镜
                </span>
                {scene.duration && (
                  <span className="text-xs text-slate-400 ml-auto">{scene.duration}</span>
                )}
              </div>

              {/* Scene content */}
              <div className="p-3 space-y-2">
                {scene.visual && (
                  <div className="flex gap-2">
                    <span className="text-xs text-slate-400 flex-shrink-0 mt-0.5">🎥 画面</span>
                    <p className="text-xs text-slate-700">{scene.visual}</p>
                  </div>
                )}
                {scene.narration && (
                  <div className="flex gap-2">
                    <span className="text-xs text-slate-400 flex-shrink-0 mt-0.5">🎙️ 旁白</span>
                    <p className="text-xs text-slate-700 italic">{scene.narration}</p>
                  </div>
                )}
                {scene.on_screen_text && (
                  <div className="flex gap-2">
                    <span className="text-xs text-slate-400 flex-shrink-0 mt-0.5">📝 屏幕文字</span>
                    <p className="text-xs text-slate-600 font-medium bg-amber-50 border border-amber-100 rounded px-2 py-1">
                      {scene.on_screen_text}
                    </p>
                  </div>
                )}
                {scene.transition && (
                  <div className="text-xs text-slate-400 text-right">
                    转场: {scene.transition}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
