import { BookOpen, CalendarCheck, Home, Loader2, LogOut, Trophy, User, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BrandMark } from './components/BrandMark';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GroupsView } from './components/GroupsView';
import { HomeView } from './components/HomeView';
import { LeaderboardView } from './components/LeaderboardView';
import { LoginScreen } from './components/LoginScreen';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ProfileView } from './components/ProfileView';
import { ReadingView } from './components/ReadingView';
import { SunanView } from './components/SunanView';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { usePWAInstall } from './hooks/usePWAInstall';
import { confirmAndExitApp, initBackNavigation, useBackHandler } from './lib/backNavigation';
import { loadOfflineAyahTimings, loadOfflineQuranBundle } from './lib/offlineQuran';
import type { TabId } from './types/app';

const TABS: Array<{ id: TabId; label: string; mobileLabel: string }> = [
  { id: 'home', label: 'الرئيسية', mobileLabel: 'الرئيسية' },
  { id: 'sunan', label: 'المواظبة على السنن', mobileLabel: 'السنن' },
  { id: 'groups', label: 'مجموعاتي', mobileLabel: 'مجموعاتي' },
  { id: 'leaderboard', label: 'الصدارة', mobileLabel: 'الصدارة' },
  { id: 'profile', label: 'ملفي', mobileLabel: 'ملفي' },
];

function TabIcon({ id, active }: { id: TabId; active: boolean }) {
  const cls = `h-5 w-5 ${active ? 'text-[var(--text-accent)]' : 'text-[var(--text-muted)]'}`;
  switch (id) {
    case 'home':
      return <Home className={cls} strokeWidth={active ? 2.4 : 1.9} />;
    case 'sunan':
      return <CalendarCheck className={cls} strokeWidth={active ? 2.4 : 1.9} />;
    case 'groups':
      return <Users className={cls} strokeWidth={active ? 2.4 : 1.9} />;
    case 'leaderboard':
      return <Trophy className={cls} strokeWidth={active ? 2.4 : 1.9} />;
    case 'profile':
      return <User className={cls} strokeWidth={active ? 2.4 : 1.9} />;
  }
}

function hasHorizontalScrollAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== boundary) {
    if (el.scrollWidth > el.clientWidth + 6) {
      const style = window.getComputedStyle(el);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
        return true;
      }
    }
    el = el.parentElement;
  }
  return false;
}

function AppShell() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [isReading, setIsReading] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const { isInstalled } = usePWAInstall();
  const swipeStartRef = useRef<{ x: number; y: number; ignored: boolean } | null>(null);

  useEffect(() => {
    loadOfflineQuranBundle().catch(() => undefined);
  }, []);

  const navigateTab = useCallback((tab: TabId) => {
    setIsReading(false);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Initialize Android hardware back handler stack & confirm-on-root-exit
  useEffect(() => {
    return initBackNavigation(() => setConfirmExitOpen(true));
  }, []);

  useBackHandler(confirmExitOpen, () => setConfirmExitOpen(false), 40);
  useBackHandler(isReading, () => setIsReading(false), 20);
  useBackHandler(
    activeTab !== 'home' && !isReading && !notificationsOpen && !confirmExitOpen,
    () => navigateTab('home'),
    10
  );

  const handleMainTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const targetEl = e.target instanceof HTMLElement ? e.target : null;
    const interactive = Boolean(
      targetEl?.closest('input, textarea, select, button, a, [role="button"], [data-no-tab-swipe="true"]')
    );
    const scrollable = hasHorizontalScrollAncestor(e.target, e.currentTarget);
    swipeStartRef.current = {
      x: t.clientX,
      y: t.clientY,
      ignored: interactive || scrollable,
    };
  };

  const handleMainTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || start.ignored || e.changedTouches.length !== 1) return;
    if (notificationsOpen || confirmExitOpen) return;

    const t = e.changedTouches[0];
    const deltaX = t.clientX - start.x;
    const deltaY = t.clientY - start.y;
    if (
      Math.abs(deltaX) < 64 ||
      Math.abs(deltaY) > 95 ||
      Math.abs(deltaX) <= Math.abs(deltaY) * 1.45
    ) {
      return;
    }

    const currentIdx = TABS.findIndex((tab) => tab.id === activeTab);
    if (currentIdx === -1) return;

    // Arabic RTL tab order (rightmost = home [0] -> leftmost = profile [4]):
    // Dragging RIGHT (deltaX > 0) pulls the next tab in from the left; dragging LEFT (deltaX < 0) returns right.
    if (deltaX > 0 && currentIdx < TABS.length - 1) {
      navigateTab(TABS[currentIdx + 1].id);
    } else if (deltaX < 0 && currentIdx > 0) {
      navigateTab(TABS[currentIdx - 1].id);
    }
  };

  if (isReading) {
    return (
      <>
        <ReadingView onBack={() => setIsReading(false)} />
        <OfflineBanner />
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop & Mobile Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--nav-bg)] backdrop-blur-md">
        <div className="mx-auto flex h-14 lg:h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => navigateTab('home')}
            className="flex items-center gap-2.5 text-base sm:text-lg font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandMark className="h-10 w-10 shrink-0" />
            <span>نتحدى بقرآننا</span>
          </button>

          {/* Zone 2: Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-bold">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateTab(tab.id)}
                  className={`relative py-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-[var(--text-accent)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute right-0 left-0 -bottom-[17px] h-0.5 rounded-full bg-[var(--accent)]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {!isInstalled ? (
              <PWAInstallButton variant="compact" />
            ) : (
              <button
                type="button"
                onClick={() => setIsReading(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-bold text-white transition hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="h-4 w-4" />
                <span>ورد اليوم</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container (supports horizontal swipe between tabs) */}
      <main
        onTouchStart={handleMainTouchStart}
        onTouchEnd={handleMainTouchEnd}
        className="mx-auto max-w-6xl px-4 sm:px-6 pt-5 sm:pt-7 pb-20 lg:pb-10"
      >
        {activeTab === 'home' ? (
          <HomeView
            onStartReading={() => setIsReading(true)}
            onNavigateTab={navigateTab}
            onOpenNotifications={() => setNotificationsOpen(true)}
          />
        ) : activeTab === 'sunan' ? (
          <SunanView />
        ) : activeTab === 'groups' ? (
          <GroupsView />
        ) : activeTab === 'leaderboard' ? (
          <LeaderboardView />
        ) : (
          <ProfileView onNavigateTab={navigateTab} />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="التنقل السفلي"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateTab(tab.id)}
                className="relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 cursor-pointer"
              >
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent)]" />
                )}
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-xl transition-colors ${
                    active ? 'bg-[var(--bg-accent-soft)]' : ''
                  }`}
                >
                  <TabIcon id={tab.id} active={active} />
                </span>
                <span
                  className={`text-[10px] font-bold tracking-tight whitespace-nowrap ${
                    active ? 'text-[var(--text-accent)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {tab.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
      />

      {/* In-App Exit Confirmation Dialog (Android Hardware Back on Home) */}
      {confirmExitOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setConfirmExitOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
                <LogOut className="h-5 w-5" />
              </div>
              <div>
                <h2
                  id="exit-confirm-title"
                  className="text-base font-extrabold text-[var(--text-primary)]"
                >
                  الخروج من التطبيق
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  هل ترغب في الخروج من تطبيق نتحدى بقرآننا؟
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="min-h-[44px] rounded-xl bg-[var(--accent)] px-4 text-xs font-extrabold text-white transition hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                البقاء في التطبيق
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitOpen(false);
                  confirmAndExitApp();
                }}
                className="min-h-[44px] rounded-xl border border-[var(--border-danger)] bg-[var(--bg-danger-soft)] px-4 text-xs font-extrabold text-[var(--text-danger)] transition hover:bg-[var(--bg-danger-hover)] cursor-pointer"
              >
                تأكيد الخروج
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineBanner />
    </div>
  );
}

function AuthGate() {
  const { authReady, firebaseUser, accountReady, pendingInviteCode, signInWithGoogle } =
    useAppState();
  const [browseOfflineMushaf, setBrowseOfflineMushaf] = useState(false);

  // Preload local 604-page Quran & ayah timings immediately at app start (even before login)
  useEffect(() => {
    loadOfflineQuranBundle().catch(() => undefined);
    loadOfflineAyahTimings().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!firebaseUser && browseOfflineMushaf) {
      return initBackNavigation(() => setBrowseOfflineMushaf(false));
    }
  }, [firebaseUser, browseOfflineMushaf]);

  useBackHandler(browseOfflineMushaf && !firebaseUser, () => setBrowseOfflineMushaf(false), 20);

  if (browseOfflineMushaf && !firebaseUser) {
    return (
      <>
        <ReadingView offlineOnly onBack={() => setBrowseOfflineMushaf(false)} />
        <OfflineBanner />
      </>
    );
  }

  if (!authReady || (firebaseUser && !accountReady)) {
    return (
      <div
        dir="rtl"
        className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] px-6 text-center text-[var(--text-primary)]"
      >
        <BrandMark className="h-20 w-20" />
        <Loader2 className="h-6 w-6 animate-spin text-[var(--text-accent)]" />
        <p className="text-sm font-bold text-[var(--text-secondary)]">
          {firebaseUser ? 'جارٍ تجهيز حسابك ومزامنة بياناتك...' : 'جارٍ التحقق من الجلسة...'}
        </p>
        <button
          type="button"
          onClick={() => setBrowseOfflineMushaf(true)}
          className="mt-2 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-4 text-xs font-extrabold text-[var(--text-accent)] cursor-pointer"
        >
          <BookOpen className="h-4 w-4" />
          <span>قراءة المصحف دون اتصال الآن</span>
        </button>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <LoginScreen
        onSignIn={signInWithGoogle}
        onOpenOfflineMushaf={() => setBrowseOfflineMushaf(true)}
        pendingInviteCode={pendingInviteCode}
      />
    );
  }

  return <AppShell />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppStateProvider>
        <AuthGate />
      </AppStateProvider>
    </ErrorBoundary>
  );
}
