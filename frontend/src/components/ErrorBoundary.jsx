/**
 * 错误边界组件
 * 捕获子组件渲染时的 React 异常，显示友好的错误提示和重试按钮
 */
import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary caught:', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="bg-red-50 border border-red-200 rounded-xl p-8 text-center m-6">
          <div className="text-4xl mb-3">⚠️</div>
          <h3 className="text-lg font-semibold text-red-800 mb-2">页面出错了</h3>
          <p className="text-sm text-red-600 mb-4">{this.state.error.message}</p>
          <button
            onClick={() => this.setState({ error: null })}
            className="px-5 py-2 bg-red-600 text-white text-sm rounded-xl hover:bg-red-700"
          >
            重试
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
