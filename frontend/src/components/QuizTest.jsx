/**
 * 练习测验组件（评估页面使用）
 * 支持生成题目、逐题作答提交、全部提交、得分汇总
 */
import { useState } from 'react'
import { generateEvalQuiz, saveQuizAnswer } from '../services/api.js'

// 题型颜色配置
const TYPE_COLORS = {
  选择: 'bg-blue-50 text-blue-600 border-blue-200',
  填空: 'bg-purple-50 text-purple-600 border-purple-200',
  简答: 'bg-teal-50 text-teal-600 border-teal-200',
  应用: 'bg-orange-50 text-orange-600 border-orange-200',
}

// 难度颜色配置
const DIFFICULTY_COLORS = {
  简单: 'bg-green-50 text-green-600',
  中等: 'bg-amber-50 text-amber-600',
  困难: 'bg-red-50 text-red-600',
}

// 难度徽章
const DIFFICULTY_BADGES = {
  简单: { bg: 'bg-green-100', text: 'text-green-700', dot: '🟢' },
  中等: { bg: 'bg-amber-100', text: 'text-amber-700', dot: '🟡' },
  困难: { bg: 'bg-red-100', text: 'text-red-700', dot: '🔴' },
}

export default function QuizTest({ studentId, topic = '', onQuizComplete }) {
  const [quizzes, setQuizzes] = useState([])
  const [weakTopics, setWeakTopics] = useState([])
  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [stage, setStage] = useState('idle') // idle | quiz | done
  const [customTopic, setCustomTopic] = useState(topic || '')

  /**
   * 判断用户答案是否正确
   * - 选择题：匹配选项字母（A./A、/A）
   * - 填空题：精确匹配
   * - 简答/应用：包含匹配或字符重叠率 >70%
   */
  const checkAnswer = (quiz, userAnswer) => {
    if (!userAnswer) return false
    const answer = (quiz.answer || '').trim()
    const user = userAnswer.trim()

    // 尝试识别选择题选项字母
    const optionMatch = user.match(/^([A-D])[.、]/)
    if (optionMatch && quiz.options?.length) {
      const letter = optionMatch[1]
      if (answer.startsWith(letter + '.') || answer.startsWith(letter + '、') || answer === letter) {
        return true
      }
    }

    if (user === answer) return true
    // 简答/应用：使用包含匹配和字符重叠率做模糊判断
    if (quiz.type === '简答' || quiz.type === '应用') {
      if (answer.includes(user) || user.includes(answer)) return true
      const overlap = [...new Set(user)].filter((c) => answer.includes(c)).length
      if (user.length > 5 && overlap / user.length > 0.7) return true
    }
    return false
  }

  const allSubmitted = quizzes.length > 0 && quizzes.every((_, i) => submitted[i])
  const correctCount = quizzes.filter((q, i) => checkAnswer(q, answers[i])).length

  // 生成练习题（可指定主题）
  const handleGenerate = async () => {
    setLoading(true)
    setError(null)
    setAnswers({})
    setSubmitted({})
    setStage('idle')
    try {
      console.log('[QuizTest] generateEvalQuiz called, studentId=', studentId, 'topic=', customTopic)
      const data = await generateEvalQuiz( customTopic || topic)
      console.log('[QuizTest] API response:', data)
      if (data.quizzes?.length > 0) {
        setQuizzes(data.quizzes)
        setWeakTopics(data.weak_topics || [])
        setStage('quiz')
      } else {
        console.error('[QuizTest] Empty quizzes in response')
        setError('题目生成失败，请重试')
      }
    } catch (e) {
      console.error('[QuizTest] API error:', e)
      setError('网络错误，请检查后端服务')
    }
    setLoading(false)
  }

  const handleSelect = (quizIdx, option) => {
    if (submitted[quizIdx]) return
    setAnswers((prev) => ({ ...prev, [quizIdx]: option }))
  }

  const handleInput = (quizIdx, value) => {
    if (submitted[quizIdx]) return
    setAnswers((prev) => ({ ...prev, [quizIdx]: value }))
  }

  // 提交单道题目的答案并持久化
  const handleSubmitOne = (quizIdx) => {
    const quiz = quizzes[quizIdx]
    const isCorrect = checkAnswer(quiz, answers[quizIdx])
    setSubmitted((prev) => ({ ...prev, [quizIdx]: true }))
    persistAnswer(quizIdx, quiz, isCorrect)
  }

  // 全部提交
  const handleSubmitAll = () => {
    const newSubmitted = {}
    quizzes.forEach((_, i) => {
      newSubmitted[i] = true
    })
    setSubmitted(newSubmitted)

    quizzes.forEach((quiz, i) => {
      const isCorrect = checkAnswer(quiz, answers[i])
      persistAnswer(i, quiz, isCorrect)
    })

    // 延迟后切换为完成状态以展示得分汇总
    setTimeout(() => {
      setStage('done')
      if (onQuizComplete) onQuizComplete()
    }, 500)
  }

  // 重置回空闲状态
  const handleReset = () => {
    setQuizzes([])
    setWeakTopics([])
    setAnswers({})
    setSubmitted({})
    setError(null)
    setStage('idle')
  }

  // 保存单道题目的作答记录到后端
  const persistAnswer = (idx, quiz, isCorrect) => {
    saveQuizAnswer({
      topic: quiz.related_weakness || topic || '未分类',
      quiz_type: quiz.type || '',
      difficulty: quiz.difficulty || '',
      question: quiz.question || '',
      student_answer: answers[idx] || '',
      correct_answer: quiz.answer || '',
      is_correct: isCorrect,
    }).catch(() => {})
  }

  // ── Idle State ──
  if (stage === 'idle' && !loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <div className="text-5xl mb-4">📝</div>
        <h3 className="text-lg font-semibold text-slate-800 mb-2">开始练习评估</h3>
        <p className="text-sm text-slate-500 mb-4 max-w-md mx-auto">
          AI 将根据你的学习情况生成个性化练习题。你也可以指定想练习的主题。
        </p>

        {/* 自定义主题输入 */}
        <div className="max-w-sm mx-auto mb-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
              placeholder="想练什么？如：Python循环、面向对象、文件操作..."
              className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-transparent"
            />
          </div>
          <p className="text-xs text-slate-400 mt-1.5">留空则由 AI 根据你的薄弱点自动出题</p>
        </div>

        {weakTopics.length > 0 && (
          <div className="mb-6">
            <p className="text-xs text-slate-400 mb-2">当前薄弱知识点</p>
            <div className="flex flex-wrap justify-center gap-2">
              {weakTopics.map((t, i) => (
                <span
                  key={i}
                  onClick={() => setCustomTopic(t)}
                  className="text-xs px-2 py-1 rounded-lg bg-red-50 text-red-600 border border-red-200 cursor-pointer hover:bg-red-100 transition-colors"
                  title="点击填入此主题"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        )}

        <button
          onClick={handleGenerate}
          className="px-6 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors shadow-sm"
        >
          生成练习题
        </button>
      </div>
    )
  }

  // ── Loading State ──
  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm text-slate-600">AI 正在根据你的学习情况生成个性化练习题...</p>
        <p className="text-xs text-slate-400 mt-1">可能需要几秒钟</p>
      </div>
    )
  }

  // ── Error State ──
  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
        <div className="text-3xl mb-2">⚠️</div>
        <p className="text-sm text-red-700 mb-4">{error}</p>
        <button
          onClick={handleGenerate}
          className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg hover:bg-red-700"
        >
          重试
        </button>
      </div>
    )
  }

  // ── Quiz State ──
  const scorePercent = quizzes.length > 0 ? Math.round((correctCount / quizzes.length) * 100) : 0

  return (
    <div className="space-y-4">
      {/* Quiz header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-slate-800">练习测验</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {quizzes.length} 道题 · {allSubmitted ? '已完成' : '进行中'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {stage === 'done' && (
              <div className={`text-sm font-bold ${scorePercent >= 80 ? 'text-green-600' : scorePercent >= 60 ? 'text-amber-600' : 'text-red-600'}`}>
                {correctCount}/{quizzes.length} 正确
              </div>
            )}
            <button
              onClick={handleReset}
              className="px-3 py-1.5 text-xs text-slate-500 hover:text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              重新生成
            </button>
          </div>
        </div>

        {/* Progress bar (during quiz) */}
        {!allSubmitted && (
          <div className="mt-3">
            <div className="flex justify-between text-xs text-slate-400 mb-1">
              <span>进度</span>
              <span>{Object.keys(submitted).length}/{quizzes.length}</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                style={{ width: `${(Object.keys(submitted).length / quizzes.length) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Quiz cards */}
      {quizzes.map((quiz, i) => {
        const isSubmitted = submitted[i]
        const isCorrect = isSubmitted && checkAnswer(quiz, answers[i])
        const badge = DIFFICULTY_BADGES[quiz.difficulty] || DIFFICULTY_BADGES['中等']

        return (
          <div
            key={i}
            className={`border rounded-xl overflow-hidden transition-all ${
              isSubmitted
                ? isCorrect
                  ? 'border-green-300 bg-green-50/30'
                  : 'border-red-300 bg-red-50/30'
                : 'border-slate-200 bg-white hover:border-indigo-200'
            }`}
          >
            {/* Question header */}
            <div className="px-5 py-3 flex items-center gap-3 border-b border-inherit">
              <span className={`flex-shrink-0 w-7 h-7 rounded-lg ${TYPE_COLORS[quiz.type]?.split(' ')[0] || 'bg-slate-100'} flex items-center justify-center text-xs font-bold`}>
                {i + 1}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${TYPE_COLORS[quiz.type] || 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                {quiz.type}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${badge.bg} ${badge.text}`}>
                {badge.dot} {quiz.difficulty}
              </span>
              {isSubmitted && (
                <span className={`ml-auto text-xs font-medium ${isCorrect ? 'text-green-600' : 'text-red-500'}`}>
                  {isCorrect ? '✓ 正确' : '✗ 错误'}
                </span>
              )}
            </div>

            <div className="px-5 py-4">
              {/* Question text */}
              <div className="text-sm font-medium text-slate-800 mb-4">{quiz.question}</div>

              {/* Options for 选择题 */}
              {quiz.type === '选择' && quiz.options?.length > 0 && (
                <div className="space-y-2 mb-3">
                  {quiz.options.map((opt, j) => {
                    const selected = answers[i] === opt
                    const isAnswer = isSubmitted && (opt === quiz.answer || opt.startsWith(quiz.answer?.[0] + '.'))
                    let optClass = 'border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                    if (isSubmitted) {
                      if (isAnswer) optClass = 'border-green-400 bg-green-50'
                      else if (selected) optClass = 'border-red-400 bg-red-50'
                      else optClass = 'border-slate-200 opacity-50'
                    } else if (selected) {
                      optClass = 'border-indigo-400 bg-indigo-50 ring-1 ring-indigo-200'
                    }
                    return (
                      <button
                        key={j}
                        onClick={() => handleSelect(i, opt)}
                        disabled={isSubmitted}
                        className={`w-full text-left px-4 py-2.5 border rounded-lg text-sm transition-all ${optClass}`}
                      >
                        <span className="font-medium text-slate-500 mr-2">{String.fromCharCode(65 + j)}.</span>
                        {typeof opt === 'string' ? opt.replace(/^[A-D][.、]\s*/, '') : String(opt)}
                        {isSubmitted && isAnswer && <span className="ml-2 text-green-600 text-xs">✓ 正确答案</span>}
                        {isSubmitted && selected && !isAnswer && <span className="ml-2 text-red-500 text-xs">✗ 你的选择</span>}
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Input for 填空题 */}
              {quiz.type === '填空' && (
                <div className="mb-3">
                  <input
                    type="text"
                    value={answers[i] || ''}
                    onChange={(e) => handleInput(i, e.target.value)}
                    disabled={isSubmitted}
                    placeholder="请输入你的答案..."
                    className={`w-full px-4 py-2.5 border rounded-lg text-sm focus:outline-none focus:ring-2 ${
                      isSubmitted
                        ? isCorrect
                          ? 'border-green-400 bg-green-50'
                          : 'border-red-400 bg-red-50'
                        : 'border-slate-200 focus:ring-indigo-400 focus:border-indigo-400'
                    }`}
                  />
                  {isSubmitted && (
                    <div className="mt-2 p-2 bg-white border border-slate-200 rounded-lg">
                      <span className="text-xs text-slate-500">正确答案：</span>
                      <span className="text-sm text-green-700 font-medium">{quiz.answer}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Textarea for 简答/应用 */}
              {(quiz.type === '简答' || quiz.type === '应用') && (
                <div className="mb-3">
                  <textarea
                    value={answers[i] || ''}
                    onChange={(e) => handleInput(i, e.target.value)}
                    disabled={isSubmitted}
                    placeholder="请输入你的答案..."
                    rows={3}
                    className={`w-full px-4 py-2.5 border rounded-lg text-sm focus:outline-none focus:ring-2 resize-none ${
                      isSubmitted
                        ? 'border-slate-200 bg-slate-50'
                        : 'border-slate-200 focus:ring-indigo-400 focus:border-indigo-400'
                    }`}
                  />
                  {isSubmitted && (
                    <div className="mt-2 p-3 bg-white border border-slate-200 rounded-lg">
                      <div className="text-xs text-slate-500 mb-1">参考答案：</div>
                      <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{quiz.answer}</div>
                    </div>
                  )}
                </div>
              )}

              {/* Explanation */}
              {isSubmitted && quiz.explanation && (
                <div className={`text-xs p-3 rounded-lg ${
                  isCorrect ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  <span className="font-medium">💡 解析：</span>
                  {quiz.explanation}
                </div>
              )}

              {/* Submit button per question */}
              {!isSubmitted && (
                <button
                  onClick={() => handleSubmitOne(i)}
                  disabled={!answers[i] || answers[i]?.trim() === ''}
                  className="mt-3 px-4 py-1.5 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  提交答案
                </button>
              )}
            </div>
          </div>
        )
      })}

      {/* Bottom action bar */}
      {!allSubmitted && quizzes.length > 1 && (
        <div className="sticky bottom-0 bg-white border border-slate-200 rounded-xl p-4 shadow-lg flex items-center justify-between">
          <div className="text-sm text-slate-500">
            已答 <span className="font-medium text-indigo-600">{Object.keys(submitted).length}</span> / {quizzes.length} 题
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleReset}
              className="px-4 py-2 text-sm text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors"
            >
              放弃
            </button>
            <button
              onClick={handleSubmitAll}
              className="px-6 py-2 bg-indigo-600 text-white text-sm font-medium rounded-xl hover:bg-indigo-700 transition-colors"
            >
              全部提交
            </button>
          </div>
        </div>
      )}

      {/* Score summary (after all submitted) */}
      {stage === 'done' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-center">
          <div className="text-4xl mb-3">
            {scorePercent >= 80 ? '🎉' : scorePercent >= 60 ? '👍' : '💪'}
          </div>
          <div className="text-2xl font-bold text-slate-800 mb-1">
            {correctCount} / {quizzes.length}
          </div>
          <div className={`text-sm font-medium mb-2 ${
            scorePercent >= 80 ? 'text-green-600' : scorePercent >= 60 ? 'text-amber-600' : 'text-red-600'
          }`}>
            正确率 {scorePercent}%
          </div>
          <p className="text-sm text-slate-500 mb-5">
            {scorePercent >= 80
              ? '太棒了！你对这些知识点掌握得很好'
              : scorePercent >= 60
              ? '继续加油！还有提升空间'
              : '建议先巩固基础知识，再挑战新的题目'}
          </p>
          <div className="flex justify-center gap-3">
            <button
              onClick={handleReset}
              className="px-4 py-2 text-sm text-indigo-600 border border-indigo-200 rounded-xl hover:bg-indigo-50 transition-colors"
            >
              重新生成题目
            </button>
            <button
              onClick={handleGenerate}
              className="px-4 py-2 text-sm text-white bg-indigo-600 rounded-xl hover:bg-indigo-700 transition-colors"
            >
              再来一组
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
