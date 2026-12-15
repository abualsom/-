import {
  Award,
  BookOpen,
  Briefcase,
  Check,
  ChevronDown,
  ChevronLeft,
  Flame,
  Home,
  Lock,
  LogOut,
  Moon,
  Palette,
  Pencil,
  Settings,
  Sparkles,
  Sun,
  Sunrise,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { useBackHandler } from '../lib/backNavigation';
import { RECITERS } from '../lib/offlineQuran';
import type { GroupIconKey, TabId, ThemeId } from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';

const AVATAR_COLORS = ['#E5C888', '#B8D7C8', '#D8C4B2', '#C6D8E2', '#F1D4A7'];

const THEME_OPTIONS: Array<{
  id: ThemeId;
  name: string;
  subtitle: string;
  canvas: string;
  surface: string;
  accent: string;
  gold: string;
  isDark: boolean;
}> = [
  {
    id: 'light',
    name: 'النهاري الدافئ',
    subtitle: 'المظهر الأصلي المشرق',
    canvas: '#FBF8F0',
    surface: '#FFFDF8',
    accent: '#0F6B58',
    gold: '#D9A441',
    isDark: false,
  },
  {
    id: 'emerald-night',
    name: 'ليل الزمرد',
    subtitle: 'داكن هادئ بدرجات الزمرد',
    canvas: '#081210',
    surface: '#0F1E1B',
    accent: '#188B6E',
    gold: '#EAC774',
    isDark: true,
  },
  {
    id: 'midnight-slate',
    name: 'أزرق الليل',
    subtitle: 'كحلي ليلي مريح للقراءة',
    canvas: '#090F1A',
    surface: '#111A2B',
    accent: '#2B6CE6',
    gold: '#ECCA78',
    isDark: true,
  },
  {
    id: 'warm-charcoal',
    name: 'فحمي دافئ',
    subtitle: 'رمادي دافئ يريح العين ليلًا',
    canvas: '#12100E',
    surface: '#1B1815',
    accent: '#C27A2B',
    gold: '#ECC873',
    isDark: true,
  },
];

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

export function ProfileView({
  onNavigateTab,
}: {
  onNavigateTab: (tab: TabId) => void;
}) {
  const {
    state,
    theme,
    setTheme,
    reciter,
    setReciter,
    myGlobalRank,
    achievements,
    updateProfile,
    resetAllProgress,
    signOutUser,
  } = useAppState();

  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [themeDropdownOpen, setThemeDropdownOpen] = useState(false);
  const [pointsLogExpanded, setPointsLogExpanded] = useState(false);
  const [editName, setEditName] = useState(state.profile.name);
  const [editColor, setEditColor] = useState(state.profile.avatarColor);
  const [confirmReset, setConfirmReset] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useBackHandler(
    showEditProfile,
    () => {
      if (!savingProfile) setShowEditProfile(false);
    },
    30
  );

  useBackHandler(
    showSettings,
    () => {
      setThemeDropdownOpen(false);
      setShowSettings(false);
    },
    30
  );

  const avatarChar = state.profile.name.trim().charAt(0) || 'ق';
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const activeThemeOption = THEME_OPTIONS.find((t) => t.id === theme) ?? THEME_OPTIONS[0];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || savingProfile) return;
    setSavingProfile(true);
    try {
      await updateProfile({
        name: editName.trim(),
        avatarColor: editColor,
      });
      setShowEditProfile(false);
      setFeedback('تم تحديث الملف الشخصي بنجاح.');
      setTimeout(() => setFeedback(null), 2500);
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">ملفي</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void signOutUser()}
            aria-label="تسجيل الخروج"
            title="تسجيل الخروج"
            className="inline-flex h-11 items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">خروج</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setThemeDropdownOpen(false);
              setShowSettings(true);
            }}
            aria-label="إعدادات التطبيق"
            className="inline-flex h-11 items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-extrabold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <Settings className="h-4 w-4 text-[var(--text-accent)]" />
            <span>الإعدادات</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-4 py-3 text-sm font-bold text-[var(--text-accent-strong)]">
          {feedback}
        </div>
      )}

      {/* Profile Header + Stats */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
        <div className="flex flex-col items-center rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center lg:col-span-5">
          <div className="relative">
            <div
              className="flex h-20 w-20 items-center justify-center rounded-3xl border-4 border-[var(--bg-surface)] text-3xl font-extrabold text-[var(--avatar-ink)] shadow-sm"
              style={{ backgroundColor: state.profile.avatarColor }}
            >
              {avatarChar}
            </div>
            <button
              type="button"
              onClick={() => {
                setEditName(state.profile.name);
                setEditColor(state.profile.avatarColor);
                setShowEditProfile(true);
              }}
              aria-label="تعديل الاسم والصورة"
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-xl border-2 border-[var(--bg-surface)] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>

          <h2 className="mt-3 text-lg font-extrabold text-[var(--text-primary)]">
            {state.profile.name}
          </h2>
          {state.profile.email && (
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]" dir="ltr">
              {state.profile.email}
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            رفيق قرآن منذ {state.profile.memberSince}
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-gold)]">
            <Trophy className="h-4 w-4 text-[var(--text-gold-bright)]" />
            <span>المركز {myGlobalRank.toLocaleString('ar-EG')} على مستوى التطبيق</span>
          </p>
        </div>

        <div className="space-y-4 lg:col-span-7">
          <div className="grid grid-cols-3 divide-x divide-x-reverse divide-[var(--border-subtle)] rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-5 text-center">
            <div>
              <p className="text-xl sm:text-2xl font-extrabold text-[var(--text-accent)] tabular-nums">
                {state.points.toLocaleString('ar-EG')}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">مجموع النقاط</p>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-extrabold text-[var(--text-accent)] tabular-nums">
                {state.pagesRead.toLocaleString('ar-EG')}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">صفحة مقروءة</p>
            </div>
            <div>
              <p className="text-xl sm:text-2xl font-extrabold text-[var(--text-accent)] tabular-nums">
                {state.streak.toLocaleString('ar-EG')}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">يوم متتالٍ</p>
            </div>
          </div>

          <PWAInstallButton variant="card" />
        </div>
      </div>

      {/* Achievements */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[var(--text-primary)]">إنجازاتي</h2>
          <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
            {unlockedCount.toLocaleString('ar-EG')} من{' '}
            {achievements.length.toLocaleString('ar-EG')}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {achievements.map((item) => (
            <div
              key={item.id}
              className={`relative flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center ${
                !item.unlocked ? 'opacity-65' : ''
              }`}
            >
              {!item.unlocked && (
                <Lock className="absolute top-3 left-3 h-3.5 w-3.5 text-[var(--text-secondary)]" />
              )}
              <div
                className={`mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl ${
                  item.unlocked
                    ? 'bg-[var(--bg-accent-soft)] text-[var(--text-accent)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {item.id.includes('khatmah') ? (
                  <Trophy className="h-5 w-5" />
                ) : item.id.includes('streak') ? (
                  <Flame className="h-5 w-5" />
                ) : item.id.includes('pages') ? (
                  <BookOpen className="h-5 w-5" />
                ) : (
                  <Award className="h-5 w-5" />
                )}
              </div>
              <p className="text-xs font-extrabold text-[var(--text-primary)]">{item.title}</p>
              <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{item.subtitle}</p>
              <p className="mt-1.5 text-[10px] font-bold text-[var(--text-accent)] tabular-nums">
                {item.progressText}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Two-column bottom: Points Audit Log + My Groups */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Points Log (Collapsible Dropdown: Last 3 by default) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">سجل النقاط</h2>
            {state.pointsLog.length > 0 && (
              <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                {state.pointsLog.length.toLocaleString('ar-EG')} عمليات
              </span>
            )}
          </div>
          {state.pointsLog.length === 0 ? (
            <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
              سيظهر سجل نقاطك هنا بمجرد إتمام أول صفحة أو ورد يومي لك.
            </div>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div
                className={`divide-y divide-[var(--border-divider)] ${
                  pointsLogExpanded ? 'max-h-[420px] overflow-y-auto' : ''
                }`}
              >
                {(pointsLogExpanded ? state.pointsLog : state.pointsLog.slice(0, 3)).map(
                  (entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-gold-soft)] text-[var(--text-gold-bright)]">
                          <Sparkles className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-extrabold text-[var(--text-primary)]">
                            {entry.title}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {entry.dateLabel}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-[var(--text-accent)] tabular-nums">
                        +{entry.pointsDelta.toLocaleString('ar-EG')}
                      </span>
                    </div>
                  )
                )}
              </div>

              {state.pointsLog.length > 3 && (
                <button
                  type="button"
                  aria-expanded={pointsLogExpanded}
                  onClick={() => setPointsLogExpanded((v) => !v)}
                  className="flex w-full min-h-[44px] items-center justify-center gap-1.5 border-t border-[var(--border-divider)] bg-[var(--bg-subtle)] px-4 py-2.5 text-xs font-extrabold text-[var(--text-accent)] transition hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <span>
                    {pointsLogExpanded
                      ? 'إخفاء السجل الإضافي (عرض آخر ٣ فقط)'
                      : `عرض المزيد (${(state.pointsLog.length - 3).toLocaleString('ar-EG')} عمليات أخرى)`}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${
                      pointsLogExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              )}
            </div>
          )}
        </section>

        {/* My Groups */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">مجموعاتي</h2>
            <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
              {state.groups.length.toLocaleString('ar-EG')} مجموعات
            </span>
          </div>
          {state.groups.length === 0 ? (
            <button
              type="button"
              onClick={() => onNavigateTab('groups')}
              className="flex w-full items-center justify-between rounded-3xl border border-dashed border-[var(--border-accent)] bg-[var(--bg-surface)] px-5 py-6 text-right hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                لم تنضم إلى أي مجموعة بعد — اضغط لإنشاء أو الانضمام
              </span>
              <ChevronLeft className="h-4 w-4 text-[var(--text-accent)]" />
            </button>
          ) : (
            <div className="space-y-2.5">
              {state.groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => onNavigateTab('groups')}
                  className="flex w-full min-h-[60px] items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-right transition hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${group.accent}22` }}
                    >
                      {renderGroupIcon(group.icon, group.accent)}
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[var(--text-primary)]">
                        {group.name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {group.members.length.toLocaleString('ar-EG')} أعضاء ·{' '}
                        {group.dailyPages.toLocaleString('ar-EG')} صفحات يوميًا
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="h-5 w-5 text-[var(--text-secondary)]" />
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Quote Card */}
      <div className="rounded-3xl bg-[var(--hero-deep)] p-6 text-center text-white">
        <p className="text-base font-bold text-[var(--gold-cta)]">
          «أحب الأعمال إلى الله أدومها وإن قل»
        </p>
        <p className="mt-1.5 text-xs text-[var(--hero-muted)]">— متفق عليه</p>
      </div>

      {/* Edit Profile Modal */}
      {showEditProfile && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => !savingProfile && setShowEditProfile(false)}
        >
          <form
            onSubmit={handleSaveProfile}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                تعديل الملف الشخصي
              </h2>
              <button
                type="button"
                onClick={() => setShowEditProfile(false)}
                aria-label="إغلاق"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                الاسم الظاهر
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                لون الشعار الشخصي
              </label>
              <div className="mt-2 flex items-center gap-3">
                {AVATAR_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setEditColor(col)}
                    className={`h-10 w-10 rounded-2xl border-2 transition cursor-pointer ${
                      editColor === col ? 'border-[var(--accent)] scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: col }}
                    aria-label={`اختيار لون ${col}`}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full min-h-[48px] rounded-2xl bg-[var(--accent)] py-3 text-sm font-extrabold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
            >
              {savingProfile ? 'جارٍ الحفظ...' : 'حفظ التعديلات'}
            </button>
          </form>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => {
            setThemeDropdownOpen(false);
            setShowSettings(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
                الإعدادات والمظهر
              </h2>
              <button
                type="button"
                onClick={() => {
                  setThemeDropdownOpen(false);
                  setShowSettings(false);
                }}
                aria-label="إغلاق"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Theme Dropdown Selector (Closed by default) */}
              <div className="relative rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
                <div className="flex items-center gap-2 mb-2">
                  <Palette className="h-4 w-4 text-[var(--text-accent)]" />
                  <p className="text-xs font-extrabold text-[var(--text-primary)]">
                    مظهر التطبيق والمصحف (الثيم)
                  </p>
                </div>

                <button
                  type="button"
                  aria-expanded={themeDropdownOpen}
                  aria-haspopup="listbox"
                  onClick={() => setThemeDropdownOpen((v) => !v)}
                  className="flex w-full min-h-[46px] items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-right transition hover:border-[var(--border-accent)] cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-black/15"
                      style={{ backgroundColor: activeThemeOption.canvas }}
                    >
                      {activeThemeOption.isDark ? (
                        <Moon className="h-3.5 w-3.5 text-[var(--text-gold-bright)]" />
                      ) : (
                        <Sun className="h-3.5 w-3.5 text-[var(--text-accent)]" />
                      )}
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-[var(--text-primary)]">
                        {activeThemeOption.name}
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)]">
                        {activeThemeOption.subtitle}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform ${
                      themeDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {themeDropdownOpen && (
                  <div
                    role="listbox"
                    aria-label="اختيار الثيم"
                    className="mt-2 divide-y divide-[var(--border-divider)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg"
                  >
                    {THEME_OPTIONS.map((opt) => {
                      const active = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setTheme(opt.id);
                            setThemeDropdownOpen(false);
                          }}
                          className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-right transition cursor-pointer ${
                            active
                              ? 'bg-[var(--bg-accent-soft)]'
                              : 'hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div
                              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-black/15"
                              style={{ backgroundColor: opt.canvas }}
                            >
                              <span
                                className="h-3.5 w-3.5 rounded-sm"
                                style={{
                                  backgroundColor: opt.surface,
                                  border: `1.5px solid ${opt.accent}`,
                                }}
                              />
                            </div>
                            <div>
                              <p className="text-xs font-extrabold text-[var(--text-primary)]">
                                {opt.name}
                              </p>
                              <p className="text-[10px] text-[var(--text-secondary)]">
                                {opt.subtitle}
                              </p>
                            </div>
                          </div>
                          {active && (
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
                <div>
                  <p className="text-xs font-extrabold text-[var(--text-primary)]">
                    عدد صفحات الورد اليومي
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">الهدف الشخصي اليومي</p>
                </div>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={state.profile.dailyTargetPages}
                  onChange={(e) =>
                    void updateProfile({
                      dailyTargetPages: Math.max(1, Math.min(20, Number(e.target.value) || 4)),
                    })
                  }
                  className="min-h-[40px] w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-center text-sm font-bold text-[var(--text-primary)] tabular-nums"
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
                <div>
                  <p className="text-xs font-extrabold text-[var(--text-primary)]">
                    موعد التذكير اليومي
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">وقت تنبيه الورد المعتاد</p>
                </div>
                <input
                  type="time"
                  value={state.profile.reminderTime}
                  onChange={(e) => void updateProfile({ reminderTime: e.target.value })}
                  className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-bold text-[var(--text-primary)] tabular-nums"
                />
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
                <p className="text-xs font-extrabold text-[var(--text-primary)]">
                  القارئ المعتمد للتلاوة
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  يُحفظ اختيارك لتشغيل السور من الصفحة الحالية
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {RECITERS.map((r) => {
                    const active = reciter === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setReciter(r.id)}
                        className={`min-h-[40px] rounded-xl border px-3 text-xs font-extrabold transition cursor-pointer ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        {r.shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="flex w-full min-h-[46px] items-center justify-center rounded-2xl border border-[var(--border-danger)] bg-[var(--bg-danger-soft)] text-xs font-extrabold text-[var(--text-danger)] hover:bg-[var(--bg-danger-hover)] cursor-pointer"
                >
                  تصفير نقاطي والبدء من الصفحة ١
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={async () => {
                      setResetting(true);
                      try {
                        await resetAllProgress();
                        setConfirmReset(false);
                        setShowSettings(false);
                        setFeedback('تم تصفير التقدّم وإعادة الموضع إلى الصفحة ١.');
                      } finally {
                        setResetting(false);
                      }
                    }}
                    className="flex-1 min-h-[44px] rounded-xl bg-[var(--danger)] text-xs font-extrabold text-white hover:bg-[var(--danger-hover)] disabled:opacity-60 cursor-pointer"
                  >
                    {resetting ? 'جارٍ التصفير...' : 'تأكيد التصفير'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => void signOutUser()}
                className="flex w-full min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-extrabold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                <span>تسجيل الخروج من الحساب</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
