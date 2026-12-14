import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error.message || '';
    let safeMessage = 'حدث خطأ غير متوقع أثناء معالجة البيانات.';
    if (raw.trim().startsWith('{') && raw.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
        const cleanErr =
          typeof parsed.error === 'string' && parsed.error.toLowerCase().includes('permission')
            ? 'رفض أمني: الصلاحيات السحابية غير كافية لإتمام هذه العملية.'
            : 'تعذر تنفيذ العملية السحابية المطلوبة حالياً.';
        safeMessage = cleanErr;
      } catch {
        safeMessage = 'تعذر إتمام العملية السحابية المطلوبة.';
      }
    } else if (raw && raw.length <= 240 && !raw.includes('authInfo') && !raw.includes('@')) {
      safeMessage = raw;
    }
    return {
      hasError: true,
      errorMessage: safeMessage,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Portal ErrorBoundary:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-light-surface text-light-on-surface flex items-center justify-center p-3 sm:p-gutter-lg"
        >
          <div className="max-w-lg w-full bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-md sm:p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center gap-gutter-sm text-light-error">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                error
              </span>
              <h1 className="font-headline text-headline-md">تنبيه في منظومة الخدمة الذاتية</h1>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant">
              تعذر إتمام العملية المطلوبة في قاعدة البيانات أو الصلاحيات. يمكنك إعادة تحميل الواجهة
              للمحاولة مجدداً.
            </p>
            <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant font-body text-body-sm text-light-on-surface-variant break-words">
              {this.state.errorMessage}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container"
            >
              إعادة تحميل البوابة
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
