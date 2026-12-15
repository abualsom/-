import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'حدث خطأ غير متوقع في التطبيق.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'حدث خطأ مؤقت أثناء تحميل الواجهة. اضغط إعادة المحاولة للمتابعة.';
      if (this.state.message.includes('Quota exceeded')) {
        friendly = 'تم بلوغ الحد اليومي المجاني لقاعدة البيانات، وسيُعاد تفعيله تلقائيًا غدًا.';
      }
      return (
        <div
          dir="rtl"
          className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-canvas)] p-6 text-center text-[var(--text-primary)]"
        >
          <div className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 shadow-sm">
            <h1 className="text-xl font-extrabold text-[var(--text-accent-strong)]">
              عذرًا، تعذر إتمام العملية
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 w-full min-h-[46px] rounded-2xl bg-[var(--accent)] text-sm font-extrabold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
