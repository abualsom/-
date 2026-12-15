import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl border border-[var(--border-gold)] bg-[var(--bg-gold-soft)] px-3.5 py-2 text-xs font-bold text-[var(--text-gold)] shadow-md">
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>وضع عدم الاتصال — يتم استخدام الصفحات المحفوظة</span>
    </div>
  );
}
