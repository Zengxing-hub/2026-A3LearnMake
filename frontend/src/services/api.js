/**
 * 后端 API 接口封装
 * 所有请求自动携带 JWT token（从 localStorage 读取）
 */
const API_BASE = '/api'

/**
 * 构造带认证信息的请求头
 * @param {Object} extra - 额外的请求头字段
 * @returns {Object} 合并后的请求头对象
 */
function authHeaders(extra = {}) {
  const token = localStorage.getItem('token')
  const headers = { ...extra }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }
  return headers
}

// ── 认证（Auth） ──

/**
 * 用户登录
 * @param {string} username
 * @param {string} password
 * @returns {Promise<Object>} 包含 token 和 student_id 的响应
 */
export async function login(username, password) {
  const resp = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  return resp.json()
}

/**
 * 用户注册
 * @param {string} username
 * @param {string} password
 * @returns {Promise<Object>} 注册结果
 */
export async function register(username, password) {
  const resp = await fetch(`${API_BASE}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  return resp.json()
}

/**
 * 验证当前 JWT token 是否有效
 * @returns {Promise<Object|null>} 用户信息或 null
 */
export async function verifyToken() {
  const token = localStorage.getItem('token')
  if (!token) return null
  try {
    const resp = await fetch(`${API_BASE}/auth/me`, {
      headers: { 'Authorization': `Bearer ${token}` },
    })
    if (!resp.ok) return null
    return resp.json()
  } catch {
    return null
  }
}

// ── 学生画像（Profile） ──

/**
 * 获取学生画像数据
 * @returns {Promise<Object>} 包含 profile、completeness 等字段
 */
export async function getProfile() {
  const resp = await fetch(`${API_BASE}/profile/`, { headers: authHeaders() })
  return resp.json()
}

/**
 * 触发 AI 对画像数据的重新分析
 * @returns {Promise<Object>} 分析结果
 */
export async function analyzeProfile() {
  const resp = await fetch(`${API_BASE}/profile/analyze`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return resp.json()
}

/**
 * 更新学生画像指定维度的内容
 * @param {Object} profile - 画像数据对象
 * @returns {Promise<Object>} 更新结果
 */
export async function updateProfile(profile) {
  const resp = await fetch(`${API_BASE}/profile/`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ profile }),
  })
  return resp.json()
}

// ── 学习资源（Resources） ──

/**
 * 获取学习资源列表，可按类型筛选
 * @param {string|null} type - 资源类型（doc/mindmap/quiz/code/video）
 * @returns {Promise<Object>} 资源列表
 */
export async function getResources(type) {
  const url = `${API_BASE}/resources/${type ? `?resource_type=${type}` : ''}`
  const resp = await fetch(url, { headers: authHeaders() })
  return resp.json()
}

/**
 * 获取指定资源的详细内容
 * @param {string} resourceId
 * @returns {Promise<Object>} 资源详情
 */
export async function getResourceDetail(resourceId) {
  const resp = await fetch(`${API_BASE}/resources/detail/${resourceId}`, { headers: authHeaders() })
  return resp.json()
}

// ── 学习路径（Path） ──

/**
 * 获取当前学习路径
 * @returns {Promise<Object>} 路径数据
 */
export async function getPath() {
  const resp = await fetch(`${API_BASE}/path/`, { headers: authHeaders() })
  return resp.json()
}

/**
 * 更新路径中某一步的完成进度
 * @param {string} pathId
 * @param {number} step - 已完成到的步骤数
 * @returns {Promise<Object>}
 */
export async function updatePathProgress(pathId, step) {
  const resp = await fetch(`${API_BASE}/path/${pathId}/progress?step=${step}`, {
    method: 'PUT',
    headers: authHeaders(),
  })
  return resp.json()
}

/**
 * 生成路径完成后的知识总结
 * @param {string} pathId
 * @returns {Promise<Object>} 包含 summary 字段
 */
export async function generatePathSummary(pathId) {
  const resp = await fetch(`${API_BASE}/path/${pathId}/knowledge-summary`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return resp.json()
}

/**
 * 生成学习路径草稿（可基于上一次路径或用户自定义主题）
 * @param {Object|null} previousPath - 上一次的路径数据，用于规划下一阶段
 * @param {string} [userTopic] - 用户指定的学习主题
 * @returns {Promise<Object>} 包含 draft 字段
 */
export async function generatePathDraft(previousPath, userTopic) {
  const payload = {}
  if (previousPath) payload.previous_path = previousPath
  if (userTopic) payload.user_topic = userTopic
  // 无参数时不带 body，后端将根据对话历史自动生成
  const body = Object.keys(payload).length > 0 ? JSON.stringify(payload) : undefined
  const resp = await fetch(`${API_BASE}/path/generate-draft`, {
    method: 'POST',
    headers: authHeaders(body ? { 'Content-Type': 'application/json' } : {}),
    body,
  })
  return resp.json()
}

/**
 * 保存编辑后的学习路径
 * @param {Object} pathData - 完整的路径数据（含 steps）
 * @returns {Promise<Object>} 保存结果
 */
export async function savePath(pathData) {
  const resp = await fetch(`${API_BASE}/path/save`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ path_data: pathData }),
  })
  return resp.json()
}

// ── 课程进度（Course Progress） ──

/**
 * 获取课程章节进度
 * @returns {Promise<Object>} 包含 current_chapter、completed_chapters 等
 */
export async function getCourseProgress() {
  const resp = await fetch(`${API_BASE}/course/`, { headers: authHeaders() })
  return resp.json()
}

/**
 * 更新课程进度
 * @param {Object} data - 进度数据
 * @returns {Promise<Object>}
 */
export async function updateCourseProgress(data) {
  const resp = await fetch(`${API_BASE}/course/`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  })
  return resp.json()
}

// ── 对话（Chat） ──

/**
 * 获取聊天历史记录
 * @returns {Promise<Object>} 包含 messages 数组
 */
export async function getHistory() {
  const resp = await fetch(`${API_BASE}/chat/history`, { headers: authHeaders() })
  return resp.json()
}

/**
 * 发起 SSE 流式对话请求
 * 后端以 Server-Sent Events 格式返回数据，每行 data: 包含一个 JSON 块
 * @param {string} message - 用户输入的消息
 * @param {Object} profile - 当前学生画像（用于 AI 参考）
 * @param {Function} onMessage - 收到每个数据块时的回调
 * @param {Function} onDone - 流结束时的回调
 * @returns {Function} abort 函数，调用可中断请求
 */
export function chatStream(message, profile, onMessage, onDone) {
  const controller = new AbortController()

  fetch(`${API_BASE}/chat/stream`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ message, profile }),
    signal: controller.signal,
  })
    .then((resp) => {
      const reader = resp.body.getReader()
      const decoder = new TextDecoder()

      function read() {
        reader.read().then(({ done, value }) => {
          if (done) {
            onDone()
            return
          }
          const text = decoder.decode(value)
          const lines = text.split('\n')
          for (const line of lines) {
            // 解析 SSE 的 data: 前缀
            if (line.startsWith('data:')) {
              try {
                const data = JSON.parse(line.slice(5).trim())
                onMessage(data)
              } catch (e) {
                // 单条解析失败跳过，不影响后续
              }
            }
            // 手动检测 event: done 结束标记
            if (line.startsWith('event: done')) {
              onDone()
              return
            }
          }
          read()
        })
      }
      read()
    })
    .catch((err) => {
      // 忽略用户主动中止造成的错误
      if (err.name !== 'AbortError') {
        console.error('Stream error:', err)
      }
    })

  // 返回中止函数供外部调用
  return () => controller.abort()
}

// ── 学习评估（Evaluation） ──

/**
 * 保存单道题目的作答记录
 * @param {Object} data - { topic, quiz_type, difficulty, question, student_answer, correct_answer, is_correct }
 * @returns {Promise<Object>}
 */
export async function saveQuizAnswer(data) {
  const resp = await fetch(`${API_BASE}/evaluation/record`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
  })
  return resp.json()
}

/**
 * 获取学习评估报告（含正确率、薄弱环节分析）
 * @returns {Promise<Object>} 评估报告数据
 */
export async function getEvaluation() {
  const resp = await fetch(`${API_BASE}/evaluation/report`, { headers: authHeaders() })
  return resp.json()
}

/**
 * 获取历史答题记录列表
 * @returns {Promise<Object>} 包含 records 数组
 */
export async function getRecords() {
  const resp = await fetch(`${API_BASE}/evaluation/records`, { headers: authHeaders() })
  return resp.json()
}

/**
 * 生成一组评估练习题
 * @param {string} topic - 指定主题（留空则 AI 自动选择）
 * @param {number} questionCount - 题目数量（默认 8）
 * @returns {Promise<Object>} 包含 quizzes 数组
 */
export async function generateEvalQuiz(topic = '', questionCount = 8) {
  const resp = await fetch(`${API_BASE}/evaluation/quiz?topic=${encodeURIComponent(topic)}&question_count=${questionCount}`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return resp.json()
}

// ── AI 提问（QA） ──

/**
 * 生成一组 AI 思考题
 * @param {string} [topic] - 指定主题，留空则根据学习记录自动选择
 * @returns {Promise<Object>} 包含 questions 数组
 */
export async function generateQA(topic) {
  const body = {}
  if (topic) body.topic = topic
  const resp = await fetch(`${API_BASE}/qa/generate`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  })
  return resp.json()
}

/**
 * 获取历史思考题记录
 * @returns {Promise<Object>} 包含 records 数组
 */
export async function getQARecords() {
  const resp = await fetch(`${API_BASE}/qa/records`, { headers: authHeaders() })
  return resp.json()
}

// ── 知识库（Knowledge） ──

/**
 * 获取知识库文件列表
 * @returns {Promise<Object>} 包含 files 数组
 */
export async function getKnowledgeList() {
  const resp = await fetch(`${API_BASE}/knowledge/list`, { headers: authHeaders() })
  return resp.json()
}

/**
 * 上传知识库文件（仅支持 .md 和 .txt）
 * @param {File} file
 * @returns {Promise<Object>}
 */
export async function uploadKnowledge(file) {
  const form = new FormData()
  form.append('file', file)
  const resp = await fetch(`${API_BASE}/knowledge/upload`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  })
  return resp.json()
}

/**
 * 删除知识库中的指定文件
 * @param {string} filename - 文件名（含路径）
 * @returns {Promise<Object>}
 */
export async function deleteKnowledge(filename) {
  const resp = await fetch(`${API_BASE}/knowledge/delete/${encodeURIComponent(filename)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  })
  return resp.json()
}

/**
 * 获取知识库文件的具体内容
 * @param {string} filename - 文件名（含路径）
 * @returns {Promise<Object>} 包含 content 字段
 */
export async function getKnowledgeDetail(filename) {
  const resp = await fetch(`${API_BASE}/knowledge/detail/${encodeURIComponent(filename)}`, {
    headers: authHeaders(),
  })
  return resp.json()
}

/**
 * 重建向量索引（上传/删除文件后需调用以同步）
 * @returns {Promise<Object>} 操作结果
 */
export async function rebuildKnowledge() {
  const resp = await fetch(`${API_BASE}/knowledge/rebuild`, {
    method: 'POST',
    headers: authHeaders(),
  })
  return resp.json()
}
