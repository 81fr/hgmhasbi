import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    this.setState({ error, info });
    console.error("ErrorBoundary caught an error", error, info);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, info: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem',
            background: 'var(--bg, #f7f9fb)',
            fontFamily: "'Tajawal', system-ui, sans-serif"
          }}
        >
          <div
            style={{
              maxWidth: '600px',
              width: '100%',
              background: 'var(--modal-bg, #ffffff)',
              color: 'var(--text, #3E4559)',
              borderRadius: '20px',
              padding: '2rem',
              border: '1px solid var(--border, #e6ecf2)',
              boxShadow: '0 20px 45px rgba(0, 0, 0, 0.12)',
              textAlign: 'center'
            }}
          >
            <div
              style={{
                width: '64px',
                height: '64px',
                margin: '0 auto 1rem',
                borderRadius: '18px',
                background: 'linear-gradient(135deg, #00A59B, #8CC240)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: '1.8rem'
              }}
            >
              ⚠️
            </div>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.35rem', fontWeight: 800 }}>
              حدث خطأ غير متوقع في المنظومة
            </h2>
            <p style={{ margin: '0 0 1.5rem', fontSize: '0.92rem', color: 'var(--text-muted, #627089)', lineHeight: 1.7 }}>
              نعتذر عن هذا العارض التقني. يمكنك إعادة المحاولة أو تحديث الصفحة للعودة إلى العمل مباشرة.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
              <button
                type="button"
                onClick={this.handleRetry}
                style={{
                  background: 'linear-gradient(90deg, #00A59B, #8CC240)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '12px',
                  padding: '0.7rem 1.5rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                إعادة المحاولة
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  background: 'var(--thead-bg, #f1f6f9)',
                  color: 'var(--text, #3E4559)',
                  border: '1px solid var(--border, #e6ecf2)',
                  borderRadius: '12px',
                  padding: '0.7rem 1.5rem',
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                تحديث الصفحة
              </button>
            </div>
            <details style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--text-muted, #627089)' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 700, marginBottom: '0.5rem' }}>عرض التفاصيل التقنية</summary>
              <pre style={{ whiteSpace: 'pre-wrap', direction: 'ltr', textAlign: 'left', background: 'var(--bg, #f7f9fb)', padding: '0.75rem', borderRadius: '10px', overflowX: 'auto', maxHeight: '200px' }}>
                {this.state.error?.toString()}
                {'\n'}
                {this.state.info?.componentStack}
              </pre>
            </details>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
