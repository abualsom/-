import { Crown, Flame, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { useAppState } from '../context/AppStateContext';

export function LeaderboardView() {
  const { state, globalLeaderboard, getGroupLeaderboard, myGlobalRank } = useAppState();
  const [scope, setScope] = useState<'global' | 'group'>('global');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(state.groups[0]?.id ?? '');

  const activeGroup = state.groups.find((g) => g.id === selectedGroupId) ?? state.groups[0];
  const entries =
    scope === 'global'
      ? globalLeaderboard
      : activeGroup
        ? getGroupLeaderboard(activeGroup.id)
        : [];

  const myEntry = entries.find((e) => e.isCurrentUser);
  const myRank = myEntry?.rank ?? myGlobalRank;
  const first = entries[0];
  const second = entries[1];
  const third = entries[2];

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">كل خطوة تُحسب</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">لوحة الصدارة</h1>
        </div>
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-gold-soft)] text-[var(--text-gold-bright)]">
          <Trophy className="h-6 w-6" />
        </div>
      </div>

      {/* Scope Switcher + Group Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 min-w-[240px] max-w-md rounded-2xl bg-[var(--bg-subtle)] p-1">
          <button
            type="button"
            onClick={() => setScope('global')}
            className={`flex-1 min-h-[40px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
              scope === 'global'
                ? 'bg-[var(--bg-surface)] text-[var(--text-accent)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            العامة
          </button>
          <button
            type="button"
            onClick={() => setScope('group')}
            className={`flex-1 min-h-[40px] rounded-xl text-xs font-extrabold transition cursor-pointer ${
              scope === 'group'
                ? 'bg-[var(--bg-surface)] text-[var(--text-accent)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            مجموعتي
          </button>
        </div>

        {scope === 'group' && state.groups.length > 0 && (
          <select
            value={activeGroup?.id ?? ''}
            onChange={(e) => setSelectedGroupId(e.target.value)}
            aria-label="اختيار المجموعة"
            className="min-h-[44px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-xs font-extrabold text-[var(--text-primary)]"
          >
            {state.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {scope === 'group' && !activeGroup ? (
        <div className="rounded-3xl border border-dashed border-[var(--border-accent)] bg-[var(--bg-surface)] p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[var(--text-primary)]">
            لم تنضم إلى أي مجموعة بعد
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            أنشئ مجموعة أو انضم برمز دعوة من تبويب «مجموعاتي» لتظهر لوحة صدارة أصحابك هنا.
          </p>
        </div>
      ) : (
        /* Desktop 2-column: Podium + My Rank & List */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Podium Card */}
          <div className="overflow-hidden rounded-3xl bg-[var(--hero-deep)] pt-5 text-white lg:col-span-5">
            <p className="text-center text-xs font-semibold text-[var(--hero-muted)]">
              {scope === 'global'
                ? 'ترتيب المتنافسين في نتحدى بقرآننا'
                : `تحدي ${activeGroup?.name ?? 'المجموعة'}`}
            </p>

            <div className="mt-6 flex min-h-[175px] items-end justify-center gap-3 px-4">
              {/* 2nd Place */}
              {second && (
                <div className="flex min-w-[84px] flex-col items-center">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-white text-lg font-extrabold text-[var(--avatar-ink)] bg-[var(--bg-accent-soft)]"
                  >
                    {second.avatar}
                  </div>
                  <p className="mt-2 max-w-[90px] truncate text-xs font-bold">{second.name}</p>
                  <p className="text-[11px] text-[var(--hero-muted)] tabular-nums">
                    {second.points.toLocaleString('ar-EG')}
                  </p>
                  <div className="mt-2.5 flex h-14 w-20 items-center justify-center rounded-t-2xl bg-[var(--podium-2-bg)] text-lg font-extrabold text-[var(--podium-fg)]">
                    ٢
                  </div>
                </div>
              )}

              {/* 1st Place */}
              {first && (
                <div className="relative flex min-w-[92px] flex-col items-center">
                  <Crown className="mb-1 h-5 w-5 text-[var(--gold-cta)]" />
                  <div
                    className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-white text-xl font-extrabold text-[var(--gold-cta-fg)] bg-[var(--gold-cta)]"
                  >
                    {first.avatar}
                  </div>
                  <p className="mt-2 max-w-[100px] truncate text-xs font-extrabold">{first.name}</p>
                  <p className="text-[11px] text-[var(--gold-cta)] tabular-nums">
                    {first.points.toLocaleString('ar-EG')}
                  </p>
                  <div className="mt-2.5 flex h-20 w-22 items-center justify-center rounded-t-2xl bg-[var(--podium-1-bg)] text-xl font-extrabold text-[var(--podium-fg)]">
                    ١
                  </div>
                </div>
              )}

              {/* 3rd Place */}
              {third && (
                <div className="flex min-w-[84px] flex-col items-center">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-white text-lg font-extrabold text-[var(--avatar-ink)] bg-[var(--bg-gold-soft)]"
                  >
                    {third.avatar}
                  </div>
                  <p className="mt-2 max-w-[90px] truncate text-xs font-bold">{third.name}</p>
                  <p className="text-[11px] text-[var(--hero-muted)] tabular-nums">
                    {third.points.toLocaleString('ar-EG')}
                  </p>
                  <div className="mt-2.5 flex h-10 w-20 items-center justify-center rounded-t-2xl bg-[var(--podium-3-bg)] text-base font-extrabold text-[var(--podium-fg)]">
                    ٣
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Your Rank + Full Ranking List */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center gap-3 rounded-2xl border border-[var(--border-gold)] bg-[var(--bg-gold-soft)] p-4">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-lg font-extrabold text-[var(--avatar-ink)]"
                style={{ backgroundColor: state.profile.avatarColor }}
              >
                {state.profile.name.trim().charAt(0) || 'ق'}
              </div>
              <div className="flex-1">
                <p className="text-sm font-extrabold text-[var(--text-primary)]">مركزك الحالي</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                  {state.streak.toLocaleString('ar-EG')} يومًا متتاليًا ·{' '}
                  {state.points.toLocaleString('ar-EG')} نقطة
                </p>
              </div>
              <span className="text-lg font-extrabold text-[var(--text-accent)] tabular-nums">
                #{myRank.toLocaleString('ar-EG')}
              </span>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between px-2 text-xs font-semibold text-[var(--text-secondary)]">
                <span>المتسابقون</span>
                <span>النقاط</span>
              </div>
              {entries.map((person) => (
                <div
                  key={person.id}
                  className={`flex items-center gap-3 rounded-2xl border p-3.5 transition ${
                    person.isCurrentUser
                      ? 'border-[var(--border-accent)] bg-[var(--bg-accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <span className="w-6 text-center text-xs font-extrabold text-[var(--text-secondary)] tabular-nums">
                    {person.rank.toLocaleString('ar-EG')}
                  </span>
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-[var(--avatar-ink)]"
                    style={{ backgroundColor: person.color }}
                  >
                    {person.avatar}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-[var(--text-primary)]">
                      {person.name} {person.isCurrentUser ? '(أنت)' : ''}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--text-secondary)] tabular-nums">
                      <Flame className="h-3.5 w-3.5 text-[var(--text-danger)]" />
                      <span>{person.streak.toLocaleString('ar-EG')} يوم متتالٍ</span>
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-[var(--text-accent)] tabular-nums">
                    {person.points.toLocaleString('ar-EG')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
