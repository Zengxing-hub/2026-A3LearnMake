/**
 * 题库卡片组件（用于聊天消息中嵌入）
 * 解析 JSON 格式的题目数据，支持逐题作答提交和全部提交
 */
import { useState } from 'react'
import { saveQuizAnswer } from '../services/api.js'

// 难度颜色配置
const DIFFICULTY_COLORS = {
  '简单': 'bg-green-50 text-green-600',
  '中等': 'bg-amber-50 text-amber-600',
  '困难': 'bg-red-50 text-red-600',
}

// 题型颜色配置
const TYPE_COLORS = {
  '选择': 'bg-blue-50 text-blue-600',
  '填空': 'bg-purple-50 text-purple-600',
  '简答': 'bg-teal-50 text-teal-600',
  '应用': 'bg-orange-50 text-orange-600',
}

export default function QuizCard({ content, studentId }) {
  let quizzes = []
  let parseError = false

  // 解析 content：先尝试从 markdown 代码块中提取 JSON，再直接解析
  try {
    let json = content
    const fenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/im)
    if (fenceMatch) {
      json = fenceMatch[1]
    }
    const data = JSON.parse(json)
    quizzes = data.quizzes || []
  } catch {
    parseError = true
  }

  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState({})

  const handleSelect = (quizIdx, option) => {
    if (submitted[quizIdx]) return
    setAnswers((prev) => ({ ...prev, [quizIdx]: option }))
  }

  const handleInput = (quizIdx, value) => {
    if (submitted[quizIdx]) return
    setAnswers((prev) => ({ ...prev, [quizIdx]: value }))
  }

  // 提交单题答案并持久化
  const handleSubmit = (quizIdx) => {
    setSubmitted((prev) => ({ ...prev, [quizIdx]: true }))
    const quiz = quizzes[quizIdx]
    const isCorrect = checkAnswer(quiz, answers[quizIdx])
    saveQuizAnswer({
      topic: quiz.related_weakness || '未分类',
      quiz_type: quiz.type || '',
      difficulty: quiz.difficulty || '',
      question: quiz.question || '',
      student_answer: answers[quizIdx] || '',
      correct_answer: quiz.answer || '',
      is_correct: isCorrect,
    }).catch(() => {})
  }

  // 全部提交
  const handleSubmitAll = () => {
    const all = {}
    quizzes.forEach((_, i) => {
      all[i] = true
      const quiz = quizzes[i]
      const isCorrect = checkAnswer(quiz, answers[i])
      saveQuizAnswer({
        topic: quiz.related_weakness || '未分类',
        quiz_type: quiz.type || '',
        difficulty: quiz.difficulty || '',
        question: quiz.question || '',
        student_answer: answers[i] || '',
        correct_answer: quiz.answer || '',
        is_correct: isCorrect,
      }).catch(() => {})
    })
    setSubmitted(all)
  }

  /**
   * 判断用户答案是否正确
   * 支持选择题选项字母匹配、包含匹配
   */
  const checkAnswer = (quiz, userAnswer) => {
    if (!userAnswer) return false
    const answer = quiz.answer?.trim()
    const user = userAnswer?.trim()
    // 选择题：查看选项字母是否与答案匹配（如 "A." 或 "A、"）
    const optionMatch = user.match(/^([A-D])[.、]/)
    if (optionMatch && quiz.options?.length) {
      const letter = optionMatch[1]
      if (answer.startsWith(letter + '.') || answer.startsWith(letter + '、') || answer === letter) {
        return true
      }
    }
    return user === answer || user.includes(answer) || answer.includes(user)
  }

  if (parseError || quizzes.length === 0) {
    return (
      <div>
        <div className="text-amber-600 text-xs mb-1">题库解析失败，显示原始内容</div>
        <pre className="text-xs overflow-x-auto whitespace-pre-wrap bg-slate-50 p-3 rounded-lg">{content}</pre>
      </div>
    )
  }

  const allSubmitted = quizzes.every((_, i) => submitted[i])
  const correctCount = quizzes.filter((q, i) => checkAnswer(q, answers[i])).length

  return (
    <div className="space-y-4">
      {quizzes.map((quiz, i) => {
        const isSubmitted = submitted[i]
        const isCorrect = isSubmitted && checkAnswer(quiz, answers[i])

        return (
          <div
            key={i}
            className={`border rounded-xl p-4 ${
              isSubmitted
                ? isCorrect
                  ? 'border-green-300 bg-green-50/30'
                  : 'border-red-300 bg-red-50/30'
                : 'border-slate-200 bg-white'
            }`}
          >
            {/* Header: type, difficulty, question number */}
            <div className="flex items-center gap-2 mb-3">
              <span className={`text-xs px-2 py-0.5 rounded-full ${TYPE_COLORS[quiz.type] || 'bg-slate-100 text-slate-600'}`}>
                {quiz.type}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${DIFFICULTY_COLORS[quiz.difficulty] || 'bg-slate-100 text-slate-600'}`}>
                {quiz.difficulty}
              </span>
              <span className="text-xs text-slate-400 ml-auto">第{i + 1}题</span>
            </div>

            {/* Question */}
            <div className="text-sm font-medium text-slate-800 mb-3">{quiz.question}</div>

            {/* Options for choice questions */}
            {quiz.type === '选择' && quiz.options?.length > 0 && (
              <div className="space-y-1.5 mb-3">
                {quiz.options.map((opt, j) => {
                  const selected = answers[i] === opt
                  const isAnswer = isSubmitted && opt === quiz.answer
                  let optClass = 'border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                  if (isSubmitted) {
                    if (isAnswer) optClass = 'border-green-400 bg-green-50'
                    else if (selected) optClass = 'border-red-400 bg-red-50'
                    else optClass = 'border-slate-200 opacity-50'
                  } else if (selected) {
                    optClass = 'border-indigo-400 bg-indigo-50'
                  }
                  return (
                    <button
                      key={j}
                      onClick={() => handleSelect(i, opt)}
                      disabled={isSubmitted}
                      className={`w-full text-left px-3 py-2 border rounded-lg text-sm transition-colors ${optClass}`}
                    >
                      {opt}
                      {isSubmitted && isAnswer && <span className="ml-2 text-green-600 text-xs">✓ 正确答案</span>}
                      {isSubmitted && selected && !isAnswer && <span className="ml-2 text-red-600 text-xs">✗ 你的选择</span>}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Input for fill-in-blank */}
            {quiz.type === '填空' && (
              <div className="mb-3">
                <input
                  type="text"
                  value={answers[i] || ''}
                  onChange={(e) => handleInput(i, e.target.value)}
                  disabled={isSubmitted}
                  placeholder="请输入你的答案..."
                  className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-1 ${
                    isSubmitted
                      ? isCorrect
                        ? 'border-green-400 bg-green-50'
                        : 'border-red-400 bg-red-50'
                      : 'border-slate-200 focus:ring-indigo-400'
                  }`}
                />
                {isSubmitted && (
                  <div className="mt-1 text-xs text-green-700">
                    正确答案: {quiz.answer}
                  </div>
                )}
              </div>
            )}

            {/* Textarea for short-answer / application */}
            {(quiz.type === '简答' || quiz.type === '应用') && (
              <div className="mb-3">
                <textarea
                  value={answers[i] || ''}
                  onChange={(e) => handleInput(i, e.target.value)}
                  disabled={isSubmitted}
                  placeholder="请输入你的答案..."
                  rows={3}
                  className={`w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-1 resize-none ${
                    isSubmitted
                      ? 'border-slate-200 bg-slate-50'
                      : 'border-slate-200 focus:ring-indigo-400'
                  }`}
                />
                {isSubmitted && (
                  <div className="mt-1 p-2 bg-white border border-slate-200 rounded-lg">
                    <div className="text-xs text-slate-500 mb-1">参考答案:</div>
                    <div className="text-xs text-slate-700 whitespace-pre-wrap">{quiz.answer}</div>
                  </div>
                )}
              </div>
            )}

            {/* Feedback after submit */}
            {isSubmitted && quiz.explanation && (
              <div className={`text-xs p-2 rounded-lg ${isCorrect ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                <span className="font-medium">{isCorrect ? '回答正确' : '回答错误'}</span> — {quiz.explanation}
              </div>
            )}

            {/* Submit button for individual question */}
            {!isSubmitted && (
              <button
                onClick={() => handleSubmit(i)}
                className="mt-2 px-3 py-1 bg-indigo-600 text-white text-xs rounded-lg hover:bg-indigo-700"
              >
                提交
              </button>
            )}
            {isSubmitted && isCorrect && (
              <span className="inline-block mt-2 text-green-600 text-xs">✓ 正确</span>
            )}
            {isSubmitted && !isCorrect && (
              <span className="inline-block mt-2 text-red-600 text-xs">✗ 错误</span>
            )}
          </div>
        )
      })}

      {/* Submit all button */}
      {!allSubmitted && quizzes.length > 1 && (
        <button
          onClick={handleSubmitAll}
          className="w-full py-2 bg-indigo-600 text-white text-sm rounded-xl hover:bg-indigo-700 font-medium"
        >
          全部提交
        </button>
      )}

      {/* Score summary */}
      {allSubmitted && (
        <div className="p-4 bg-white border border-slate-200 rounded-xl text-center">
          <div className="text-lg font-bold text-slate-800">
            得分: {correctCount} / {quizzes.length}
          </div>
          <div className="text-sm text-slate-500 mt-1">
            {correctCount === quizzes.length
              ? '全部正确，太棒了！'
              : correctCount >= quizzes.length / 2
              ? '继续加油，还有提升空间'
              : '建议复习相关知识点后再试一次'}
          </div>
        </div>
      )}
    </div>
  )
}
