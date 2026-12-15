import { Download, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({
  variant = 'compact',
}: {
  variant?: 'compact' | 'card';
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuide(true);
  };

  const modalContent =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            dir="rtl"
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-extrabold text-[var(--text-primary)]">
                  {isIOS ? 'تثبيت على iPhone و iPad' : 'تثبيت التطبيق على جهازك'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="إغلاق"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {isIOS ? (
                <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  <li>١. افتح التطبيق في متصفح Safari.</li>
                  <li>
                    ٢. اضغط على زر <strong className="text-[var(--text-primary)]">المشاركة (Share)</strong> في
                    أسفل الشاشة.
                  </li>
                  <li>
                    ٣. اختر{' '}
                    <strong className="text-[var(--text-primary)]">
                      إضافة إلى الشاشة الرئيسية (Add to Home Screen)
                    </strong>{' '}
                    ثم تأكيد.
                  </li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  <li>
                    ١. تأكد من فتح رابط التطبيق مباشرة في متصفح{' '}
                    <strong className="text-[var(--text-primary)]">Google Chrome</strong> (وليس داخل معاينة
                    مضمّنة).
                  </li>
                  <li>
                    ٢. اضغط على قائمة المتصفح <strong className="text-[var(--text-primary)]">(⋮)</strong> في
                    أعلى الشاشة.
                  </li>
                  <li>
                    ٣. اختر <strong className="text-[var(--text-primary)]">تثبيت التطبيق</strong> أو{' '}
                    <strong className="text-[var(--text-primary)]">الإضافة إلى الشاشة الرئيسية</strong> ليظهر
                    بأيقونتك ويعمل دون إنترنت.
                  </li>
                </ol>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[var(--accent)] py-2.5 text-sm font-bold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                حسنًا، فهمت
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handleAction}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-4 w-4" />
          <span>تثبيت التطبيق</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleAction}
          className="flex w-full min-h-[56px] items-center justify-between gap-3 rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-4 py-3 text-right transition hover:bg-[var(--bg-accent-soft-hover)] active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--text-accent-strong)]">
                {isInstallable ? 'تثبيت التطبيق على جهازك' : 'تثبيت على الشاشة الرئيسية'}
              </p>
              <p className="text-xs text-[var(--text-accent)]">
                يعمل كتطبيق مستقل مع حفظ صفحات المصحف للقراءة دون إنترنت
              </p>
            </div>
          </div>
          <span className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-[var(--accent-fg)] whitespace-nowrap shrink-0">
            تثبيت
          </span>
        </button>
      )}

      {modalContent}
    </>
  );
}
