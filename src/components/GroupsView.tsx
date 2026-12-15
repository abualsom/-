import {
  BookOpen,
  Briefcase,
  Check,
  Copy,
  Home,
  Link2,
  Loader2,
  MessageCircle,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  Reply,
  Send,
  Share2,
  Shield,
  Sunrise,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { useBackHandler } from '../lib/backNavigation';
import type { GroupIconKey, GroupMessage, QuranGroup } from '../types/app';

const GROUP_ICON_OPTIONS: Array<{ key: GroupIconKey; label: string; accent: string }> = [
  { key: 'users', label: 'أصدقاء', accent: '#0F6B58' },
  { key: 'home', label: 'عائلة', accent: '#B87927' },
  { key: 'briefcase', label: 'عمل', accent: '#53758B' },
  { key: 'book', label: 'ختمة', accent: '#0F6B58' },
  { key: 'sunrise', label: 'الفجر', accent: '#B87927' },
];

function renderGroupIcon(icon: GroupIconKey, color: string, size = 'h-5 w-5') {
  const props = { className: size, style: { color } };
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

export function GroupsView() {
  const {
    firebaseUser,
    state,
    createGroup,
    joinGroupByCode,
    leaveGroup,
    updateGroupSettings,
    removeGroupMember,
    sendGroupMessage,
    deleteGroupMessage,
  } = useAppState();

  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [modalTab, setModalTab] = useState<'chat' | 'members'>('chat');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create form
  const [newName, setNewName] = useState('');
  const [newDailyPages, setNewDailyPages] = useState(4);
  const [newReminder, setNewReminder] = useState('بعد المغرب');
  const [newDuration, setNewDuration] = useState(30);
  const [newIconIdx, setNewIconIdx] = useState(0);
  const [creating, setCreating] = useState(false);

  // Admin Edit Group form (exclusively visible & actionable by ownerId === uid)
  const [editingGroup, setEditingGroup] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDailyPages, setEditDailyPages] = useState(4);
  const [editReminder, setEditReminder] = useState('بعد المغرب');
  const [editDuration, setEditDuration] = useState(30);
  const [editIconIdx, setEditIconIdx] = useState(0);
  const [savingGroup, setSavingGroup] = useState(false);
  const [removingUid, setRemovingUid] = useState<string | null>(null);

  // Join form
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // Leave / Chat states
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState<string | null>(null);
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  const selectedGroup: QuranGroup | undefined = state.groups.find(
    (g) => g.id === selectedGroupId
  );

  const isSelectedGroupAdmin = Boolean(
    selectedGroup && firebaseUser?.uid && selectedGroup.ownerId === firebaseUser.uid
  );

  useBackHandler(
    showCreate,
    () => {
      if (!creating) setShowCreate(false);
    },
    30
  );

  useBackHandler(
    showJoin,
    () => {
      if (!joining) setShowJoin(false);
    },
    30
  );

  useBackHandler(
    Boolean(selectedGroup),
    () => {
      setSelectedGroupId(null);
      setEditingGroup(false);
      setReplyingTo(null);
      setConfirmDeleteMsgId(null);
    },
    30
  );

  useBackHandler(
    editingGroup,
    () => {
      if (!savingGroup) setEditingGroup(false);
    },
    35
  );

  useEffect(() => {
    if (selectedGroup && modalTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selectedGroup, selectedGroup?.messages?.length, modalTab]);

  const openGroupModal = (groupId: string, tab: 'chat' | 'members' = 'chat') => {
    setModalTab(tab);
    setEditingGroup(false);
    setReplyingTo(null);
    setConfirmDeleteMsgId(null);
    setSelectedGroupId(groupId);
  };

  const openAdminEditForm = (grp: QuranGroup) => {
    if (grp.ownerId !== firebaseUser?.uid) return;
    setEditName(grp.name);
    setEditDailyPages(grp.dailyPages);
    setEditReminder(grp.reminderTimeLabel);
    setEditDuration(grp.durationDays);
    const idx = GROUP_ICON_OPTIONS.findIndex((o) => o.key === grp.icon);
    setEditIconIdx(idx >= 0 ? idx : 0);
    setEditingGroup(true);
  };

  const showToastMessage = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    try {
      const iconOpt = GROUP_ICON_OPTIONS[newIconIdx] ?? GROUP_ICON_OPTIONS[0];
      const created = await createGroup({
        name: newName,
        dailyPages: newDailyPages,
        reminderTimeLabel: newReminder.trim() || 'بعد المغرب',
        durationDays: newDuration,
        icon: iconOpt.key,
        accent: iconOpt.accent,
      });
      setNewName('');
      setShowCreate(false);
      openGroupModal(created.id, 'members');
      showToastMessage(`تم إنشاء «${created.name}» · رمز الدعوة: ${created.inviteCode}`);
    } catch {
      showToastMessage('تعذر إنشاء المجموعة حاليًا. حاول مرة أخرى.');
    } finally {
      setCreating(false);
    }
  };

  const handleSaveAdminEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !isSelectedGroupAdmin || !editName.trim() || savingGroup) return;
    setSavingGroup(true);
    try {
      const iconOpt = GROUP_ICON_OPTIONS[editIconIdx] ?? GROUP_ICON_OPTIONS[0];
      await updateGroupSettings(selectedGroup.id, {
        name: editName.trim(),
        dailyPages: editDailyPages,
        reminderTimeLabel: editReminder.trim() || 'بعد المغرب',
        durationDays: editDuration,
        icon: iconOpt.key,
        accent: iconOpt.accent,
      });
      setEditingGroup(false);
      showToastMessage('تم حفظ تعديلات المجموعة بنجاح.');
    } catch {
      showToastMessage('تعذر تعديل بيانات المجموعة. تأكد من الصلاحية والاتصال.');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleJoinSubmit = async (codeToUse: string) => {
    if (joining) return;
    setJoining(true);
    setJoinError(null);
    try {
      const res = await joinGroupByCode(codeToUse);
      if (!res.ok) {
        setJoinError(res.message);
        return;
      }
      setInviteCodeInput('');
      setShowJoin(false);
      if (res.group) {
        openGroupModal(res.group.id, 'chat');
      }
      showToastMessage(res.message);
    } catch {
      setJoinError('تعذر الانضمام الآن. تأكد من اتصالك بالإنترنت ثم حاول مجددًا.');
    } finally {
      setJoining(false);
    }
  };

  const getInviteUrl = (code: string) => {
    if (typeof window === 'undefined') return code;
    return `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
  };

  const handleCopyInvite = async (group: QuranGroup, withLink = false) => {
    const inviteUrl = getInviteUrl(group.inviteCode);
    const text = withLink
      ? `انضم معي في تحدي «${group.name}» على تطبيق نتحدى بقرآننا:\n${inviteUrl}\nأو استخدم رمز الدعوة: ${group.inviteCode}`
      : group.inviteCode;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore if clipboard permission is blocked
    }
    setCopiedId(group.id);
    showToastMessage(
      withLink
        ? `تم نسخ رابط الدعوة لمجموعة «${group.name}»`
        : `تم نسخ رمز الدعوة: ${group.inviteCode}`
    );
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleShareInvite = async (group: QuranGroup) => {
    const inviteUrl = getInviteUrl(group.inviteCode);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `دعوة إلى مجموعة «${group.name}»`,
          text: `انضم معي في تحدي القراءة على تطبيق نتحدى بقرآننا · رمز الدعوة: ${group.inviteCode}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to copy if share sheet dismissed
      }
    }
    await handleCopyInvite(group, true);
  };

  const startReply = (msg: GroupMessage) => {
    const isMine = msg.uid === firebaseUser?.uid;
    setReplyingTo({
      id: msg.id,
      senderName: isMine ? 'أنت' : msg.senderName,
      text: msg.text,
    });
    setConfirmDeleteMsgId(null);
    window.setTimeout(() => chatInputRef.current?.focus(), 40);
  };

  const handleDeleteMsg = async (groupId: string, msgId: string) => {
    if (deletingMsgId) return;
    setDeletingMsgId(msgId);
    try {
      await deleteGroupMessage(groupId, msgId);
      setConfirmDeleteMsgId(null);
      if (replyingTo?.id === msgId) setReplyingTo(null);
    } catch {
      showToastMessage('تعذر حذف الرسالة. تأكد من الصلاحية وحاول مجددًا.');
    } finally {
      setDeletingMsgId(null);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">معًا نثبت أكثر</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)]">مجموعاتك</h1>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          aria-label="إنشاء مجموعة جديدة"
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] shadow-md transition hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          <Plus className="h-5 w-5" />
        </button>
      </div>

      {toast && (
        <div className="rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-4 py-3 text-sm font-bold text-[var(--text-accent-strong)]">
          {toast}
        </div>
      )}

      {/* Invite Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-[var(--hero-deep)] p-5 text-white">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--hero-bg)] text-[var(--gold-cta)]">
            <UserPlus className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-extrabold">ابدأ تحديًا جديدًا مع أصحابك</h2>
            <p className="mt-0.5 text-xs text-[var(--hero-muted)]">
              أنشئ مجموعة وشارك رمز الدعوة أو الرابط ليتابع الجميع إنجازهم لحظيًا
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setJoinError(null);
              setShowJoin(true);
            }}
            className="min-h-[42px] rounded-xl border border-[var(--hero-track)] bg-transparent px-4 py-2 text-xs font-bold text-white hover:bg-[var(--hero-bg)] cursor-pointer"
          >
            انضمام برمز
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="min-h-[42px] rounded-xl bg-[var(--gold-cta)] px-5 py-2 text-xs font-extrabold text-[var(--gold-cta-fg)] hover:bg-[var(--gold-cta-hover)] cursor-pointer"
          >
            إنشاء مجموعة
          </button>
        </div>
      </div>

      {/* Active Challenges */}
      <section className="space-y-3.5">
        <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
          التحديات النشطة ({state.groups.length.toLocaleString('ar-EG')})
        </h2>

        {state.groups.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[var(--border-accent)] bg-[var(--bg-surface)] p-8 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
              <Users className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-extrabold text-[var(--text-primary)]">
              لا توجد مجموعات حالية في حسابك
            </h3>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
              أنشئ مجموعة تحدٍ جديدة وأرسل رمزها لأصدقائك أو عائلتك، أو أدخل رمز دعوة وصلك منهم.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="min-h-[44px] rounded-2xl bg-[var(--accent)] px-5 text-xs font-extrabold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                إنشاء أول مجموعة
              </button>
              <button
                type="button"
                onClick={() => {
                  setJoinError(null);
                  setShowJoin(true);
                }}
                className="min-h-[44px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 text-xs font-extrabold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                لديّ رمز دعوة
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.groups.map((group) => {
              const doneCount = group.members.filter((m) => m.completedToday).length;
              const progress = Math.round((doneCount / Math.max(1, group.members.length)) * 100);
              const isAdmin = group.ownerId === firebaseUser?.uid;

              return (
                <div
                  key={group.id}
                  className="flex flex-col justify-between rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition hover:border-[var(--border-accent)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => openGroupModal(group.id, 'chat')}
                        className="flex flex-1 items-center gap-3 text-right cursor-pointer"
                      >
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                          style={{ backgroundColor: `${group.accent}22` }}
                        >
                          {renderGroupIcon(group.icon, group.accent)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-base font-extrabold text-[var(--text-primary)]">{group.name}</h3>
                            {isAdmin && (
                              <span
                                title="أنت مشرف هذه المجموعة"
                                className="inline-flex items-center gap-0.5 rounded-md bg-[var(--bg-accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--text-accent)]"
                              >
                                <Shield className="h-2.5 w-2.5" />
                                <span>مشرف</span>
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                            {group.members.length.toLocaleString('ar-EG')} أعضاء · متبقٍ{' '}
                            {group.daysRemaining.toLocaleString('ar-EG')} يومًا
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => openGroupModal(group.id, 'members')}
                        aria-label={`تفاصيل ${group.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <MoreHorizontal className="h-5 w-5" />
                      </button>
                    </div>

                    {/* Program metadata grid */}
                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--bg-subtle)] p-3 text-center">
                      <div>
                        <p className="text-[11px] text-[var(--text-secondary)]">البرنامج</p>
                        <p className="mt-0.5 text-xs font-extrabold text-[var(--text-primary)]">
                          {group.dailyPages.toLocaleString('ar-EG')} صفحات/يوم
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[var(--text-secondary)]">وقت الورد</p>
                        <p className="mt-0.5 text-xs font-extrabold text-[var(--text-primary)]">
                          {group.reminderTimeLabel}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[var(--text-secondary)]">رمز الدعوة</p>
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(group, false)}
                          className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold text-[var(--text-accent)] hover:underline cursor-pointer"
                        >
                          <span>{group.inviteCode}</span>
                          {copiedId === group.id ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Progress + Members Footer */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[var(--text-primary)]">إنجاز المجموعة اليوم</span>
                      <span className="font-extrabold text-[var(--text-accent)] tabular-nums">
                        {progress.toLocaleString('ar-EG')}٪
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--bg-track)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${progress}%`, backgroundColor: group.accent }}
                      />
                    </div>

                    <div className="mt-4 flex items-center justify-between">
                      <div className="flex items-center -space-x-2 space-x-reverse">
                        {group.members.slice(0, 4).map((m) => (
                          <span
                            key={m.id}
                            title={m.name}
                            className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] text-[11px] font-extrabold text-[var(--avatar-ink)]"
                            style={{ backgroundColor: m.color }}
                          >
                            {m.avatar}
                          </span>
                        ))}
                        {group.members.length > 4 && (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-hover)] text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
                            +{(group.members.length - 4).toLocaleString('ar-EG')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openGroupModal(group.id, 'chat')}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--bg-accent-soft)] px-3 text-xs font-extrabold text-[var(--text-accent)] hover:bg-[var(--bg-accent-soft-hover)] cursor-pointer"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>
                            المحادثة
                            {(group.messages?.length ?? 0) > 0
                              ? ` (${(group.messages?.length ?? 0).toLocaleString('ar-EG')})`
                              : ''}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openGroupModal(group.id, 'members')}
                          className="min-h-[36px] rounded-xl px-2.5 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          الأعضاء ({doneCount.toLocaleString('ar-EG')}/{group.members.length.toLocaleString('ar-EG')})
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Join Row */}
      <button
        type="button"
        onClick={() => {
          setJoinError(null);
          setShowJoin(true);
        }}
        className="flex w-full min-h-[64px] items-center gap-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-right transition hover:bg-[var(--bg-hover)] cursor-pointer"
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
          <Link2 className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <p className="text-sm font-extrabold text-[var(--text-primary)]">لديك رمز دعوة من صديق؟</p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">أدخل الرمز للانضمام الفوري إلى المجموعة</p>
        </div>
        <span className="text-xs font-extrabold text-[var(--text-accent)]">انضمام</span>
      </button>

      {/* Create Group Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => !creating && setShowCreate(false)}
        >
          <form
            onSubmit={handleCreateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">إنشاء مجموعة تحدٍ جديدة</h2>
              <button
                type="button"
                disabled={creating}
                onClick={() => setShowCreate(false)}
                aria-label="إغلاق"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-primary)]">اسم المجموعة</label>
              <input
                type="text"
                required
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثال: رفقة الفجر"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-[var(--text-primary)]">الصفحات يوميًا</label>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="إنقاص عدد الصفحات"
                    disabled={newDailyPages <= 1}
                    onClick={() => setNewDailyPages((p) => Math.max(1, p - 1))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={newDailyPages}
                    onChange={(e) =>
                      setNewDailyPages(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-center text-sm font-extrabold text-[var(--text-primary)] tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label="زيادة عدد الصفحات"
                    disabled={newDailyPages >= 20}
                    onClick={() => setNewDailyPages((p) => Math.min(20, p + 1))}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--text-primary)]">مدة التحدي (أيام)</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={newDuration}
                  onChange={(e) =>
                    setNewDuration(Math.max(1, Math.min(365, Number(e.target.value) || 30)))
                  }
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)] tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-primary)]">موعد الورد اليومي</label>
              <input
                type="text"
                maxLength={40}
                value={newReminder}
                onChange={(e) => setNewReminder(e.target.value)}
                placeholder="مثال: بعد الفجر، 21:00"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[var(--text-primary)]">أيقونة المجموعة</label>
              <div className="mt-2 flex items-center gap-2">
                {GROUP_ICON_OPTIONS.map((opt, idx) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setNewIconIdx(idx)}
                    className={`flex flex-1 flex-col items-center gap-1 rounded-xl border py-2.5 text-[11px] font-bold transition cursor-pointer ${
                      newIconIdx === idx
                        ? 'border-[var(--accent)] bg-[var(--bg-accent-soft)] text-[var(--text-accent-strong)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {renderGroupIcon(opt.key, opt.accent, 'h-4 w-4')}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3 text-sm font-extrabold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جارٍ إنشاء المجموعة...</span>
                </>
              ) : (
                <span>إنشاء المجموعة وتوليد رمز الدعوة</span>
              )}
            </button>
          </form>
        </div>
      )}

      {/* Join Group Modal */}
      {showJoin && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => !joining && setShowJoin(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[var(--text-primary)]">الانضمام برمز دعوة</h2>
              <button
                type="button"
                disabled={joining}
                onClick={() => setShowJoin(false)}
                aria-label="إغلاق"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleJoinSubmit(inviteCodeInput);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-bold text-[var(--text-primary)]">رمز الدعوة</label>
                <input
                  type="text"
                  dir="ltr"
                  value={inviteCodeInput}
                  onChange={(e) => {
                    setInviteCodeInput(e.target.value);
                    setJoinError(null);
                  }}
                  placeholder="QRN-XXXXXX"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-center text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]"
                />
                <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                  اطلب رمز الدعوة أو رابط المجموعة من صديقك الذي أنشأها.
                </p>
              </div>
              {joinError && <p className="text-xs font-bold text-[var(--text-danger)]">{joinError}</p>}
              <button
                type="submit"
                disabled={joining}
                className="flex w-full min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3 text-sm font-extrabold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
              >
                {joining ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جارٍ التحقق من الرمز...</span>
                  </>
                ) : (
                  <span>انضمام الآن</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Group Details Modal */}
      {selectedGroup && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => {
            setSelectedGroupId(null);
            setEditingGroup(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${selectedGroup.accent}22` }}
                >
                  {renderGroupIcon(selectedGroup.icon, selectedGroup.accent)}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-[var(--text-primary)]">{selectedGroup.name}</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {selectedGroup.dailyPages.toLocaleString('ar-EG')} صفحات يوميًا · رمز{' '}
                    {selectedGroup.inviteCode}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {isSelectedGroupAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setModalTab('members');
                      if (editingGroup) {
                        setEditingGroup(false);
                      } else {
                        openAdminEditForm(selectedGroup);
                      }
                    }}
                    aria-label="تعديل معلومات المجموعة"
                    title="تعديل معلومات المجموعة (المشرف)"
                    className={`flex h-10 items-center gap-1 rounded-xl border px-3 text-xs font-extrabold transition cursor-pointer ${
                      editingGroup
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : 'border-[var(--border-accent)] bg-[var(--bg-accent-soft)] text-[var(--text-accent)] hover:bg-[var(--bg-accent-soft-hover)]'
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>تعديل</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGroupId(null);
                    setEditingGroup(false);
                  }}
                  aria-label="إغلاق"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Tab Switcher: Chat vs Members */}
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-5 py-2.5">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingGroup(false);
                    setModalTab('chat');
                  }}
                  className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    modalTab === 'chat'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-accent)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>
                    المحادثة ({(selectedGroup.messages?.length ?? 0).toLocaleString('ar-EG')})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('members')}
                  className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                    modalTab === 'members'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-accent)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    الأعضاء والإعدادات ({selectedGroup.members.length.toLocaleString('ar-EG')})
                  </span>
                </button>
              </div>
            </div>

            {modalTab === 'chat' ? (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {!selectedGroup.messages || selectedGroup.messages.length === 0 ? (
                    <div className="flex min-h-[220px] flex-col items-center justify-center text-center text-[var(--text-secondary)]">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-accent-soft)] text-[var(--text-accent)]">
                        <MessageCircle className="h-6 w-6" />
                      </div>
                      <p className="mt-3 text-sm font-extrabold text-[var(--text-primary)]">
                        ابدأ المحادثة مع أعضاء «{selectedGroup.name}»
                      </p>
                      <p className="mt-1 max-w-xs text-xs leading-relaxed">
                        أرسل السلام أو ذكّر أصحابك بموعد الورد اليومي، وستظهر الرسائل للجميع فورًا.
                      </p>
                    </div>
                  ) : (
                    selectedGroup.messages.map((msg) => {
                      const isMine = msg.uid === firebaseUser?.uid;
                      const canDelete = isMine || isSelectedGroupAdmin;
                      const confirmingDelete = confirmDeleteMsgId === msg.id;

                      return (
                        <div
                          key={msg.id}
                          className={`flex items-end gap-2 ${
                            isMine ? 'flex-row' : 'flex-row-reverse'
                          }`}
                        >
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold text-[var(--avatar-ink)]"
                            style={{ backgroundColor: msg.senderColor }}
                          >
                            {msg.senderAvatar}
                          </span>
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                              isMine
                                ? 'rounded-br-sm bg-[var(--accent)] text-[var(--accent-fg)]'
                                : 'rounded-bl-sm border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                            }`}
                          >
                            <div className="mb-1 flex items-center justify-between gap-3 text-[10px] opacity-80">
                              <span className="font-extrabold">
                                {isMine ? 'أنت' : msg.senderName}
                              </span>
                              <span>{msg.timeLabel}</span>
                            </div>

                            {msg.replyToText && (
                              <div
                                className={`mb-1.5 rounded-xl border-r-2 px-2.5 py-1.5 text-[11px] ${
                                  isMine
                                    ? 'border-white/75 bg-black/15 text-white/95'
                                    : 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                                }`}
                              >
                                <p className="font-extrabold">{msg.replyToSender ?? 'عضو'}</p>
                                <p className="truncate opacity-90">{msg.replyToText}</p>
                              </div>
                            )}

                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>

                            {/* Message Actions: Reply & Delete */}
                            <div
                              className={`mt-1.5 flex items-center justify-end gap-2 pt-1 text-[10px] ${
                                isMine
                                  ? 'border-t border-white/15 text-white/85'
                                  : 'border-t border-[var(--border-divider)] text-[var(--text-secondary)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => startReply(msg)}
                                aria-label="الرد على هذه الرسالة"
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold hover:bg-black/10 cursor-pointer"
                              >
                                <Reply className="h-3 w-3" />
                                <span>رد</span>
                              </button>

                              {canDelete && (
                                confirmingDelete ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={deletingMsgId === msg.id}
                                      onClick={() => void handleDeleteMsg(selectedGroup.id, msg.id)}
                                      className="rounded-md bg-[var(--danger)] px-2 py-0.5 font-extrabold text-white hover:bg-[var(--danger-hover)] cursor-pointer"
                                    >
                                      {deletingMsgId === msg.id ? '...' : 'تأكيد الحذف'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMsgId(null)}
                                      className="rounded-md px-1.5 py-0.5 font-bold hover:bg-black/10 cursor-pointer"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMsgId(msg.id)}
                                    aria-label="حذف هذه الرسالة"
                                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold hover:bg-black/10 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>حذف</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Reply Preview Banner */}
                {replyingTo && (
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-4 py-2 text-xs">
                    <div className="min-w-0 flex-1 border-r-2 border-[var(--accent)] pr-2.5">
                      <p className="font-extrabold text-[var(--text-accent)]">
                        الرد على {replyingTo.senderName}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {replyingTo.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      aria-label="إلغاء الرد"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!chatInput.trim() || sendingMsg) return;
                    const text = chatInput;
                    const replySnap = replyingTo ?? undefined;
                    setChatInput('');
                    setReplyingTo(null);
                    setSendingMsg(true);
                    try {
                      await sendGroupMessage(selectedGroup.id, text, replySnap);
                    } catch {
                      setChatInput(text);
                      if (replySnap) setReplyingTo(replySnap);
                      showToastMessage('تعذر إرسال الرسالة حاليًا. حاول مرة أخرى.');
                    } finally {
                      setSendingMsg(false);
                    }
                  }}
                  className="flex items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
                >
                  <input
                    ref={chatInputRef}
                    type="text"
                    maxLength={500}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={
                      replyingTo
                        ? `اكتب ردك على ${replyingTo.senderName}...`
                        : 'اكتب رسالة لأصحابك في المجموعة...'
                    }
                    className="min-h-[44px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-sm text-[var(--text-primary)]"
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || sendingMsg}
                    aria-label="إرسال الرسالة"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] transition hover:bg-[var(--accent-hover)] disabled:opacity-45 cursor-pointer"
                  >
                    {sendingMsg ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                {/* Admin-only Group Info & Settings Editor */}
                {isSelectedGroupAdmin && editingGroup ? (
                  <form
                    onSubmit={handleSaveAdminEdit}
                    className="space-y-3 rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-subtle)] p-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-accent)]">
                        <Shield className="h-4 w-4" />
                        <span>تعديل بيانات وإعدادات المجموعة (المشرف)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingGroup(false)}
                        className="text-xs font-bold text-[var(--text-secondary)] hover:underline cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-primary)]">
                        اسم المجموعة
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-bold text-[var(--text-primary)]">
                          الصفحات يوميًا
                        </label>
                        <div className="mt-1 flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={editDailyPages <= 1}
                            onClick={() => setEditDailyPages((p) => Math.max(1, p - 1))}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={editDailyPages}
                            onChange={(e) =>
                              setEditDailyPages(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                            }
                            className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-center text-xs font-extrabold text-[var(--text-primary)] tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={editDailyPages >= 20}
                            onClick={() => setEditDailyPages((p) => Math.min(20, p + 1))}
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[var(--text-primary)]">
                          مدة التحدي (أيام)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={editDuration}
                          onChange={(e) =>
                            setEditDuration(Math.max(1, Math.min(365, Number(e.target.value) || 30)))
                          }
                          className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-primary)]">
                        موعد الورد اليومي
                      </label>
                      <input
                        type="text"
                        maxLength={40}
                        value={editReminder}
                        onChange={(e) => setEditReminder(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-primary)]">
                        أيقونة المجموعة
                      </label>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        {GROUP_ICON_OPTIONS.map((opt, idx) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setEditIconIdx(idx)}
                            className={`flex flex-1 flex-col items-center gap-1 rounded-xl border py-2 text-[10px] font-bold transition cursor-pointer ${
                              editIconIdx === idx
                                ? 'border-[var(--accent)] bg-[var(--bg-accent-soft)] text-[var(--text-accent-strong)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {renderGroupIcon(opt.key, opt.accent, 'h-3.5 w-3.5')}
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingGroup}
                      className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[var(--accent)] text-xs font-extrabold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
                    >
                      {savingGroup ? 'جارٍ حفظ التعديلات...' : 'حفظ معلومات المجموعة'}
                    </button>
                  </form>
                ) : (
                  <>
                    {/* Invite & Share Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-subtle)] p-3.5">
                      <div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">دعوة الأصدقاء</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          شارك رمز {selectedGroup.inviteCode} أو رابط الدعوة المباشر
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyInvite(selectedGroup, true)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-accent)] hover:bg-[var(--bg-accent-soft)] cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>نسخ الرابط</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleShareInvite(selectedGroup)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] cursor-pointer"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          <span>مشاركة</span>
                        </button>
                      </div>
                    </div>

                    {/* Group Summary & Admin Edit Entry */}
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] p-3.5">
                      <div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">إعدادات المجموعة</p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                          {selectedGroup.dailyPages.toLocaleString('ar-EG')} صفحات يوميًا ·{' '}
                          {selectedGroup.reminderTimeLabel} · متبقٍ{' '}
                          {selectedGroup.daysRemaining.toLocaleString('ar-EG')} يومًا
                        </p>
                      </div>
                      {isSelectedGroupAdmin && (
                        <button
                          type="button"
                          onClick={() => openAdminEditForm(selectedGroup)}
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] px-3 text-xs font-extrabold text-[var(--text-accent)] hover:bg-[var(--bg-accent-soft-hover)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>تعديل المجموعة</span>
                        </button>
                      )}
                    </div>
                  </>
                )}

                {/* Members Roster */}
                <div>
                  <h3 className="mb-2.5 text-sm font-extrabold text-[var(--text-primary)]">
                    الأعضاء ({selectedGroup.members.length.toLocaleString('ar-EG')})
                  </h3>
                  <div className="space-y-2">
                    {[...selectedGroup.members]
                      .sort((a, b) => b.points - a.points)
                      .map((member) => {
                        const isMemberOwner = member.id === selectedGroup.ownerId;
                        return (
                          <div
                            key={member.id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className="flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold text-[var(--avatar-ink)]"
                                style={{ backgroundColor: member.color }}
                              >
                                {member.avatar}
                              </span>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-extrabold text-[var(--text-primary)]">
                                    {member.name} {member.isCurrentUser ? '(أنت)' : ''}
                                  </p>
                                  {isMemberOwner && (
                                    <span className="rounded-md bg-[var(--bg-accent-soft)] px-1.5 py-0.5 text-[9px] font-extrabold text-[var(--text-accent)]">
                                      مشرف
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                                  {member.points.toLocaleString('ar-EG')} نقطة ·{' '}
                                  {member.completedToday ? 'أتم ورد اليوم' : 'في انتظار الورد'}
                                </p>
                              </div>
                            </div>

                            {isSelectedGroupAdmin && !member.isCurrentUser && (
                              <button
                                type="button"
                                disabled={removingUid === member.id}
                                onClick={async () => {
                                  setRemovingUid(member.id);
                                  try {
                                    await removeGroupMember(selectedGroup.id, member.id);
                                    showToastMessage(`تمت إزالة ${member.name} من المجموعة.`);
                                  } catch {
                                    showToastMessage('تعذر إزالة العضو الآن.');
                                  } finally {
                                    setRemovingUid(null);
                                  }
                                }}
                                aria-label={`إزالة ${member.name}`}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-danger)] bg-[var(--bg-danger-soft)] px-2.5 text-[11px] font-bold text-[var(--text-danger)] hover:bg-[var(--bg-danger-hover)] disabled:opacity-50 cursor-pointer"
                              >
                                <UserMinus className="h-3.5 w-3.5" />
                                <span>{removingUid === member.id ? '...' : 'إزالة'}</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* Leave Group */}
                <button
                  type="button"
                  disabled={leavingId === selectedGroup.id}
                  onClick={async () => {
                    const grp = selectedGroup;
                    setLeavingId(grp.id);
                    try {
                      await leaveGroup(grp.id);
                      setSelectedGroupId(null);
                      showToastMessage(`غادرت مجموعة «${grp.name}»`);
                    } finally {
                      setLeavingId(null);
                    }
                  }}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-[var(--border-danger)] bg-[var(--bg-danger-soft)] text-xs font-extrabold text-[var(--text-danger)] hover:bg-[var(--bg-danger-hover)] disabled:opacity-60 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>
                    {leavingId === selectedGroup.id ? 'جارٍ المغادرة...' : 'مغادرة المجموعة'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
