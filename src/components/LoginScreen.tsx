import { BookOpen, Loader2, ShieldCheck, Users } from 'lucide-react';
import { useState } from 'react';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

export function LoginScreen({
  onSignIn,
  onOpenOfflineMushaf,
  pendingInviteCode,
}: {
  onSignIn: () => Promise<void>;
  onOpenOfflineMushaf: () => void;
  pendingInviteCode: string | null;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await onSignIn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setError('تم إغلاق نافذة تسجيل الدخول قبل الإتمام. حاول مرة أخرى.');
      } else if (msg.includes('popup-blocked')) {
        setError('يرجى السماح بالنوافذ المنبثقة لإتمام تسجيل الدخول بحساب Google.');
      } else {
        setError('تعذر تسجيل الدخول حاليًا. تأكد من اتصالك بالإنترنت أو اقرأ المصحف دون اتصال.');
      }
      setLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-10 text-[var(--text-primary)]"
    >
      <div className="w-full max-w-md space-y-6">
        {/* Main Brand Card */}
        <div className="rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 sm:p-8 shadow-sm">
          <div className="flex flex-col items-center text-center">
            <BrandMark className="h-28 w-28" />
            <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
              نتحدى بقرآننا
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              رفيق يومي للمواظبة على تلاوة القرآن الكريم مع مجموعاتك وأصدقائك ومزامنة وردك عبر جميع أجهزتك.
            </p>
          </div>

          {pendingInviteCode && (
            <div className="mt-5 rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] p-4 text-center">
              <p className="text-xs font-extrabold text-[var(--text-accent-strong)]">
                لديك دعوة للانضمام برمز: {pendingInviteCode}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-accent)]">
                سجّل دخولك الآن ليتم ضمك إلى المجموعة تلقائيًا
              </p>
            </div>
          )}

          <div className="mt-6 space-y-3">
            <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-primary)]">
              <BookOpen className="h-4 w-4 shrink-0 text-[var(--text-accent)]" />
              <span>المصحف العثماني كاملًا (٦٠٤ صفحة) مثبت للقراءة دون إنترنت</span>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-primary)]">
              <Users className="h-4 w-4 shrink-0 text-[var(--text-accent)]" />
              <span>أنشئ مجموعاتك الخاصة وادعُ أصدقاءك برمز دعوة حقيقي</span>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-subtle)] px-4 py-3 text-xs text-[var(--text-primary)]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--text-accent)]" />
              <span>حفظ تلقائي لوردك ونقاطك ومزامنة فورية بين أجهزتك</span>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-2xl border border-[var(--border-danger)] bg-[var(--bg-danger-soft)] px-4 py-3 text-xs font-bold text-[var(--text-danger)]">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleLogin}
            disabled={loading}
            className="mt-6 flex w-full min-h-[50px] items-center justify-center gap-3 rounded-2xl bg-[var(--accent)] px-5 py-3 text-sm font-extrabold text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>جارٍ تسجيل الدخول...</span>
              </>
            ) : (
              <span>تسجيل الدخول بحساب Google</span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenOfflineMushaf}
            className="mt-3 flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-5 py-2.5 text-xs font-extrabold text-[var(--text-accent)] transition hover:bg-[var(--bg-accent-soft-hover)] cursor-pointer"
          >
            <BookOpen className="h-4 w-4" />
            <span>قراءة المصحف الشريف مباشرة (يعمل دون إنترنت)</span>
          </button>

          <p className="mt-3 text-center text-[11px] text-[var(--text-secondary)]">
            يبدأ كل حساب جديد برصيد ٠ نقطة لتسجّل خطواتك الحقيقية بنفسك
          </p>
        </div>

        <PWAInstallButton variant="card" />
      </div>
    </div>
  );
}
