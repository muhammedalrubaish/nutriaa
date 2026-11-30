import { Component } from 'react'
import { reportClientError } from '@/lib/clientError'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error: error || new Error('unknown') }
  }

  componentDidCatch(error, info) {
    try {
      const stack = [error && error.stack, info && info.componentStack].filter(Boolean).join('\n')
      reportClientError({
        type: 'boundary',
        message: (error && error.message) || String(error || 'unknown'),
        stack,
      })
    } catch { /* ignore */ }
  }

  render() {
    if (!this.state.error) return this.props.children
    const err = this.state.error
    const msg = (err && err.message) || String(err)
    const stack = (err && err.stack) || ''
    return (
      <div
        dir="rtl"
        lang="ar"
        role="alert"
        style={{
          minHeight: '100vh',
          boxSizing: 'border-box',
          padding: '24px 20px 80px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          background: '#081c44',
          color: '#f8fafc',
        }}
      >
        <h1 style={{ fontSize: '1.35rem', margin: '0 0 12px' }}>حدث خطأ أثناء تحميل الصفحة</h1>
        <p style={{ margin: '0 0 16px', lineHeight: 1.7, color: '#cbd5e1' }}>
          حدّث الصفحة، أو أرسل نص الخطأ أدناه للدعم إن استمرّت المشكلة.
        </p>
        <button
          type="button"
          onClick={() => { try { window.location.reload() } catch { /* ignore */ } }}
          style={{
            background: '#047857',
            color: '#fff',
            border: 0,
            borderRadius: 10,
            padding: '10px 16px',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          تحديث الصفحة
        </button>
        <pre
          style={{
            marginTop: 20,
            padding: 12,
            borderRadius: 10,
            background: '#020617',
            color: '#e2e8f0',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            fontSize: 12,
            lineHeight: 1.5,
          }}
        >
          {msg}{stack ? `\n\n${stack}` : ''}
        </pre>
      </div>
    )
  }
}
