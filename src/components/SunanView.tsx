import {
  AlertCircle,
  Calendar,
  Check,
  Clock,
  History,
  Loader2,
  Moon,
  Sun,
  Sunrise,
  Sunset,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import type { SunnahId } from '../types/app';

interface SunnahItemDef {
  id: SunnahId;
  title: string;
  rakahsLabel: string;
  timingLabel: string;
}

interface PrayerSectionDef {
  key: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  name: string;
  summary: string;
  sunan: SunnahItemDef[];
}

const CONFIRMED_RAWATIB_SECTIONS: PrayerSectionDef[] = [
  {
    key: 'fajr',
    name: 'الفجر',
    summary: 'ركعتان قبل الفريضة',
    sunan: [
      {
        id: 'fajr_before',
        title: 'سنة الفجر القبلية',
        rakahsLabel: 'ركعتان',
        timingLabel: 'قبل صلاة الفجر',
      },
    ],
  },
  {
    key: 'dhuhr',
    name: 'الظهر',
    summary: 'أربع ركعات قبل الفريضة وركعتان بعدها',
    sunan: [
      {
        id: 'dhuhr_before',
        title: 'سنة الظهر القبلية',
        rakahsLabel: 'أربع ركعات',
        timingLabel: 'قبل صلاة الظهر',
      },
      {
        id: 'dhuhr_after',
        title: 'سنة الظهر البعدية',
        rakahsLabel: 'ركعتان',
        timingLabel: 'بعد صلاة الظهر',
      },
    ],
  },
  {
    key: 'asr',
    name: 'العصر',
    summary: 'لا توجد سنة راتبة مؤكدة',
    sunan: [],
  },
  {
    key: 'maghrib',
    name: 'المغرب',
    summary: 'ركعتان بعد الفريضة',
    sunan: [
      {
        id: 'maghrib_after',
        title: 'سنة المغرب البعدية',
        rakahsLabel: 'ركعتان',
        timingLabel: 'بعد صلاة المغرب',
      },
    ],
  },
  {
    key: 'isha',
    name: 'العشاء',
    summary: 'ركعتان بعد الفريضة',
    sunan: [
      {
        id: 'isha_after',
        title: 'سنة العشاء البعدية',
        rakahsLabel: 'ركعتان',
        timingLabel: 'بعد صلاة العشاء',
      },
    ],
  },
];

const ALL_CONFIRMED_SUNAN: Array<SunnahItemDef & { prayerName: string }> =
  CONFIRMED_RAWATIB_SECTIONS.flatMap((p) =>
    p.sunan.map((s) => ({ ...s, prayerName: p.name }))
  );

function renderPrayerIcon(key: PrayerSectionDef['key']) {
  const cls = 'h-5 w-5 text-[var(--text-accent)]';
  switch (key) {
    case 'fajr':
      return <Sunrise className={cls} />;
    case 'dhuhr':
    case 'asr':
      return <Sun className={cls} />;
    case 'maghrib':
      return <Sunset className={cls} />;
    case 'isha':
      return <Moon className={cls} />;
  }
}

function formatArabicDateFromKey(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  return new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}

export function SunanView() {
  const {
    state,
    currentDateKey,
    todaySunanCompleted,
    sunanHistory,
    markSunnahPrayed,
  } = useAppState();

  const [pendingId, setPendingId] = useState<SunnahId | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string>(state.groups[0]?.id ?? '');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const activeGroup = state.groups.find((g) => g.id === selectedGroupId) ?? state.groups[0];
  const otherMembers = activeGroup
    ? activeGroup.members.filter((m) => !m.isCurrentUser)
    : [];

  const handleMarkPrayed = async (sunnah: SunnahItemDef) => {
    if (pendingId || todaySunanCompleted.includes(sunnah.id)) return;
    setPendingId(sunnah.id);
    setStatusNotice(null);
    try {
      const res = await markSunnahPrayed(sunnah.id);
      if (res.recorded) {
        setStatusNotice(`تم تسجيل «${sunnah.title}» ليومك هذا. تقبل الله طاعتك.`);
      } else if (res.alreadyRecorded) {
        setStatusNotice(`تم تسجيل «${sunnah.title}» مسبقًا لهذا اليوم.`);
      }
    } catch {
      setStatusNotice('تعذر حفظ التسجيل حاليًا. تأكد من اتصالك وحاول مجددًا.');
    } finally {
      setPendingId(null);
    }
  };

  const completedCount = todaySunanCompleted.length;
  const totalCount = ALL_CONFIRMED_SUNAN.length; // 5 confirmed Sunan (12 rakahs)
  const pastDaysHistory = sunanHistory.filter((h) => h.dateKey !== currentDateKey);

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {formatArabicDateFromKey(currentDateKey)}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">
            المواظبة على السنن
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            السنن الرواتب المؤكدة المرتبطة بالصلوات الخمس (١٢ ركعة يوميًا)
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-4 py-2.5">
          <Calendar className="h-4 w-4 text-[var(--text-accent)]" />
          <div className="text-right">
            <p className="text-[11px] font-semibold text-[var(--text-secondary)]">إنجازك اليوم</p>
            <p className="text-sm font-extrabold text-[var(--text-accent)] tabular-nums">
              {completedCount.toLocaleString('ar-EG')} من {totalCount.toLocaleString('ar-EG')} سنن
            </p>
          </div>
        </div>
      </div>

      {statusNotice && (
        <div className="rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-4 py-3 text-xs font-bold text-[var(--text-accent-strong)]">
          {statusNotice}
        </div>
      )}

      {/* Five Prayers & Confirmed Sunan Rawatib */}
      <section className="space-y-3.5">
        {CONFIRMED_RAWATIB_SECTIONS.map((prayer) => (
          <div
            key={prayer.key}
            className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-accent-soft)]">
                  {renderPrayerIcon(prayer.key)}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                    صلاة {prayer.name}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">{prayer.summary}</p>
                </div>
              </div>
            </div>

            {prayer.sunan.length === 0 ? (
              <div className="mt-3.5 rounded-2xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]">
                لا توجد سنة راتبة مؤكدة لصلاة العصر.
              </div>
            ) : (
              <div className="mt-3.5 divide-y divide-[var(--border-divider)] rounded-2xl border border-[var(--border-divider)] bg-[var(--bg-subtle)]">
                {prayer.sunan.map((sunnah) => {
                  const isDoneToday = todaySunanCompleted.includes(sunnah.id);
                  const isSaving = pendingId === sunnah.id;
                  return (
                    <div
                      key={sunnah.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-[var(--text-primary)]">
                          {sunnah.title}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                          <span>{sunnah.rakahsLabel}</span>
                          <span aria-hidden="true">·</span>
                          <Clock className="h-3.5 w-3.5" />
                          <span>{sunnah.timingLabel}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isDoneToday || isSaving}
                        onClick={() => void handleMarkPrayed(sunnah)}
                        className={`inline-flex min-h-[44px] min-w-[116px] items-center justify-center gap-2 rounded-xl px-4 text-xs font-extrabold transition ${
                          isDoneToday
                            ? 'border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] text-[var(--text-accent)] cursor-default'
                            : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] active:scale-[0.98] cursor-pointer disabled:opacity-60'
                        }`}
                      >
                        {isSaving ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>جارٍ الحفظ...</span>
                          </>
                        ) : isDoneToday ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>تم التسجيل لليوم</span>
                          </>
                        ) : (
                          <span>صليت</span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </section>

      {/* Group Members Accountability Section (Strictly Group-Only & Non-Completion Only) */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              متابعة أعضاء المجموعة
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              تظهر هنا فقط حالات عدم أداء السنن المؤكدة لأصحابك داخل المجموعة دون إظهار من أداها ودون إرسال إشعارات
            </p>
          </div>

          {state.groups.length > 0 && (
            <select
              value={activeGroup?.id ?? ''}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              aria-label="اختيار المجموعة"
              className="min-h-[42px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-extrabold text-[var(--text-primary)]"
            >
              {state.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {!activeGroup ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-accent)] bg-[var(--bg-surface)] p-6 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
              <Users className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-extrabold text-[var(--text-primary)]">
              لست منضمًا إلى أي مجموعة حاليًا
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              المتابعة مقتصرة على أعضاء مجموعاتك فقط ولا تظهر للغرباء.
            </p>
          </div>
        ) : otherMembers.length === 0 ? (
          <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
            لا يوجد أعضاء آخرون في مجموعة «{activeGroup.name}» بعد. شارك رمز الدعوة من تبويب «مجموعاتي».
          </div>
        ) : (() => {
          const cards = otherMembers
            .map((member) => {
              const memberCompletedToday =
                member.sunanDate === currentDateKey ? (member.sunanCompleted ?? []) : [];
              // Strictly compute ONLY Sunan that this member has NOT prayed yet today!
              // Never show any badge or indicator for Sunan they HAVE prayed.
              const unprayedSunan = ALL_CONFIRMED_SUNAN.filter(
                (s) => !memberCompletedToday.includes(s.id)
              );

              if (unprayedSunan.length === 0) {
                return null;
              }

              return (
                <div
                  key={member.id}
                  className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                >
                  <div className="flex items-center gap-3 border-b border-[var(--border-divider)] pb-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-[var(--avatar-ink)]"
                      style={{ backgroundColor: member.color }}
                    >
                      {member.avatar}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-[var(--text-primary)]">
                        {member.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        حالة السنن المؤكدة لليوم
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2">
                    {unprayedSunan.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-gold)] bg-[var(--bg-gold-tint)] px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-[var(--text-primary)]">{s.title}</span>
                        <span className="inline-flex items-center gap-1 font-extrabold text-[var(--text-gold)]">
                          <AlertCircle className="h-3.5 w-3.5" />
                          <span>لم يصلِّها بعد</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
            .filter(Boolean);

          if (cards.length === 0) {
            return (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-secondary)]">
                لا توجد حالات عدم أداء للعرض حاليًا في هذه المجموعة.
              </div>
            );
          }

          return <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">{cards}</div>;
        })()}
      </section>

      {/* Personal Preserved History Across Previous Days */}
      {pastDaysHistory.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--text-accent)]" />
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              سجلك في الأيام السابقة
            </h2>
          </div>
          <div className="divide-y divide-[var(--border-divider)] rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {pastDaysHistory.slice(0, 7).map((entry) => (
              <div
                key={entry.dateKey}
                className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <span className="font-bold text-[var(--text-primary)]">
                  {formatArabicDateFromKey(entry.dateKey)}
                </span>
                <span className="font-extrabold text-[var(--text-accent)] tabular-nums">
                  {entry.completedIds.length.toLocaleString('ar-EG')} من{' '}
                  {totalCount.toLocaleString('ar-EG')} سنن
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
