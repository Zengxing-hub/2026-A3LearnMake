/**
 * 知识库管理页面
 * 用于上传/删除/查看课程知识文件（.md / .txt），支持重建向量索引（RAG 检索）
 */
import { useState, useEffect, useRef } from 'react'
import { getKnowledgeList, uploadKnowledge, deleteKnowledge, rebuildKnowledge, getKnowledgeDetail } from '../services/api.js'
import ReactMarkdown from 'react-markdown'

/**
 * 格式化文件大小为可读字符串
 * @param {number} bytes
 * @returns {string}
 */
function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function KnowledgePage() {
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [rebuilding, setRebuilding] = useState(false)
  const [message, setMessage] = useState(null)
  const [detail, setDetail] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const fileRef = useRef(null)

  // 加载文件列表
  const load = async () => {
    setLoading(true)
    try {
      const data = await getKnowledgeList()
      setFiles(data.files || [])
    } catch {
      showMsg('加载知识库文件列表失败', 'error')
      setFiles([])
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  // 短暂显示消息提示，3 秒后自动消失
  const showMsg = (text, type = 'info') => {
    setMessage({ text, type })
    setTimeout(() => setMessage(null), 3000)
  }

  // 上传文件（仅 .md / .txt）
  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.name.endsWith('.md') && !file.name.endsWith('.txt')) {
      showMsg('仅支持 .md 和 .txt 文件', 'error')
      return
    }
    setUploading(true)
    try {
      await uploadKnowledge(file)
      showMsg(`「${file.name}」上传成功`, 'success')
      load()
    } catch {
      showMsg('上传失败', 'error')
    }
    setUploading(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  // 删除文件
  const handleDelete = async (filename) => {
    if (!confirm(`确定删除「${filename}」？`)) return
    try {
      await deleteKnowledge(filename)
      showMsg(`「${filename}」已删除`, 'success')
      load()
    } catch {
      showMsg('删除失败', 'error')
    }
  }

  // 查看文件详情（弹窗）
  const handleViewDetail = async (filename) => {
    setLoadingDetail(true)
    try {
      const data = await getKnowledgeDetail(filename)
      if (data.error) {
        showMsg(data.error, 'error')
      } else {
        setDetail(data)
      }
    } catch {
      showMsg('加载文件失败', 'error')
    }
    setLoadingDetail(false)
  }

  // 重建向量索引
  const handleRebuild = async () => {
    if (!confirm('重建索引会清空现有向量库并重新索引所有文件，可能需要几分钟。确定继续？')) return
    setRebuilding(true)
    try {
      const res = await rebuildKnowledge()
      if (res.status === 'ok') {
        showMsg('向量索引重建成功', 'success')
      } else {
        showMsg(`重建失败: ${res.message}`, 'error')
      }
    } catch {
      showMsg('重建索引失败', 'error')
    }
    setRebuilding(false)
  }

  return (
    <div className="h-[calc(100vh-65px)] overflow-y-auto px-6 py-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-slate-800">知识库管理</h2>
          <p className="text-sm text-slate-500 mt-1">
            管理课程知识库文件，用于RAG检索防幻觉。已有 {files.length} 个文件
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="px-4 py-2 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700 disabled:opacity-50 font-medium"
          >
            {uploading ? '上传中...' : '上传文件'}
          </button>
          <button
            onClick={handleRebuild}
            disabled={rebuilding}
            className="px-4 py-2 border border-slate-300 text-slate-700 text-sm rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            {rebuilding ? '重建中...' : '重建索引'}
          </button>
        </div>
        <input ref={fileRef} type="file" accept=".md,.txt" onChange={handleUpload} className="hidden" />
      </div>

      {/* Message toast */}
      {message && (
        <div
          className={`mb-4 px-4 py-2.5 rounded-lg text-sm ${
            message.type === 'success'
              ? 'bg-green-50 text-green-700 border border-green-200'
              : message.type === 'error'
              ? 'bg-red-50 text-red-700 border border-red-200'
              : 'bg-blue-50 text-blue-700 border border-blue-200'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* File list */}
      {loading ? (
        <div className="text-center text-slate-400 py-12">加载中...</div>
      ) : files.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-4xl mb-3">📁</div>
          <p className="text-slate-500 mb-2">知识库为空</p>
          <p className="text-sm text-slate-400">上传课程 .md 或 .txt 文件来构建知识库</p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="text-left px-4 py-3 text-xs font-medium text-slate-500">文件名</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-slate-500 hidden sm:table-cell">路径</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-slate-500">大小</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-slate-500">操作</th>
              </tr>
            </thead>
            <tbody>
              {files.map((f) => (
                <tr key={f.path} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/50">
                  <td className="px-4 py-3">
                    <span className="text-sm text-slate-800 font-medium">{f.name}</span>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span className="text-xs text-slate-400">{f.path}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <span className="text-xs text-slate-500">{formatSize(f.size)}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => handleViewDetail(f.path)}
                        className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                      >
                        查看
                      </button>
                      <button
                        onClick={() => handleDelete(f.path)}
                        className="text-xs text-red-500 hover:text-red-700 font-medium"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Info card */}
      <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-xl">
        <div className="text-sm text-amber-800 font-medium mb-1">使用说明</div>
        <ul className="text-xs text-amber-700 space-y-1">
          <li>• 上传课程相关的 .md 或 .txt 文件，系统会自动分块并向量化</li>
          <li>• 文件上传后需要<b>重建索引</b>才能被RAG检索到</li>
          <li>• 删除文件后也需要重建索引以移除旧向量</li>
          <li>• 索引构建使用 BAAI/bge-small-zh-v1.5 嵌入模型（首次需下载）</li>
        </ul>
      </div>

      {/* Detail Modal */}
      {detail && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6" onClick={() => setDetail(null)}>
          <div
            className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <div>
                <h3 className="text-lg font-semibold text-slate-800">{detail.filename}</h3>
                <p className="text-xs text-slate-500">{formatSize(detail.size)}</p>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {loadingDetail ? (
                <div className="text-center text-slate-400 py-12">加载中...</div>
              ) : (
                <div className="prose prose-slate prose-sm max-w-none">
                  <ReactMarkdown>{detail.content}</ReactMarkdown>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
