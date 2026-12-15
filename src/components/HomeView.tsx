import {
  ArrowLeft,
  Bell,
  BookOpen,
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  Flame,
  Home,
  Sparkles,
  Sunrise,
  Trophy,
  Users,
} from 'lucide-react';
import { getJuzFromPage, useAppState } from '../context/AppStateContext';
import type { GroupIconKey, TabId } from '../types/app';

function renderGroupIcon(icon: GroupIconKey, color: string) {
  const props = { className: 'h-5 w-5', style: { color } };
  switch (icon) {
    case 'home':
      return <Home {...props} />;
    case 'briefcase':
      return <Briefcase {...props} />;
    case 'book':
      return <BookOpen {...props} />;
    case 'sunrise':
      return <Sunrise {...props} />;
    default:
      return <Users {...props} />;
  }
}

export function HomeView({
  onStartReading,
  onNavigateTab,
  onOpenNotifications,
}: {
  onStartReading: () => void;
  onNavigateTab: (tab: TabId) => void;
  onOpenNotifications: () => void;
}) {
  const {
    state,
    todaySunanCompleted,
    myGlobalRank,
    pointsToNextRank,
    nextRankPersonName,
    unreadNotificationsCount,
  } = useAppState();

  const {
    profile,
    points,
    pagesRead,
    streak,
    lastReadPage,
    dailyDone,
    todayPagesVisited,
    todayRewardedPages,
    groups,
  } = state;

  const firstName = profile.name.trim().split(/\s+/)[0] || profile.name;
  const avatarChar = profile.name.trim().charAt(0) || 'أ';
  const currentJuz = getJuzFromPage(lastReadPage);

  const todayFormatted = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const targetPages = Math.max(1, profile.dailyTargetPages);
  const visitedCount = new Set([...todayPagesVisited, ...todayRewardedPages]).size;
  const progressPercent = dailyDone
    ? 100
    : Math.min(95, Math.round((visitedCount / targetPages) * 100));

  const latestNotification = state.notifications[0];

  return (
    <div className="space-y-6 pb-6">
      {/* Header Greeting */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">{todayFormatted}</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
            السلام عليكم، {firstName}
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="التنبيهات"
            className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Bell className="h-5 w-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-1 -left-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-extrabold text-white tabular-nums">
                {unreadNotificationsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('profile')}
            aria-label="الملف الشخصي"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] text-lg font-extrabold text-[var(--text-accent)] transition hover:bg-[var(--bg-accent-soft-hover)] cursor-pointer"
          >
            {avatarChar}
          </button>
        </div>
      </div>

      {/* Desktop 2-column split: Hero Wird + Stats/Notification */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
        {/* Hero Daily Wird Card */}
        <section className="relative overflow-hidden rounded-[28px] bg-[var(--hero-bg)] p-6 sm:p-7 text-white shadow-lg shadow-black/15 lg:col-span-7 flex flex-col justify-between">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -left-10 h-48 w-48 rounded-full bg-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-16 -right-8 h-36 w-36 rounded-full border border-white/15"
          />

          <div className="relative z-10">
            <div className="flex items-center justify-between gap-3 text-xs text-[var(--hero-muted)]">
              <span className="font-bold text-[var(--gold-cta)]">ورد اليوم</span>
              <span>
                الجزء {currentJuz.toLocaleString('ar-EG')} · الصفحة{' '}
                {lastReadPage.toLocaleString('ar-EG')} من ٦٠٤
              </span>
            </div>

            <h2 className="mt-4 text-2xl sm:text-3xl font-extrabold leading-snug text-balance">
              {dailyDone ? 'أحسنت، أتممت ورد اليوم' : 'وردك اليوم ينتظرك'}
            </h2>
            <p className="mt-2 text-sm text-[var(--hero-muted)]">
              {dailyDone
                ? `يمكنك مواصلة القراءة الإضافية بلا حدود من الصفحة ${lastReadPage.toLocaleString('ar-EG')} لكسب نقاط عن كل صفحة`
                : `ابدأ من الصفحة ${lastReadPage.toLocaleString('ar-EG')} وأكمل ${targetPages.toLocaleString('ar-EG')} صفحات بهدوء وتدبر`}
            </p>
          </div>

          <div className="relative z-10 mt-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--hero-track)]">
                <div
                  className="h-full rounded-full bg-[var(--gold-cta)] transition-all duration-300"
                  style={{ width: `${Math.max(dailyDone ? 100 : 8, progressPercent)}%` }}
                />
              </div>
              <span className="min-w-[60px] text-left text-xs font-bold text-[var(--hero-muted)] tabular-nums">
                {dailyDone
                  ? 'مكتمل'
                  : `${visitedCount.toLocaleString('ar-EG')} من ${targetPages.toLocaleString('ar-EG')}`}
              </span>
            </div>

            <button
              type="button"
              onClick={onStartReading}
              className="inline-flex min-h-[48px] items-center gap-2.5 rounded-2xl bg-[var(--gold-cta)] px-6 py-3 text-sm font-extrabold text-[var(--gold-cta-fg)] transition hover:bg-[var(--gold-cta-hover)] active:scale-[0.98] cursor-pointer"
            >
              {dailyDone ? (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  <span>مواصلة القراءة الإضافية</span>
                </>
              ) : (
                <>
                  <span>{visitedCount > 0 ? 'متابعة القراءة' : 'ابدأ القراءة'}</span>
                  <ArrowLeft className="h-5 w-5" />
                </>
              )}
            </button>
          </div>
        </section>

        {/* Right column: Metrics + Sunan quick link + Reminder + Rank preview */}
        <div className="flex flex-col justify-between gap-3.5 lg:col-span-5">
          {/* Metrics Row */}
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-gold-soft)] text-[var(--text-gold-bright)]">
                <Sparkles className="h-4 w-4" />
              </div>
              <p className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                {points.toLocaleString('ar-EG')}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">نقطة</p>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-coral-soft)] text-[var(--text-danger)]">
                <Flame className="h-4 w-4" />
              </div>
              <p className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                {streak.toLocaleString('ar-EG')}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">يوم متتالٍ</p>
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center">
              <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
                <BookOpen className="h-4 w-4" />
              </div>
              <p className="text-lg sm:text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                {pagesRead.toLocaleString('ar-EG')}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">صفحة</p>
            </div>
          </div>

          {/* Sunan Quick Link Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('sunan')}
            className="flex w-full min-h-[64px] items-center gap-3 rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] p-3.5 text-right transition hover:bg-[var(--bg-accent-soft-hover)] cursor-pointer"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-[var(--text-primary)]">
                المواظبة على السنن
              </p>
              <p className="mt-0.5 truncate text-xs text-[var(--text-accent)] tabular-nums">
                سجّلت {todaySunanCompleted.length.toLocaleString('ar-EG')} من ٥ سنن رواتب مؤكدة اليوم
              </p>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-[var(--text-accent)]" />
          </button>

          {/* Notification / Reminder Card */}
          <button
            type="button"
            onClick={onOpenNotifications}
            className="flex w-full min-h-[64px] items-center gap-3 rounded-2xl border border-[var(--border-gold)] bg-[var(--bg-gold-soft)] p-3.5 text-right transition hover:bg-[var(--bg-gold-hover)] cursor-pointer"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-gold-tint)] text-[var(--text-gold)]">
              <Bell className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-[var(--text-primary)]">
                {latestNotification ? latestNotification.title : 'تذكير الورد اليومي'}
              </p>
              <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                {latestNotification
                  ? latestNotification.body
                  : `تذكيرك اليومي مضبوط على الساعة ${profile.reminderTime}`}
              </p>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
          </button>

          {/* Dynamic Rank Step Card */}
          <button
            type="button"
            onClick={() => onNavigateTab('leaderboard')}
            className="flex w-full min-h-[64px] items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-right transition hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-gold-soft)] text-[var(--text-gold-bright)]">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold text-[var(--text-primary)]">
                أنت في المركز {myGlobalRank.toLocaleString('ar-EG')}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {nextRankPersonName
                  ? `بقيت ${pointsToNextRank.toLocaleString('ar-EG')} نقطة لتتقدم على ${nextRankPersonName}`
                  : 'أنت في صدارة الترتيب العام — واصل ثباتك المبارك'}
              </p>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
          </button>
        </div>
      </div>

      {/* Groups Section */}
      <section>
        <div className="mb-3.5 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">مجموعاتك</h2>
          <button
            type="button"
            onClick={() => onNavigateTab('groups')}
            className="min-h-[36px] px-2 text-xs font-extrabold text-[var(--text-accent)] hover:underline cursor-pointer"
          >
            {groups.length > 0 ? 'عرض الكل' : 'إدارة المجموعات'}
          </button>
        </div>

        {groups.length === 0 ? (
          <button
            type="button"
            onClick={() => onNavigateTab('groups')}
            className="flex w-full items-center justify-between gap-4 rounded-3xl border border-dashed border-[var(--border-accent)] bg-[var(--bg-surface)] p-5 text-right transition hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[var(--text-primary)]">
                  لم تنضم إلى أي مجموعة بعد
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  أنشئ مجموعتك الخاصة وادعُ أصدقاءك أو أدخل رمز دعوة للبدء
                </p>
              </div>
            </div>
            <ChevronLeft className="h-5 w-5 shrink-0 text-[var(--text-accent)]" />
          </button>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {groups.slice(0, 3).map((group) => {
              const doneMembers = group.members.filter((m) => m.completedToday).length;
              const progress = Math.round((doneMembers / Math.max(1, group.members.length)) * 100);
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => onNavigateTab('groups')}
                  className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-right transition hover:border-[var(--border-accent)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${group.accent}22` }}
                    >
                      {renderGroupIcon(group.icon, group.accent)}
                    </div>
                    <span className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
                      {group.members.length.toLocaleString('ar-EG')} أعضاء
                    </span>
                  </div>

                  <h3 className="mt-3.5 text-base font-extrabold text-[var(--text-primary)]">
                    {group.name}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {group.dailyPages.toLocaleString('ar-EG')} صفحات يوميًا · {group.reminderTimeLabel}
                  </p>

                  <div className="mt-4 flex items-center gap-2.5">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-track)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${progress}%`, backgroundColor: group.accent }}
                      />
                    </div>
                    <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                      {progress.toLocaleString('ar-EG')}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
