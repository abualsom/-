import type { User } from 'firebase/auth';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  logFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  GroupIconKey,
  GroupMember,
  GroupMessage,
  NotificationItem,
  PlaybackRateOption,
  PointsLogEntry,
  QuranGroup,
  ReciterId,
  SunnahId,
  ThemeId,
  UserProfile,
} from '../types/app';

const AVATAR_PALETTE = ['#E5C888', '#B8D7C8', '#D8C4B2', '#C6D8E2', '#F1D4A7'];
const PENDING_INVITE_STORAGE_KEY = 'naqra_pending_invite';
const GLOBAL_THEME_STORAGE_KEY = 'naqra-theme';
const GLOBAL_RECITER_STORAGE_KEY = 'naqra-reciter';
const GLOBAL_SPEED_STORAGE_KEY = 'naqra-reciter-speed';
export const POINTS_PER_PAGE = 10;
export const DAILY_WIRD_POINTS = 50;
export const VALID_PLAYBACK_RATES: readonly PlaybackRateOption[] = [1, 1.25, 1.5, 1.75, 2];

export const VALID_SUNNAH_IDS: readonly SunnahId[] = [
  'fajr_before',
  'dhuhr_before',
  'dhuhr_after',
  'maghrib_after',
  'isha_after',
] as const;

const VALID_THEMES: readonly ThemeId[] = [
  'light',
  'emerald-night',
  'midnight-slate',
  'warm-charcoal',
];

const VALID_RECITERS: readonly ReciterId[] = ['basfar', 'luhaidan'];

function readStoredTheme(uid?: string | null): ThemeId {
  try {
    const keys = uid ? [`naqra-theme-${uid}`, GLOBAL_THEME_STORAGE_KEY] : [GLOBAL_THEME_STORAGE_KEY];
    for (const key of keys) {
      const val = localStorage.getItem(key) as ThemeId | null;
      if (val && VALID_THEMES.includes(val)) return val;
    }
  } catch {
    // Ignore storage issues
  }
  return 'light';
}

function persistTheme(theme: ThemeId, uid?: string | null) {
  try {
    localStorage.setItem(GLOBAL_THEME_STORAGE_KEY, theme);
    if (uid) {
      localStorage.setItem(`naqra-theme-${uid}`, theme);
    }
  } catch {
    // Ignore storage issues
  }
}

function readStoredReciter(uid?: string | null): ReciterId {
  try {
    const keys = uid
      ? [`naqra-reciter-${uid}`, GLOBAL_RECITER_STORAGE_KEY]
      : [GLOBAL_RECITER_STORAGE_KEY];
    for (const key of keys) {
      const val = localStorage.getItem(key) as ReciterId | null;
      if (val && VALID_RECITERS.includes(val)) return val;
    }
  } catch {
    // Ignore storage issues
  }
  return 'basfar';
}

function persistReciter(reciter: ReciterId, uid?: string | null) {
  try {
    localStorage.setItem(GLOBAL_RECITER_STORAGE_KEY, reciter);
    if (uid) {
      localStorage.setItem(`naqra-reciter-${uid}`, reciter);
    }
  } catch {
    // Ignore storage issues
  }
}

function readStoredPlaybackRate(uid?: string | null): PlaybackRateOption {
  try {
    const keys = uid
      ? [`naqra-reciter-speed-${uid}`, GLOBAL_SPEED_STORAGE_KEY]
      : [GLOBAL_SPEED_STORAGE_KEY];
    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const num = Number(raw) as PlaybackRateOption;
      if (VALID_PLAYBACK_RATES.includes(num)) return num;
    }
  } catch {
    // Ignore storage issues
  }
  return 1;
}

function persistPlaybackRate(rate: PlaybackRateOption, uid?: string | null) {
  try {
    localStorage.setItem(GLOBAL_SPEED_STORAGE_KEY, String(rate));
    if (uid) {
      localStorage.setItem(`naqra-reciter-speed-${uid}`, String(rate));
    }
  } catch {
    // Ignore storage issues
  }
}

function applyThemeToDom(theme: ThemeId) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (theme === 'light') {
    root.classList.remove('dark');
  } else {
    root.classList.add('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      theme === 'light'
        ? '#FFFDF8'
        : theme === 'emerald-night'
          ? '#0F1E1B'
          : theme === 'midnight-slate'
            ? '#0F192D'
            : '#1D1814'
    );
  }
}

/**
 * Computes a unified, server-offset-calibrated date key (YYYY-MM-DD in Asia/Riyadh UTC+3)
 * so all users in a group and Sunan daily resets follow one consistent date boundary.
 */
export function getUnifiedDateKey(serverOffsetMs = 0): string {
  const calibrated = new Date(Date.now() + serverOffsetMs);
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Riyadh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(calibrated);
  } catch {
    const y = calibrated.getUTCFullYear();
    const m = String(calibrated.getUTCMonth() + 1).padStart(2, '0');
    const d = String(calibrated.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}

export function getJuzFromPage(page: number): number {
  const juzStartPages = [
    1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
    201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
    402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
  ];
  for (let i = juzStartPages.length - 1; i >= 0; i--) {
    if (page >= juzStartPages[i]) return i + 1;
  }
  return 1;
}

function pickAvatarColor(uid: string): string {
  let sum = 0;
  for (let i = 0; i < uid.length; i++) sum += uid.charCodeAt(i);
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

function formatArabicMonthYear(date: Date): string {
  return new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' }).format(date);
}

function formatRelativeArabicTime(ms: number): string {
  if (!ms) return 'الآن';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `منذ ${diffMin.toLocaleString('ar-EG')} د`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `منذ ${diffHrs.toLocaleString('ar-EG')} س`;
  const diffDays = Math.floor(diffHrs / 24);
  return `منذ ${diffDays.toLocaleString('ar-EG')} ي`;
}

function computeDaysRemaining(createdAtMs: number, durationDays: number): number {
  if (!createdAtMs) return durationDays;
  const elapsedDays = Math.max(0, Math.floor((Date.now() - createdAtMs) / (1000 * 60 * 60 * 24)));
  return Math.max(0, durationDays - elapsedDays);
}

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${rand}`;
}

function makeInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `QRN-${suffix}`;
}

function getLocalNotifPref(uid: string): boolean {
  try {
    return localStorage.getItem(`naqra-browser-notif-${uid}`) === '1';
  } catch {
    return false;
  }
}

function setLocalNotifPref(uid: string, enabled: boolean) {
  try {
    localStorage.setItem(`naqra-browser-notif-${uid}`, enabled ? '1' : '0');
  } catch {
    // Ignore storage issues
  }
}

function getReadNotifIds(uid: string): string[] {
  try {
    const raw = localStorage.getItem(`naqra-read-notifs-${uid}`);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveReadNotifIds(uid: string, ids: string[]) {
  try {
    localStorage.setItem(`naqra-read-notifs-${uid}`, JSON.stringify(ids.slice(-60)));
  } catch {
    // Ignore storage issues
  }
}

function getDismissedNotifIds(uid: string): string[] {
  try {
    const raw = localStorage.getItem(`naqra-dismissed-notifs-${uid}`);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveDismissedNotifIds(uid: string, ids: string[]) {
  try {
    localStorage.setItem(`naqra-dismissed-notifs-${uid}`, JSON.stringify(ids.slice(-80)));
  } catch {
    // Ignore storage issues
  }
}

interface PendingPageReward {
  page: number;
  dateKey: string;
  logId: string;
  title: string;
  nextPage: number;
}

function getPendingPageRewards(uid: string): PendingPageReward[] {
  try {
    const raw = localStorage.getItem(`naqra-pending-page-rewards-${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is PendingPageReward =>
        x &&
        typeof x.page === 'number' &&
        typeof x.dateKey === 'string' &&
        typeof x.logId === 'string' &&
        typeof x.title === 'string' &&
        typeof x.nextPage === 'number'
    );
  } catch {
    return [];
  }
}

function savePendingPageRewards(uid: string, items: PendingPageReward[]) {
  try {
    if (items.length === 0) {
      localStorage.removeItem(`naqra-pending-page-rewards-${uid}`);
    } else {
      localStorage.setItem(`naqra-pending-page-rewards-${uid}`, JSON.stringify(items.slice(0, 200)));
    }
  } catch {
    // Ignore storage issues
  }
}

export interface StoredState {
  profile: UserProfile;
  points: number;
  pagesRead: number;
  streak: number;
  lastReadPage: number;
  lastActiveDate: string;
  todayPagesVisited: number[];
  todayRewardedPages: number[];
  khatmahPages: number[];
  khatmahCount: number;
  dailyDone: boolean;
  pointsAwardedToday: boolean;
  groups: QuranGroup[];
  notifications: NotificationItem[];
  pointsLog: PointsLogEntry[];
}

const EMPTY_STATE: StoredState = {
  profile: {
    name: 'قارئ القرآن',
    email: null,
    avatarColor: '#E5C888',
    memberSince: formatArabicMonthYear(new Date()),
    dailyTargetPages: 4,
    reminderTime: '18:30',
    quranFontSize: 24,
    browserNotificationsEnabled: false,
  },
  points: 0,
  pagesRead: 0,
  streak: 0,
  lastReadPage: 1,
  lastActiveDate: getUnifiedDateKey(0),
  todayPagesVisited: [],
  todayRewardedPages: [],
  khatmahPages: [],
  khatmahCount: 0,
  dailyDone: false,
  pointsAwardedToday: false,
  groups: [],
  notifications: [],
  pointsLog: [],
};

export interface RankedPerson {
  id: string;
  rank: number;
  name: string;
  avatar: string;
  color: string;
  points: number;
  streak: number;
  completedToday: boolean;
  isCurrentUser?: boolean;
}

export interface AchievementItem {
  id: string;
  title: string;
  subtitle: string;
  unlocked: boolean;
  progressText: string;
}

export interface SunanHistoryEntry {
  dateKey: string;
  completedIds: SunnahId[];
}

interface FirestoreUserDoc {
  uid: string;
  name: string;
  email?: string;
  avatarColor: string;
  memberSince: string;
  dailyTargetPages: number;
  reminderTime: string;
  quranFontSize: number;
  points: number;
  pagesRead: number;
  streak: number;
  lastReadPage: number;
  lastActiveDate: string;
  todayPagesVisited: number[];
  todayRewardedPages?: number[];
  khatmahPages?: number[];
  khatmahCount?: number;
  dismissedNotifIds?: string[];
  dailyDone: boolean;
  pointsAwardedToday: boolean;
}

interface FirestorePublicProfileDoc {
  uid: string;
  displayName: string;
  avatarLetter: string;
  avatarColor: string;
  points: number;
  pagesRead: number;
  streak: number;
  dailyDone: boolean;
}

interface FirestoreGroupDoc {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  dailyPages: number;
  reminderTimeLabel: string;
  durationDays: number;
  accent: string;
  icon: GroupIconKey;
  createdAt?: Timestamp | null;
}

interface FirestoreGroupMemberDoc {
  uid: string;
  displayName: string;
  avatarLetter: string;
  avatarColor: string;
  points: number;
  streak: number;
  completedToday: boolean;
  lastCompletedDate: string;
  sunanDate?: string;
  sunanCompleted?: string[];
}

function sanitizeUniquePages(val: unknown): number[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<number>();
  const out: number[] = [];
  for (const n of val) {
    if (typeof n === 'number' && Number.isFinite(n)) {
      const p = Math.floor(n);
      if (p >= 1 && p <= 604 && !seen.has(p)) {
        seen.add(p);
        out.push(p);
      }
    }
  }
  return out.slice(0, 604);
}

function normalizeUserDoc(
  raw: Partial<FirestoreUserDoc> | null | undefined,
  user: User,
  fallbackDateKey: string
): FirestoreUserDoc {
  const uid = typeof raw?.uid === 'string' && raw.uid ? raw.uid : user.uid;
  const cleanName = (
    (typeof raw?.name === 'string' && raw.name.trim()) ||
    user.displayName?.trim() ||
    user.email?.split('@')[0] ||
    'قارئ القرآن'
  ).slice(0, 80);

  const validNumber = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(min, Math.min(max, val))
      : fallback;

  const validNumList = (val: unknown) =>
    Array.isArray(val)
      ? val.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 604)
      : [];

  const validStrList = (val: unknown) =>
    Array.isArray(val)
      ? val.filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 80).slice(-80)
      : [];

  return {
    uid,
    name: cleanName,
    email: typeof raw?.email === 'string' ? raw.email : user.email ?? undefined,
    avatarColor:
      typeof raw?.avatarColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(raw.avatarColor)
        ? raw.avatarColor
        : pickAvatarColor(uid),
    memberSince:
      typeof raw?.memberSince === 'string' && raw.memberSince.trim()
        ? raw.memberSince
        : formatArabicMonthYear(new Date()),
    dailyTargetPages: validNumber(raw?.dailyTargetPages, 4, 1, 20),
    reminderTime:
      typeof raw?.reminderTime === 'string' && raw.reminderTime.trim() ? raw.reminderTime : '18:30',
    quranFontSize: validNumber(raw?.quranFontSize, 24, 12, 48),
    points: validNumber(raw?.points, 0, 0, 10000000),
    pagesRead: validNumber(raw?.pagesRead, 0, 0, 1000000),
    streak: validNumber(raw?.streak, 0, 0, 100000),
    lastReadPage: validNumber(raw?.lastReadPage, 1, 1, 604),
    lastActiveDate:
      typeof raw?.lastActiveDate === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw.lastActiveDate)
        ? raw.lastActiveDate
        : fallbackDateKey,
    todayPagesVisited: validNumList(raw?.todayPagesVisited),
    todayRewardedPages: validNumList(raw?.todayRewardedPages),
    khatmahPages: sanitizeUniquePages(raw?.khatmahPages),
    khatmahCount: validNumber(raw?.khatmahCount, 0, 0, 10000),
    dismissedNotifIds: validStrList(raw?.dismissedNotifIds),
    dailyDone: Boolean(raw?.dailyDone),
    pointsAwardedToday: Boolean(raw?.pointsAwardedToday),
  };
}

interface AppStateContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  accountReady: boolean;
  pendingInviteCode: string | null;
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  reciter: ReciterId;
  setReciter: (reciter: ReciterId) => void;
  playbackRate: PlaybackRateOption;
  setPlaybackRate: (rate: PlaybackRateOption) => void;
  currentDateKey: string;
  todaySunanCompleted: SunnahId[];
  sunanHistory: SunanHistoryEntry[];
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  state: StoredState;
  globalLeaderboard: RankedPerson[];
  myGlobalRank: number;
  pointsToNextRank: number;
  nextRankPersonName: string | null;
  unreadNotificationsCount: number;
  achievements: AchievementItem[];
  getGroupLeaderboard: (groupId: string) => RankedPerson[];
  visitReadingPage: (page: number, options?: { recordRead?: boolean }) => void;
  completeReadingPage: (pageNumber: number) => Promise<{
    awarded: boolean;
    alreadyCompleted: boolean;
    pointsEarned: number;
    newPoints: number;
    nextPage: number;
    khatmahCompletedNow?: boolean;
    newKhatmahCount?: number;
  }>;
  completeDailyReading: () => Promise<{
    awarded: boolean;
    alreadyCompleted: boolean;
    insufficientPages?: boolean;
    completedPages?: number;
    requiredPages?: number;
    pointsEarned: number;
  }>;
  markSunnahPrayed: (sunnahId: SunnahId) => Promise<{ recorded: boolean; alreadyRecorded: boolean }>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  createGroup: (input: {
    name: string;
    dailyPages: number;
    reminderTimeLabel: string;
    durationDays: number;
    icon: GroupIconKey;
    accent: string;
  }) => Promise<QuranGroup>;
  joinGroupByCode: (rawCode: string) => Promise<{ ok: boolean; message: string; group?: QuranGroup }>;
  leaveGroup: (groupId: string) => Promise<void>;
  updateGroupReminder: (groupId: string, reminderTimeLabel: string) => Promise<void>;
  updateGroupSettings: (
    groupId: string,
    patch: {
      name: string;
      dailyPages: number;
      reminderTimeLabel: string;
      durationDays: number;
      icon: GroupIconKey;
      accent: string;
    }
  ) => Promise<void>;
  removeGroupMember: (groupId: string, memberUid: string) => Promise<void>;
  sendGroupMessage: (
    groupId: string,
    text: string,
    replyTo?: { id: string; senderName: string; text: string }
  ) => Promise<void>;
  deleteGroupMessage: (groupId: string, messageId: string) => Promise<void>;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  deleteNotification: (id: string) => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  resetAllProgress: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

function readInitialInviteCode(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('invite')?.trim().toUpperCase();
    if (fromUrl && /^[A-Z0-9-]+$/.test(fromUrl)) {
      sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, fromUrl);
      return fromUrl;
    }
    const stored = sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY)?.trim().toUpperCase();
    return stored && /^[A-Z0-9-]+$/.test(stored) ? stored : null;
  } catch {
    return null;
  }
}

function getStoredDailyDoneDate(uid: string): string | null {
  try {
    const val = localStorage.getItem(`naqra-daily-done-${uid}`);
    return val && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(val) ? val : null;
  } catch {
    return null;
  }
}

function setStoredDailyDoneDate(uid: string, dateKey: string | null) {
  try {
    if (!dateKey) {
      localStorage.removeItem(`naqra-daily-done-${uid}`);
    } else {
      localStorage.setItem(`naqra-daily-done-${uid}`, dateKey);
    }
  } catch {
    // Ignore storage issues
  }
}

function sanitizeSunnahList(raw: unknown): SunnahId[] {
  if (!Array.isArray(raw)) return [];
  const validSet = new Set<string>(VALID_SUNNAH_IDS);
  const out: SunnahId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && validSet.has(item) && !out.includes(item as SunnahId)) {
      out.push(item as SunnahId);
    }
  }
  return out;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(readInitialInviteCode);

  const [theme, setThemeState] = useState<ThemeId>(() => {
    const initial = readStoredTheme(null);
    applyThemeToDom(initial);
    return initial;
  });

  const [reciter, setReciterState] = useState<ReciterId>(() => readStoredReciter(null));
  const [playbackRate, setPlaybackRateState] = useState<PlaybackRateOption>(() =>
    readStoredPlaybackRate(null)
  );

  const serverOffsetRef = useRef(0);
  const [currentDateKey, setCurrentDateKey] = useState<string>(() => getUnifiedDateKey(0));

  const [userDoc, setUserDoc] = useState<FirestoreUserDoc | null>(null);
  const userDocRef = useRef<FirestoreUserDoc | null>(null);
  userDocRef.current = userDoc;

  const [browserNotificationsEnabled, setBrowserNotificationsEnabled] = useState(false);
  const [pointsLog, setPointsLog] = useState<PointsLogEntry[]>([]);
  const [todaySunanCompleted, setTodaySunanCompleted] = useState<SunnahId[]>([]);
  const [sunanHistory, setSunanHistory] = useState<SunanHistoryEntry[]>([]);
  const [publicProfiles, setPublicProfiles] = useState<FirestorePublicProfileDoc[]>([]);
  const [joinedGroupIds, setJoinedGroupIds] = useState<string[]>([]);
  const [groupDocsMap, setGroupDocsMap] = useState<Record<string, FirestoreGroupDoc>>({});
  const [groupMembersMap, setGroupMembersMap] = useState<Record<string, GroupMember[]>>({});
  const [groupMessagesMap, setGroupMessagesMap] = useState<Record<string, GroupMessage[]>>({});
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const [dismissedNotifIds, setDismissedNotifIds] = useState<string[]>([]);

  const [pendingRewards, setPendingRewards] = useState<PendingPageReward[]>([]);
  const pendingRewardsRef = useRef<PendingPageReward[]>([]);
  const [optimisticVisited, setOptimisticVisited] = useState<{ dateKey: string; pages: number[] }>(
    () => ({ dateKey: getUnifiedDateKey(0), pages: [] })
  );
  const optimisticVisitedRef = useRef<{ dateKey: string; pages: number[] }>(optimisticVisited);
  optimisticVisitedRef.current = optimisticVisited;
  const [optimisticDailyDoneDate, setOptimisticDailyDoneDate] = useState<string | null>(null);

  const flushingRewardsRef = useRef(false);
  const needsAnotherFlushRef = useRef(false);
  const flushRetryTimerRef = useRef<number | null>(null);
  const visitWriteTimerRef = useRef<number | null>(null);
  const joinedGroupIdsRef = useRef<string[]>([]);
  joinedGroupIdsRef.current = joinedGroupIds;
  const currentDateKeyRef = useRef<string>(currentDateKey);
  currentDateKeyRef.current = currentDateKey;

  const lastVisitedWriteRef = useRef<{ page: number; count: number; dateKey: string } | null>(null);
  const autoJoinedInviteRef = useRef<string | null>(null);
  const inFlightDailyRef = useRef(false);
  const inFlightSunanRef = useRef<Set<string>>(new Set());

  const setTheme = useCallback(
    (nextTheme: ThemeId) => {
      setThemeState(nextTheme);
      applyThemeToDom(nextTheme);
      persistTheme(nextTheme, firebaseUser?.uid ?? null);
    },
    [firebaseUser?.uid]
  );

  const setReciter = useCallback(
    (nextReciter: ReciterId) => {
      setReciterState(nextReciter);
      persistReciter(nextReciter, firebaseUser?.uid ?? null);
    },
    [firebaseUser?.uid]
  );

  const setPlaybackRate = useCallback(
    (nextRate: PlaybackRateOption) => {
      const valid = VALID_PLAYBACK_RATES.includes(nextRate) ? nextRate : 1;
      setPlaybackRateState(valid);
      persistPlaybackRate(valid, firebaseUser?.uid ?? null);
    },
    [firebaseUser?.uid]
  );

  // Calibrate server time & detect live midnight rollover even while app stays open
  useEffect(() => {
    let active = true;
    const syncTime = async () => {
      try {
        const t0 = Date.now();
        const res = await fetch('/api/time', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { nowMs?: number };
        if (typeof data.nowMs === 'number' && Number.isFinite(data.nowMs)) {
          const t1 = Date.now();
          const estimatedNow = t0 + (t1 - t0) / 2;
          serverOffsetRef.current = data.nowMs - estimatedNow;
          if (active) {
            const nextKey = getUnifiedDateKey(serverOffsetRef.current);
            setCurrentDateKey((prev) => (prev === nextKey ? prev : nextKey));
          }
        }
      } catch {
        // Offline or unreachable — local clock fallback remains active
      }
    };

    void syncTime();

    const checkRollover = () => {
      const nextKey = getUnifiedDateKey(serverOffsetRef.current);
      setCurrentDateKey((prev) => (prev === nextKey ? prev : nextKey));
    };

    const intervalId = window.setInterval(checkRollover, 20000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkRollover();
        void syncTime();
      }
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Listen to Firebase Auth state (+ handle redirect fallback if any)
  useEffect(() => {
    void getRedirectResult(auth).catch((err) => {
      console.warn('Auth redirect check skipped:', err);
    });

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setAccountReady(false);
        setUserDoc(null);
        setPointsLog([]);
        setTodaySunanCompleted([]);
        setSunanHistory([]);
        setPublicProfiles([]);
        setJoinedGroupIds([]);
        setGroupDocsMap({});
        setGroupMembersMap({});
        setGroupMessagesMap({});
        setReadNotifIds([]);
        setDismissedNotifIds([]);
        pendingRewardsRef.current = [];
        setPendingRewards([]);
        const emptyOpt = { dateKey: currentDateKeyRef.current, pages: [] };
        optimisticVisitedRef.current = emptyOpt;
        setOptimisticVisited(emptyOpt);
        setOptimisticDailyDoneDate(null);
        if (visitWriteTimerRef.current) {
          window.clearTimeout(visitWriteTimerRef.current);
          visitWriteTimerRef.current = null;
        }
        if (flushRetryTimerRef.current) {
          window.clearTimeout(flushRetryTimerRef.current);
          flushRetryTimerRef.current = null;
        }
        lastVisitedWriteRef.current = null;
        autoJoinedInviteRef.current = null;
      } else {
        const userTheme = readStoredTheme(user.uid);
        setThemeState(userTheme);
        applyThemeToDom(userTheme);
        setReciterState(readStoredReciter(user.uid));
        setPlaybackRateState(readStoredPlaybackRate(user.uid));
        setBrowserNotificationsEnabled(getLocalNotifPref(user.uid));
        setReadNotifIds(getReadNotifIds(user.uid));
        setDismissedNotifIds(getDismissedNotifIds(user.uid));
        setOptimisticDailyDoneDate(getStoredDailyDoneDate(user.uid));
        const restoredRewards = getPendingPageRewards(user.uid);
        pendingRewardsRef.current = restoredRewards;
        setPendingRewards(restoredRewards);
        const freshOpt = { dateKey: currentDateKeyRef.current, pages: [] };
        optimisticVisitedRef.current = freshOpt;
        setOptimisticVisited(freshOpt);

        // Hydrate immediately from device cache so Android never gets stuck on "جارٍ المزامنة"
        try {
          const cachedRaw = localStorage.getItem(`naqra-cached-user-${user.uid}`);
          if (cachedRaw) {
            const parsed = normalizeUserDoc(
              JSON.parse(cachedRaw) as Partial<FirestoreUserDoc>,
              user,
              getUnifiedDateKey(serverOffsetRef.current)
            );
            setUserDoc(parsed);
            if (Array.isArray(parsed.dismissedNotifIds) && parsed.dismissedNotifIds.length > 0) {
              setDismissedNotifIds((prev) =>
                Array.from(new Set([...prev, ...parsed.dismissedNotifIds!])).slice(-80)
              );
            }
            setAccountReady(true);
          }
        } catch {
          // Ignore malformed local cache
        }
      }
    });
    return () => unsub();
  }, []);

  // Ensure brand-new users get a fresh account + handle daily rollover safely (never fatal)
  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    const uid = firebaseUser.uid;
    const userRef = doc(db, 'users', uid);
    const pubRef = doc(db, 'publicProfiles', uid);
    const today = currentDateKey;

    (async () => {
      // Do NOT lock the UI behind "جارٍ المزامنة" if cached user state is already hydrated
      if (!userDocRef.current || userDocRef.current.uid !== uid) {
        setAccountReady(false);
      }

      try {
        const snap = await Promise.race([
          getDoc(userRef),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('offline-sync-timeout')), 8000)
          ),
        ]);
        if (cancelled) return;

        if (!snap.exists()) {
          const cleanName = (
            firebaseUser.displayName?.trim() ||
            firebaseUser.email?.split('@')[0] ||
            'قارئ القرآن'
          ).slice(0, 80);
          const avatarColor = pickAvatarColor(uid);
          const avatarLetter = cleanName.charAt(0) || 'ق';
          const memberSince = formatArabicMonthYear(new Date());

          const newUserPayload: Record<string, unknown> = {
            uid,
            name: cleanName,
            avatarColor,
            memberSince,
            dailyTargetPages: 4,
            reminderTime: '18:30',
            quranFontSize: 24,
            points: 0,
            pagesRead: 0,
            streak: 0,
            lastReadPage: 1,
            lastActiveDate: today,
            todayPagesVisited: [],
            todayRewardedPages: [],
            khatmahPages: [],
            khatmahCount: 0,
            dismissedNotifIds: [],
            dailyDone: false,
            pointsAwardedToday: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (firebaseUser.email && firebaseUser.email.length <= 160) {
            newUserPayload.email = firebaseUser.email;
          }

          const batch = writeBatch(db);
          batch.set(userRef, newUserPayload);
          batch.set(pubRef, {
            uid,
            displayName: cleanName,
            avatarLetter,
            avatarColor,
            points: 0,
            pagesRead: 0,
            streak: 0,
            dailyDone: false,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } else {
          const normalized = normalizeUserDoc(
            snap.data() as Partial<FirestoreUserDoc>,
            firebaseUser,
            today
          );
          if (!userDocRef.current || userDocRef.current.uid !== uid) {
            setUserDoc(normalized);
          }
          try {
            localStorage.setItem(`naqra-cached-user-${uid}`, JSON.stringify(normalized));
          } catch {
            // Ignore cache errors
          }

          // Check publicProfiles existence safely so rollover never fails with NOT_FOUND
          let pubExists = true;
          try {
            const pubSnap = await getDoc(pubRef);
            pubExists = pubSnap.exists();
          } catch {
            pubExists = false;
          }

          if (!pubExists) {
            try {
              const avatarLetter = normalized.name.trim().charAt(0) || 'ق';
              await setDoc(pubRef, {
                uid,
                displayName: normalized.name,
                avatarLetter,
                avatarColor: normalized.avatarColor,
                points: normalized.points,
                pagesRead: normalized.pagesRead,
                streak: normalized.streak,
                dailyDone: normalized.lastActiveDate === today ? normalized.dailyDone : false,
                updatedAt: serverTimestamp(),
              });
            } catch (pubErr) {
              logFirestoreError(pubErr, OperationType.WRITE, `publicProfiles/${uid}`);
            }
          }

          if (normalized.lastActiveDate !== today) {
            try {
              const batch = writeBatch(db);
              batch.update(userRef, {
                uid,
                lastActiveDate: today,
                todayPagesVisited: [],
                todayRewardedPages: [],
                dailyDone: false,
                pointsAwardedToday: false,
                updatedAt: serverTimestamp(),
              });
              if (pubExists) {
                batch.update(pubRef, {
                  dailyDone: false,
                  updatedAt: serverTimestamp(),
                });
              }
              await batch.commit();
            } catch (rollErr) {
              // Log rollover failure cleanly without crashing the whole UI on legacy docs or transient disconnects
              logFirestoreError(rollErr, OperationType.WRITE, `users/${uid}`);
            }
          }
        }
        if (!cancelled) {
          setAccountReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          logFirestoreError(err, OperationType.WRITE, `users/${uid}`);
          if (!userDocRef.current || userDocRef.current.uid !== uid) {
            try {
              const cachedRaw = localStorage.getItem(`naqra-cached-user-${uid}`);
              if (cachedRaw) {
                setUserDoc(
                  normalizeUserDoc(
                    JSON.parse(cachedRaw) as Partial<FirestoreUserDoc>,
                    firebaseUser,
                    today
                  )
                );
              } else {
                setUserDoc(normalizeUserDoc(null, firebaseUser, today));
              }
            } catch {
              setUserDoc(normalizeUserDoc(null, firebaseUser, today));
            }
          }
          setAccountReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, currentDateKey]);

  // Core user, pointsLog, sunanLogs, groupRefs, and publicProfiles listeners
  useEffect(() => {
    if (!firebaseUser || !accountReady) return;
    const uid = firebaseUser.uid;
    const today = currentDateKey;

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = normalizeUserDoc(
            snap.data() as Partial<FirestoreUserDoc>,
            firebaseUser,
            today
          );
          if (data.lastActiveDate === today && (data.dailyDone || data.pointsAwardedToday)) {
            setStoredDailyDoneDate(uid, today);
            setOptimisticDailyDoneDate(today);
          }
          setUserDoc(data);
          // Prune queued optimistic rewards that Firestore has already confirmed
          if (pendingRewardsRef.current.length > 0) {
            const rewardedSet = new Set(
              data.lastActiveDate === today ? (data.todayRewardedPages ?? []) : []
            );
            const remaining = pendingRewardsRef.current.filter(
              (item) => !(item.dateKey === data.lastActiveDate && rewardedSet.has(item.page))
            );
            if (remaining.length !== pendingRewardsRef.current.length) {
              pendingRewardsRef.current = remaining;
              setPendingRewards(remaining);
              savePendingPageRewards(uid, remaining);
            }
          }
          // Prune optimistic verified page visits once Firestore has confirmed them
          if (optimisticVisitedRef.current.pages.length > 0) {
            if (optimisticVisitedRef.current.dateKey !== today) {
              const cleared = { dateKey: today, pages: [] };
              optimisticVisitedRef.current = cleared;
              setOptimisticVisited(cleared);
            } else {
              const persistedVisitedSet = new Set(
                data.lastActiveDate === today ? (data.todayPagesVisited ?? []) : []
              );
              const unconfirmed = optimisticVisitedRef.current.pages.filter(
                (p) => !persistedVisitedSet.has(p)
              );
              if (unconfirmed.length !== optimisticVisitedRef.current.pages.length) {
                const pruned = { dateKey: today, pages: unconfirmed };
                optimisticVisitedRef.current = pruned;
                setOptimisticVisited(pruned);
              }
            }
          }
          if (Array.isArray(data.dismissedNotifIds)) {
            setDismissedNotifIds((prev) => {
              const merged = Array.from(new Set([...prev, ...data.dismissedNotifIds!])).slice(-80);
              saveDismissedNotifIds(uid, merged);
              return merged;
            });
          }
          try {
            localStorage.setItem(`naqra-cached-user-${uid}`, JSON.stringify(data));
          } catch {
            // Ignore cache errors
          }
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    const unsubPoints = onSnapshot(
      query(collection(db, 'users', uid, 'pointsLog'), limit(40)),
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data() as {
              title?: string;
              pointsDelta?: number;
              dateLabel?: string;
              createdAt?: Timestamp | null;
            };
            return {
              id: d.id,
              title: data.title ?? 'إنجاز قراءة',
              pointsDelta: typeof data.pointsDelta === 'number' ? data.pointsDelta : 0,
              dateLabel: data.dateLabel ?? 'اليوم',
              createdAtMs: data.createdAt?.toMillis?.() ?? 0,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs)
          .map(({ id, title, pointsDelta, dateLabel }) => ({
            id,
            title,
            pointsDelta,
            dateLabel,
          }));
        setPointsLog(rows);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, `users/${uid}/pointsLog`);
      }
    );

    // Subscribe to today's Sunan doc directly AND recent Sunan history (preserved across days!)
    const unsubSunanToday = onSnapshot(
      doc(db, 'users', uid, 'sunanLogs', today),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as { completedIds?: string[] };
          setTodaySunanCompleted(sanitizeSunnahList(d.completedIds));
        } else {
          setTodaySunanCompleted([]);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, `users/${uid}/sunanLogs/${today}`);
      }
    );

    const unsubSunanHistory = onSnapshot(
      query(collection(db, 'users', uid, 'sunanLogs'), limit(14)),
      (snap) => {
        const entries: SunanHistoryEntry[] = snap.docs
          .map((d) => {
            const data = d.data() as { dateKey?: string; completedIds?: string[] };
            return {
              dateKey: data.dateKey ?? d.id,
              completedIds: sanitizeSunnahList(data.completedIds),
            };
          })
          .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        setSunanHistory(entries);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, `users/${uid}/sunanLogs`);
      }
    );

    const unsubGroupRefs = onSnapshot(
      collection(db, 'users', uid, 'groupRefs'),
      (snap) => {
        setJoinedGroupIds(snap.docs.map((d) => d.id));
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, `users/${uid}/groupRefs`);
      }
    );

    const unsubLeaderboard = onSnapshot(
      query(collection(db, 'publicProfiles'), orderBy('points', 'desc'), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => {
          const data = d.data() as FirestorePublicProfileDoc;
          return {
            ...data,
            points: typeof data.points === 'number' ? data.points : 0,
            pagesRead: typeof data.pagesRead === 'number' ? data.pagesRead : 0,
            streak: typeof data.streak === 'number' ? data.streak : 0,
            dailyDone: Boolean(data.dailyDone),
          };
        });
        setPublicProfiles(list);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'publicProfiles');
      }
    );

    return () => {
      unsubUser();
      unsubPoints();
      unsubSunanToday();
      unsubSunanHistory();
      unsubGroupRefs();
      unsubLeaderboard();
    };
  }, [firebaseUser, accountReady, currentDateKey]);

  // Dynamic group listeners for every group in joinedGroupIds
  useEffect(() => {
    if (!firebaseUser || !accountReady) return;
    const uid = firebaseUser.uid;
    const today = currentDateKey;

    if (joinedGroupIds.length === 0) {
      setGroupDocsMap({});
      setGroupMembersMap({});
      setGroupMessagesMap({});
      return;
    }

    const activeIds = new Set(joinedGroupIds);
    setGroupDocsMap((prev) => {
      const next: Record<string, FirestoreGroupDoc> = {};
      for (const k of Object.keys(prev)) {
        if (activeIds.has(k)) next[k] = prev[k];
      }
      return next;
    });
    setGroupMembersMap((prev) => {
      const next: Record<string, GroupMember[]> = {};
      for (const k of Object.keys(prev)) {
        if (activeIds.has(k)) next[k] = prev[k];
      }
      return next;
    });
    setGroupMessagesMap((prev) => {
      const next: Record<string, GroupMessage[]> = {};
      for (const k of Object.keys(prev)) {
        if (activeIds.has(k)) next[k] = prev[k];
      }
      return next;
    });

    const unsubs: Array<() => void> = [];

    for (const groupId of joinedGroupIds) {
      const unsubGroup = onSnapshot(
        doc(db, 'groups', groupId),
        (snap) => {
          if (snap.exists()) {
            setGroupDocsMap((prev) => ({
              ...prev,
              [groupId]: snap.data() as FirestoreGroupDoc,
            }));
          }
        },
        (err) => {
          logFirestoreError(err, OperationType.GET, `groups/${groupId}`);
        }
      );

      const unsubMembers = onSnapshot(
        collection(db, 'groups', groupId, 'members'),
        (snap) => {
          const stillMember = snap.docs.some((d) => d.id === uid);
          if (!stillMember) {
            deleteDoc(doc(db, 'users', uid, 'groupRefs', groupId)).catch(() => undefined);
            return;
          }
          const members: GroupMember[] = snap.docs.map((d) => {
            const m = d.data() as FirestoreGroupMemberDoc;
            const hasTodaySunan = m.sunanDate === today;
            return {
              id: m.uid,
              name: m.displayName,
              avatar: m.avatarLetter,
              color: m.avatarColor,
              points: m.points,
              streak: m.streak,
              completedToday: m.completedToday && m.lastCompletedDate === today,
              sunanDate: hasTodaySunan ? m.sunanDate : today,
              sunanCompleted: hasTodaySunan ? sanitizeSunnahList(m.sunanCompleted) : [],
              isCurrentUser: m.uid === uid,
            };
          });
          setGroupMembersMap((prev) => ({ ...prev, [groupId]: members }));
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, `groups/${groupId}/members`);
        }
      );

      const unsubMessages = onSnapshot(
        query(collection(db, 'groups', groupId, 'messages'), orderBy('createdAt', 'desc'), limit(60)),
        (snap) => {
          const messages: GroupMessage[] = snap.docs
            .map((d) => {
              const m = d.data() as {
                uid: string;
                senderName: string;
                senderAvatar: string;
                senderColor: string;
                text: string;
                replyToId?: string;
                replyToSender?: string;
                replyToText?: string;
                createdAt?: Timestamp | null;
              };
              const createdAtMs = m.createdAt?.toMillis?.() ?? Date.now();
              return {
                id: d.id,
                uid: m.uid,
                senderName: m.senderName,
                senderAvatar: m.senderAvatar,
                senderColor: m.senderColor,
                text: m.text,
                replyToId: typeof m.replyToId === 'string' ? m.replyToId : undefined,
                replyToSender: typeof m.replyToSender === 'string' ? m.replyToSender : undefined,
                replyToText: typeof m.replyToText === 'string' ? m.replyToText : undefined,
                createdAtMs,
                timeLabel: formatRelativeArabicTime(createdAtMs),
              };
            })
            .sort((a, b) => a.createdAtMs - b.createdAtMs);
          setGroupMessagesMap((prev) => ({ ...prev, [groupId]: messages }));
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, `groups/${groupId}/messages`);
        }
      );

      unsubs.push(unsubGroup, unsubMembers, unsubMessages);
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [firebaseUser, accountReady, joinedGroupIds, currentDateKey]);

  const syncedGroups = useMemo<QuranGroup[]>(() => {
    return joinedGroupIds
      .map((gid) => {
        const g = groupDocsMap[gid];
        if (!g) return null;
        const createdAtMs = g.createdAt?.toMillis?.() ?? Date.now();
        return {
          id: g.id,
          name: g.name,
          inviteCode: g.inviteCode,
          ownerId: g.ownerId,
          dailyPages: g.dailyPages,
          reminderTimeLabel: g.reminderTimeLabel,
          durationDays: g.durationDays,
          daysRemaining: computeDaysRemaining(createdAtMs, g.durationDays),
          accent: g.accent,
          icon: g.icon,
          members: groupMembersMap[gid] ?? [],
          messages: groupMessagesMap[gid] ?? [],
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
  }, [joinedGroupIds, groupDocsMap, groupMembersMap, groupMessagesMap]);

  const isSameDay = userDoc?.lastActiveDate === currentDateKey;

  const notifications = useMemo<NotificationItem[]>(() => {
    const readSet = new Set(readNotifIds);
    const dismissedSet = new Set([
      ...dismissedNotifIds,
      ...(userDoc?.dismissedNotifIds ?? []),
    ]);
    const items: NotificationItem[] = [];
    const effectiveDailyDone =
      Boolean(userDoc && isSameDay && userDoc.dailyDone) ||
      optimisticDailyDoneDate === currentDateKey;

    if (userDoc && !effectiveDailyDone) {
      const id = `daily-${currentDateKey}`;
      if (!dismissedSet.has(id)) {
        items.push({
          id,
          type: 'reminder',
          title: 'موعد وردك اليومي',
          body: `خصص دقائق هادئة لقراءة ${userDoc.dailyTargetPages.toLocaleString('ar-EG')} صفحات من القرآن الكريم.`,
          timeLabel: 'اليوم',
          unread: !readSet.has(id),
        });
      }
    }

    return items.slice(0, 25);
  }, [userDoc, isSameDay, currentDateKey, optimisticDailyDoneDate, readNotifIds, dismissedNotifIds]);

  const derivedProgress = useMemo(() => {
    if (!userDoc) return null;
    const baseRewarded = isSameDay ? sanitizeUniquePages(userDoc.todayRewardedPages) : [];
    const baseVisited = isSameDay ? sanitizeUniquePages(userDoc.todayPagesVisited) : [];
    const optVisited =
      optimisticVisited.dateKey === currentDateKey ? optimisticVisited.pages : [];
    const existingLogIds = new Set(pointsLog.map((entry) => entry.id));

    const activePending = pendingRewards.filter((item) => {
      if (item.dateKey === userDoc.lastActiveDate && baseRewarded.includes(item.page)) {
        return false;
      }
      if (existingLogIds.has(item.logId)) {
        return false;
      }
      return true;
    });

    let points = userDoc.points;
    let pagesRead = userDoc.pagesRead;
    let lastReadPage = userDoc.lastReadPage;
    const rewardedToday = [...baseRewarded];
    const visitedToday = sanitizeUniquePages([...baseVisited, ...optVisited]);
    let khatmahPages = sanitizeUniquePages(userDoc.khatmahPages);
    let khatmahCount = userDoc.khatmahCount ?? 0;
    const pendingLogEntries: PointsLogEntry[] = [];

    for (const item of activePending) {
      points += POINTS_PER_PAGE;
      pagesRead += 1;
      lastReadPage = item.nextPage;
      if (item.dateKey === currentDateKey) {
        if (!rewardedToday.includes(item.page) && rewardedToday.length < 604) {
          rewardedToday.push(item.page);
        }
        if (!visitedToday.includes(item.page) && visitedToday.length < 604) {
          visitedToday.push(item.page);
        }
      }
      if (!khatmahPages.includes(item.page)) {
        khatmahPages = [...khatmahPages, item.page];
      }
      if (khatmahPages.length >= 604) {
        khatmahPages = [];
        khatmahCount += 1;
      }
      pendingLogEntries.push({
        id: item.logId,
        title: item.title,
        pointsDelta: POINTS_PER_PAGE,
        dateLabel: 'اليوم',
      });
    }

    return {
      points,
      pagesRead,
      lastReadPage,
      rewardedToday,
      visitedToday,
      khatmahPages,
      khatmahCount,
      mergedPointsLog:
        pendingLogEntries.length > 0
          ? [...pendingLogEntries.reverse(), ...pointsLog].slice(0, 40)
          : pointsLog,
    };
  }, [userDoc, isSameDay, pendingRewards, optimisticVisited, currentDateKey, pointsLog]);

  const effectiveGroups = useMemo<QuranGroup[]>(() => {
    if (!derivedProgress || !firebaseUser) return syncedGroups;
    const uid = firebaseUser.uid;
    return syncedGroups.map((g) => ({
      ...g,
      members: g.members.map((m) =>
        m.id === uid ? { ...m, points: Math.max(m.points, derivedProgress.points) } : m
      ),
    }));
  }, [syncedGroups, derivedProgress, firebaseUser]);

  const state = useMemo<StoredState>(() => {
    if (!userDoc || !derivedProgress) return EMPTY_STATE;
    return {
      profile: {
        name: userDoc.name,
        email: userDoc.email ?? firebaseUser?.email ?? null,
        avatarColor: userDoc.avatarColor,
        memberSince: userDoc.memberSince,
        dailyTargetPages: userDoc.dailyTargetPages,
        reminderTime: userDoc.reminderTime,
        quranFontSize: userDoc.quranFontSize,
        browserNotificationsEnabled,
      },
      points: derivedProgress.points,
      pagesRead: derivedProgress.pagesRead,
      streak: userDoc.streak,
      lastReadPage: derivedProgress.lastReadPage,
      lastActiveDate: isSameDay ? userDoc.lastActiveDate : currentDateKey,
      todayPagesVisited: derivedProgress.visitedToday,
      todayRewardedPages: derivedProgress.rewardedToday,
      khatmahPages: derivedProgress.khatmahPages,
      khatmahCount: derivedProgress.khatmahCount,
      dailyDone:
        (isSameDay && Boolean(userDoc.dailyDone)) || optimisticDailyDoneDate === currentDateKey,
      pointsAwardedToday:
        (isSameDay && Boolean(userDoc.pointsAwardedToday)) ||
        optimisticDailyDoneDate === currentDateKey,
      groups: effectiveGroups,
      notifications,
      pointsLog: derivedProgress.mergedPointsLog,
    };
  }, [
    userDoc,
    derivedProgress,
    isSameDay,
    currentDateKey,
    optimisticDailyDoneDate,
    firebaseUser?.email,
    browserNotificationsEnabled,
    effectiveGroups,
    notifications,
  ]);

  const globalLeaderboard = useMemo<RankedPerson[]>(() => {
    const uid = firebaseUser?.uid ?? '';
    const hasPending = pendingRewards.length > 0;
    const mapped = publicProfiles.map((p) => {
      const effectivePoints =
        hasPending && p.uid === uid && derivedProgress
          ? Math.max(p.points, derivedProgress.points)
          : p.points;
      return { ...p, points: effectivePoints };
    });
    const sorted = [...mapped].sort((a, b) => b.points - a.points);
    const list: RankedPerson[] = sorted.map((p, idx) => ({
      id: p.uid,
      rank: idx + 1,
      name: p.displayName,
      avatar: p.avatarLetter,
      color: p.avatarColor,
      points: p.points,
      streak: p.streak,
      completedToday: p.dailyDone,
      isCurrentUser: p.uid === uid,
    }));

    if (uid && userDoc && !list.some((item) => item.isCurrentUser)) {
      list.push({
        id: uid,
        rank: list.length + 1,
        name: userDoc.name,
        avatar: userDoc.name.trim().charAt(0) || 'ق',
        color: userDoc.avatarColor,
        points: derivedProgress?.points ?? userDoc.points,
        streak: userDoc.streak,
        completedToday: state.dailyDone,
        isCurrentUser: true,
      });
    }
    return list;
  }, [publicProfiles, firebaseUser?.uid, userDoc, state.dailyDone, pendingRewards.length, derivedProgress]);

  const myGlobalEntry = globalLeaderboard.find((p) => p.isCurrentUser);
  const myGlobalRank = myGlobalEntry?.rank ?? 1;
  const personAbove = myGlobalRank > 1 ? globalLeaderboard[myGlobalRank - 2] : null;
  const pointsToNextRank = personAbove ? Math.max(1, personAbove.points - state.points + 1) : 0;
  const nextRankPersonName = personAbove ? personAbove.name : null;

  const achievements = useMemo<AchievementItem[]>(() => {
    return [
      {
        id: 'khatmah-1',
        title: 'ختمة كاملة',
        subtitle: 'إتمام ٦٠٤ صفحات من المصحف',
        unlocked: state.khatmahCount >= 1,
        progressText:
          state.khatmahCount >= 1
            ? 'مكتملة'
            : `${state.khatmahPages.length.toLocaleString('ar-EG')} / 604 صفحة`,
      },
      {
        id: 'khatmah-3',
        title: 'ثلاث ختمات',
        subtitle: 'إتمام القرآن الكريم ٣ مرات',
        unlocked: state.khatmahCount >= 3,
        progressText:
          state.khatmahCount >= 3
            ? 'مكتملة (3/3)'
            : `${Math.min(state.khatmahCount, 3)} / 3 ختمات`,
      },
      {
        id: 'streak-7',
        title: 'بداية مباركة',
        subtitle: '٧ أيام متتالية',
        unlocked: state.streak >= 7,
        progressText: `${Math.min(state.streak, 7)} / 7 أيام`,
      },
      {
        id: 'pages-100',
        title: 'قارئ مثابر',
        subtitle: '١٠٠ صفحة مقروءة',
        unlocked: state.pagesRead >= 100,
        progressText: `${Math.min(state.pagesRead, 100)} / 100 صفحة`,
      },
      {
        id: 'streak-30',
        title: 'ثبات الشهر',
        subtitle: '٣٠ يومًا متتاليًا',
        unlocked: state.streak >= 30,
        progressText: `${Math.min(state.streak, 30)} / 30 يومًا`,
      },
      {
        id: 'pages-500',
        title: 'قريب الختمة',
        subtitle: '٥٠٠ صفحة مقروءة',
        unlocked: state.pagesRead >= 500,
        progressText: `${Math.min(state.pagesRead, 500)} / 500 صفحة`,
      },
      {
        id: 'groups-3',
        title: 'رفيق الجماعة',
        subtitle: 'المشاركة في ٣ مجموعات',
        unlocked: syncedGroups.length >= 3,
        progressText: `${Math.min(syncedGroups.length, 3)} / 3 مجموعات`,
      },
      {
        id: 'daily-done',
        title: 'إنجاز اليوم',
        subtitle: 'إتمام ورد اليوم',
        unlocked: state.dailyDone,
        progressText: state.dailyDone ? 'مكتمل اليوم' : 'قيد الانتظار',
      },
    ];
  }, [
    state.khatmahCount,
    state.khatmahPages.length,
    state.streak,
    state.pagesRead,
    state.dailyDone,
    syncedGroups.length,
  ]);

  const unreadNotificationsCount = notifications.filter((n) => n.unread).length;

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const isIframe =
        typeof window !== 'undefined' &&
        (() => {
          try {
            return window.self !== window.top;
          } catch {
            return true;
          }
        })();
      if (
        !isIframe &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  // Coalesced background worker: persists queued page completions atomically in batches
  const flushPendingPageRewards = useCallback(async () => {
    const user = firebaseUser;
    if (!user || !accountReady) return;
    if (flushingRewardsRef.current) {
      needsAnotherFlushRef.current = true;
      return;
    }
    if (pendingRewardsRef.current.length === 0) return;

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!isOnline) return;

    flushingRewardsRef.current = true;
    const uid = user.uid;

    try {
      while (pendingRewardsRef.current.length > 0) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) break;
        const batchItems = pendingRewardsRef.current.slice(0, 15);
        const batchLogIds = new Set(batchItems.map((i) => i.logId));
        const today = currentDateKeyRef.current;
        const userRef = doc(db, 'users', uid);
        const pubRef = doc(db, 'publicProfiles', uid);
        const groupIdsSnapshot = [...joinedGroupIdsRef.current];

        await runTransaction(db, async (tx) => {
          const uSnap = await tx.get(userRef);
          if (!uSnap.exists()) {
            throw new Error('User document missing');
          }
          const uData = normalizeUserDoc(
            uSnap.data() as Partial<FirestoreUserDoc>,
            user,
            today
          );
          const pubSnap = await tx.get(pubRef);
          const logSnaps = await Promise.all(
            batchItems.map((item) => tx.get(doc(db, 'users', uid, 'pointsLog', item.logId)))
          );
          const memberSnaps = await Promise.all(
            groupIdsSnapshot.map((gid) => tx.get(doc(db, 'groups', gid, 'members', uid)))
          );

          const sameDay = uData.lastActiveDate === today;
          const rewardedToday = sameDay ? [...(uData.todayRewardedPages ?? [])] : [];
          const visitedToday = sameDay ? [...(uData.todayPagesVisited ?? [])] : [];
          const effectiveDailyDone = sameDay ? Boolean(uData.dailyDone) : false;
          const effectivePointsAwardedToday = sameDay ? Boolean(uData.pointsAwardedToday) : false;

          let nextPoints = uData.points;
          let nextPagesRead = uData.pagesRead;
          let nextReadPage = uData.lastReadPage;
          let khatmahPages = sanitizeUniquePages(uData.khatmahPages);
          let khatmahCount = uData.khatmahCount ?? 0;
          let anyApplied = false;

          for (let idx = 0; idx < batchItems.length; idx++) {
            const item = batchItems[idx];
            const logSnap = logSnaps[idx];
            if (logSnap.exists()) continue;
            if (item.dateKey === today && rewardedToday.includes(item.page)) continue;

            anyApplied = true;
            nextPoints += POINTS_PER_PAGE;
            nextPagesRead += 1;
            nextReadPage = item.nextPage;

            if (item.dateKey === today) {
              if (!rewardedToday.includes(item.page) && rewardedToday.length < 604) {
                rewardedToday.push(item.page);
              }
              if (!visitedToday.includes(item.page) && visitedToday.length < 604) {
                visitedToday.push(item.page);
              }
            }

            if (!khatmahPages.includes(item.page)) {
              khatmahPages = [...khatmahPages, item.page];
            }
            const completedCycle = khatmahPages.length >= 604;
            if (completedCycle) {
              khatmahPages = [];
              khatmahCount += 1;
            }

            tx.set(doc(db, 'users', uid, 'pointsLog', item.logId), {
              uid,
              title: completedCycle
                ? `إتمام ختمة كاملة (#${khatmahCount.toLocaleString('ar-EG')}) · صفحة ${item.page.toLocaleString('ar-EG')}`
                : item.title,
              pointsDelta: POINTS_PER_PAGE,
              dateLabel: 'اليوم',
              createdAt: serverTimestamp(),
            });
          }

          if (!anyApplied) return;

          tx.update(userRef, {
            uid,
            lastActiveDate: today,
            lastReadPage: nextReadPage,
            todayPagesVisited: visitedToday.slice(0, 604),
            todayRewardedPages: rewardedToday.slice(0, 604),
            khatmahPages,
            khatmahCount,
            dailyDone: effectiveDailyDone,
            pointsAwardedToday: effectivePointsAwardedToday,
            points: nextPoints,
            pagesRead: nextPagesRead,
            updatedAt: serverTimestamp(),
          });

          if (pubSnap.exists()) {
            tx.update(pubRef, {
              points: nextPoints,
              pagesRead: nextPagesRead,
              dailyDone: effectiveDailyDone,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(pubRef, {
              uid,
              displayName: uData.name,
              avatarLetter: uData.name.trim().charAt(0) || 'ق',
              avatarColor: uData.avatarColor,
              points: nextPoints,
              pagesRead: nextPagesRead,
              streak: uData.streak,
              dailyDone: effectiveDailyDone,
              updatedAt: serverTimestamp(),
            });
          }

          memberSnaps.forEach((mSnap) => {
            if (mSnap.exists()) {
              tx.update(mSnap.ref, {
                points: nextPoints,
                completedToday: effectiveDailyDone,
                lastCompletedDate: effectiveDailyDone ? today : '',
                updatedAt: serverTimestamp(),
              });
            }
          });
        });

        // Remove committed items cleanly
        const remaining = pendingRewardsRef.current.filter((i) => !batchLogIds.has(i.logId));
        pendingRewardsRef.current = remaining;
        setPendingRewards(remaining);
        savePendingPageRewards(uid, remaining);
      }
    } catch (err) {
      logFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      if (!flushRetryTimerRef.current) {
        flushRetryTimerRef.current = window.setTimeout(() => {
          flushRetryTimerRef.current = null;
          void flushPendingPageRewards();
        }, 4000);
      }
    } finally {
      flushingRewardsRef.current = false;
      if (needsAnotherFlushRef.current) {
        needsAnotherFlushRef.current = false;
        void flushPendingPageRewards();
      }
    }
  }, [firebaseUser, accountReady]);

  // Flush queued page rewards on mount, reconnect, and visibility restore
  useEffect(() => {
    if (!firebaseUser || !accountReady) return;
    if (pendingRewardsRef.current.length > 0) {
      void flushPendingPageRewards();
    }
    const onOnline = () => {
      void flushPendingPageRewards();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
    };
  }, [firebaseUser, accountReady, flushPendingPageRewards]);

  /**
   * Tracks cursor position or records a verified page read.
   * Opening/flipping a page (recordRead = false) updates lastReadPage only and NEVER marks a page as read.
   * Verified dwell (>= 4s active visibility) or explicit page completion passes recordRead = true.
   */
  const visitReadingPage = useCallback(
    (page: number, options?: { recordRead?: boolean }) => {
      if (!firebaseUser || !accountReady || !userDocRef.current) return;
      const clamped = Math.max(1, Math.min(604, Math.floor(page)));
      const recordRead = Boolean(options?.recordRead);
      const latestDoc = userDocRef.current;
      const today = currentDateKeyRef.current;
      const uid = firebaseUser.uid;
      const sameDay = latestDoc.lastActiveDate === today;
      const prevVisited = sameDay ? sanitizeUniquePages(latestDoc.todayPagesVisited) : [];

      if (recordRead) {
        const currentOptPages =
          optimisticVisitedRef.current.dateKey === today ? optimisticVisitedRef.current.pages : [];
        if (!currentOptPages.includes(clamped) && !prevVisited.includes(clamped)) {
          const nextOpt = {
            dateKey: today,
            pages: sanitizeUniquePages([...currentOptPages, clamped]),
          };
          optimisticVisitedRef.current = nextOpt;
          setOptimisticVisited(nextOpt);
        }
      }

      const optForToday =
        optimisticVisitedRef.current.dateKey === today ? optimisticVisitedRef.current.pages : [];
      const alreadyVisited = prevVisited.includes(clamped) || optForToday.includes(clamped);

      if (sameDay && latestDoc.lastReadPage === clamped && (!recordRead || prevVisited.includes(clamped))) {
        return;
      }

      const nextVisited = recordRead
        ? sanitizeUniquePages([...prevVisited, ...optForToday, clamped])
        : prevVisited;

      if (
        !recordRead &&
        lastVisitedWriteRef.current &&
        lastVisitedWriteRef.current.page === clamped &&
        lastVisitedWriteRef.current.count === nextVisited.length &&
        lastVisitedWriteRef.current.dateKey === today
      ) {
        return;
      }

      if (visitWriteTimerRef.current) {
        window.clearTimeout(visitWriteTimerRef.current);
        visitWriteTimerRef.current = null;
      }

      const persistVisit = () => {
        visitWriteTimerRef.current = null;
        const freshDoc = userDocRef.current;
        if (!freshDoc) return;
        const freshToday = currentDateKeyRef.current;
        const freshSameDay = freshDoc.lastActiveDate === freshToday;
        const freshVisited = freshSameDay ? sanitizeUniquePages(freshDoc.todayPagesVisited) : [];
        const freshOpt =
          optimisticVisitedRef.current.dateKey === freshToday
            ? optimisticVisitedRef.current.pages
            : [];
        const finalVisited = recordRead
          ? sanitizeUniquePages([...freshVisited, ...freshOpt, clamped])
          : sanitizeUniquePages([...freshVisited, ...freshOpt]);

        lastVisitedWriteRef.current = {
          page: clamped,
          count: finalVisited.length,
          dateKey: freshToday,
        };

        const patch: Record<string, unknown> = {
          lastReadPage: clamped,
          updatedAt: serverTimestamp(),
        };
        if (recordRead || finalVisited.length !== freshVisited.length) {
          patch.todayPagesVisited = finalVisited;
        }
        if (!freshSameDay) {
          patch.lastActiveDate = freshToday;
          patch.todayPagesVisited = recordRead ? finalVisited : [];
          patch.todayRewardedPages = [];
          patch.dailyDone = false;
          patch.pointsAwardedToday = false;
        }

        updateDoc(doc(db, 'users', uid), patch).catch((err) => {
          console.error('Failed to persist reading page:', err);
        });
      };

      if (recordRead && !alreadyVisited) {
        persistVisit();
      } else {
        visitWriteTimerRef.current = window.setTimeout(persistVisit, 650);
      }
    },
    [firebaseUser, accountReady]
  );

  /**
   * Completes any single Quran page IMMEDIATELY (0ms optimistic update + instant page turn)
   * and flushes atomically to Firestore via a coalesced background queue.
   */
  const completeReadingPage = useCallback(
    async (pageNumber: number) => {
      const clamped = Math.max(1, Math.min(604, Math.floor(pageNumber)));
      const nextPage = clamped >= 604 ? 1 : clamped + 1;
      const latestDoc = userDocRef.current;

      if (!firebaseUser || !latestDoc) {
        return {
          awarded: false,
          alreadyCompleted: false,
          pointsEarned: 0,
          newPoints: state.points,
          nextPage,
        };
      }

      const uid = firebaseUser.uid;
      const today = currentDateKeyRef.current;
      const baseSameDay = latestDoc.lastActiveDate === today;
      const baseRewarded = baseSameDay ? sanitizeUniquePages(latestDoc.todayRewardedPages) : [];
      const pendingTodayPages = pendingRewardsRef.current
        .filter((i) => i.dateKey === today)
        .map((i) => i.page);
      const effectiveDailyDone = baseSameDay ? Boolean(latestDoc.dailyDone) : false;

      // Also mark page as optimistically visited today immediately
      const currentOpt =
        optimisticVisitedRef.current.dateKey === today ? optimisticVisitedRef.current.pages : [];
      if (!currentOpt.includes(clamped)) {
        const nextOpt = {
          dateKey: today,
          pages: sanitizeUniquePages([...currentOpt, clamped]),
        };
        optimisticVisitedRef.current = nextOpt;
        setOptimisticVisited(nextOpt);
      }

      // Compute current effective totals including queued items
      let currentPoints = latestDoc.points;
      let khatmahPages = sanitizeUniquePages(latestDoc.khatmahPages);
      let khatmahCount = latestDoc.khatmahCount ?? 0;

      for (const item of pendingRewardsRef.current) {
        if (item.dateKey === latestDoc.lastActiveDate && baseRewarded.includes(item.page)) {
          continue;
        }
        currentPoints += POINTS_PER_PAGE;
        if (!khatmahPages.includes(item.page)) {
          khatmahPages = [...khatmahPages, item.page];
        }
        if (khatmahPages.length >= 604) {
          khatmahPages = [];
          khatmahCount += 1;
        }
      }

      if (baseRewarded.includes(clamped) || pendingTodayPages.includes(clamped)) {
        return {
          awarded: false,
          alreadyCompleted: true,
          pointsEarned: 0,
          newPoints: currentPoints,
          nextPage,
        };
      }

      const rawNextKhatmah = khatmahPages.includes(clamped)
        ? khatmahPages
        : [...khatmahPages, clamped];
      const khatmahCompletedNow = rawNextKhatmah.length >= 604;
      const newKhatmahCount = khatmahCompletedNow ? khatmahCount + 1 : khatmahCount;
      const newPoints = currentPoints + POINTS_PER_PAGE;
      const deterministicLogId = `pg-${today}-p${clamped}`;
      const title = khatmahCompletedNow
        ? `إتمام ختمة كاملة (#${newKhatmahCount.toLocaleString('ar-EG')}) · صفحة ${clamped.toLocaleString('ar-EG')}`
        : effectiveDailyDone
          ? `قراءة إضافية: صفحة ${clamped.toLocaleString('ar-EG')}`
          : `إتمام صفحة ${clamped.toLocaleString('ar-EG')}`;

      const queuedItem: PendingPageReward = {
        page: clamped,
        dateKey: today,
        logId: deterministicLogId,
        title,
        nextPage,
      };

      const nextQueue = [...pendingRewardsRef.current, queuedItem];
      pendingRewardsRef.current = nextQueue;
      setPendingRewards(nextQueue);
      savePendingPageRewards(uid, nextQueue);

      if (visitWriteTimerRef.current) {
        window.clearTimeout(visitWriteTimerRef.current);
        visitWriteTimerRef.current = null;
      }

      // Trigger background Firestore flush without blocking the caller
      queueMicrotask(() => {
        void flushPendingPageRewards();
      });

      return {
        awarded: true,
        alreadyCompleted: false,
        pointsEarned: POINTS_PER_PAGE,
        newPoints,
        nextPage,
        khatmahCompletedNow,
        newKhatmahCount,
      };
    },
    [firebaseUser, state.points, flushPendingPageRewards]
  );

  const completeDailyReading = useCallback(async () => {
    if (!firebaseUser || !userDoc) {
      return { awarded: false, alreadyCompleted: false, pointsEarned: 0 };
    }
    const uid = firebaseUser.uid;
    const today = currentDateKey;

    const persistConfirmedDailyDoneLocally = (override?: Partial<FirestoreUserDoc>) => {
      setStoredDailyDoneDate(uid, today);
      setOptimisticDailyDoneDate(today);
      setUserDoc((prev) => {
        const base = prev ?? userDocRef.current;
        if (!base) return prev;
        const updated: FirestoreUserDoc = {
          ...base,
          ...override,
          lastActiveDate: today,
          dailyDone: true,
          pointsAwardedToday: true,
        };
        userDocRef.current = updated;
        try {
          localStorage.setItem(`naqra-cached-user-${uid}`, JSON.stringify(updated));
        } catch {
          // Ignore cache errors
        }
        return updated;
      });
    };

    if (inFlightDailyRef.current) {
      return { awarded: false, alreadyCompleted: true, pointsEarned: 0 };
    }
    if (
      (userDoc.lastActiveDate === today && (userDoc.dailyDone || userDoc.pointsAwardedToday)) ||
      optimisticDailyDoneDate === today
    ) {
      persistConfirmedDailyDoneLocally();
      return { awarded: false, alreadyCompleted: true, pointsEarned: 0 };
    }
    if (pendingRewardsRef.current.length > 0) {
      await flushPendingPageRewards();
    }

    const latestSnapshotDoc = userDocRef.current ?? userDoc;
    const preSameDay = latestSnapshotDoc.lastActiveDate === today;
    const preOptPages =
      optimisticVisitedRef.current.dateKey === today ? optimisticVisitedRef.current.pages : [];
    const prePendingToday = pendingRewardsRef.current
      .filter((i) => i.dateKey === today)
      .map((i) => i.page);
    const preUniqueVisited = sanitizeUniquePages([
      ...(preSameDay ? (latestSnapshotDoc.todayPagesVisited ?? []) : []),
      ...(preSameDay ? (latestSnapshotDoc.todayRewardedPages ?? []) : []),
      ...preOptPages,
      ...prePendingToday,
    ]);
    const requiredPages = Math.max(1, latestSnapshotDoc.dailyTargetPages);
    if (preUniqueVisited.length < requiredPages) {
      return {
        awarded: false,
        alreadyCompleted: false,
        insufficientPages: true,
        completedPages: preUniqueVisited.length,
        requiredPages,
        pointsEarned: 0,
      };
    }

    inFlightDailyRef.current = true;
    const userRef = doc(db, 'users', uid);
    const pubRef = doc(db, 'publicProfiles', uid);
    const entryRef = doc(db, 'users', uid, 'pointsLog', `daily-${today}`);
    const bonusRef = doc(db, 'users', uid, 'pointsLog', `daily-bonus-${today}`);

    try {
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
      if (isOnline) {
        const res = await runTransaction(db, async (tx) => {
          const uSnap = await tx.get(userRef);
          if (!uSnap.exists()) {
            throw new Error('User document missing');
          }
          const uData = normalizeUserDoc(
            uSnap.data() as Partial<FirestoreUserDoc>,
            firebaseUser,
            today
          );
          const logSnap = await tx.get(entryRef);
          const pubSnap = await tx.get(pubRef);
          const memberSnaps = await Promise.all(
            joinedGroupIds.map((gid) => tx.get(doc(db, 'groups', gid, 'members', uid)))
          );
          const sameDay = uData.lastActiveDate === today;

          if ((sameDay && (uData.dailyDone || uData.pointsAwardedToday)) || logSnap.exists()) {
            return {
              awarded: false,
              alreadyCompleted: true,
              pointsEarned: 0,
              syncedDoc: uData,
            };
          }

          const clientOpt =
            optimisticVisitedRef.current.dateKey === today ? optimisticVisitedRef.current.pages : [];
          const mergedVisited = sanitizeUniquePages([
            ...(sameDay ? (uData.todayPagesVisited ?? []) : []),
            ...(sameDay ? (uData.todayRewardedPages ?? []) : []),
            ...clientOpt,
          ]);
          const mergedRewarded = sameDay ? sanitizeUniquePages(uData.todayRewardedPages) : [];
          const targetRequired = Math.max(1, uData.dailyTargetPages);

          if (mergedVisited.length < targetRequired) {
            return {
              awarded: false,
              alreadyCompleted: false,
              insufficientPages: true,
              completedPages: mergedVisited.length,
              requiredPages: targetRequired,
              pointsEarned: 0,
            };
          }

          const remainingUnrecordedPages = Math.max(
            0,
            mergedVisited.filter((p) => !mergedRewarded.includes(p)).length
          );

          const nextStreak = uData.streak + 1;
          const streakBonus = nextStreak % 7 === 0 ? 25 : 0;
          const pointsEarned = DAILY_WIRD_POINTS + streakBonus;
          const nextPoints = uData.points + pointsEarned;
          const nextPagesRead = uData.pagesRead + remainingUnrecordedPages;
          const nextPage = uData.lastReadPage >= 604 ? 1 : uData.lastReadPage + 1;

          tx.update(userRef, {
            uid,
            dailyDone: true,
            pointsAwardedToday: true,
            points: nextPoints,
            pagesRead: nextPagesRead,
            lastReadPage: nextPage,
            streak: nextStreak,
            lastActiveDate: today,
            todayPagesVisited: mergedVisited,
            todayRewardedPages: mergedRewarded,
            updatedAt: serverTimestamp(),
          });

          if (pubSnap.exists()) {
            tx.update(pubRef, {
              points: nextPoints,
              pagesRead: nextPagesRead,
              streak: nextStreak,
              dailyDone: true,
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(pubRef, {
              uid,
              displayName: uData.name,
              avatarLetter: uData.name.trim().charAt(0) || 'ق',
              avatarColor: uData.avatarColor,
              points: nextPoints,
              pagesRead: nextPagesRead,
              streak: nextStreak,
              dailyDone: true,
              updatedAt: serverTimestamp(),
            });
          }

          tx.set(entryRef, {
            uid,
            title: `إتمام ورد اليوم (${targetRequired.toLocaleString('ar-EG')} صفحات)`,
            pointsDelta: DAILY_WIRD_POINTS,
            dateLabel: 'اليوم',
            createdAt: serverTimestamp(),
          });

          if (streakBonus > 0) {
            tx.set(bonusRef, {
              uid,
              title: `مكافأة المواظبة (${nextStreak.toLocaleString('ar-EG')} يومًا متتاليًا)`,
              pointsDelta: streakBonus,
              dateLabel: 'اليوم',
              createdAt: serverTimestamp(),
            });
          }

          memberSnaps.forEach((mSnap) => {
            if (mSnap.exists()) {
              tx.update(mSnap.ref, {
                points: nextPoints,
                streak: nextStreak,
                completedToday: true,
                lastCompletedDate: today,
                updatedAt: serverTimestamp(),
              });
            }
          });

          return {
            awarded: true,
            alreadyCompleted: false,
            pointsEarned,
            syncedDoc: {
              ...uData,
              dailyDone: true,
              pointsAwardedToday: true,
              points: nextPoints,
              pagesRead: nextPagesRead,
              lastReadPage: nextPage,
              streak: nextStreak,
              lastActiveDate: today,
              todayPagesVisited: mergedVisited,
              todayRewardedPages: mergedRewarded,
            },
          };
        });

        if (res.awarded || res.alreadyCompleted) {
          persistConfirmedDailyDoneLocally(res.syncedDoc);
        }
        return {
          awarded: res.awarded,
          alreadyCompleted: res.alreadyCompleted,
          insufficientPages: res.insufficientPages,
          completedPages: res.completedPages,
          requiredPages: res.requiredPages,
          pointsEarned: res.pointsEarned,
        };
      }

      // Offline fallback: update local + Firestore persistent cache immediately without blocking UI
      const sameDay = userDoc.lastActiveDate === today;
      const clientOpt =
        optimisticVisitedRef.current.dateKey === today ? optimisticVisitedRef.current.pages : [];
      const mergedVisited = sanitizeUniquePages([
        ...(sameDay ? (userDoc.todayPagesVisited ?? []) : []),
        ...(sameDay ? (userDoc.todayRewardedPages ?? []) : []),
        ...clientOpt,
      ]);
      const mergedRewarded = sameDay ? sanitizeUniquePages(userDoc.todayRewardedPages) : [];
      const targetRequired = Math.max(1, userDoc.dailyTargetPages);
      if (mergedVisited.length < targetRequired) {
        return {
          awarded: false,
          alreadyCompleted: false,
          insufficientPages: true,
          completedPages: mergedVisited.length,
          requiredPages: targetRequired,
          pointsEarned: 0,
        };
      }

      const remainingUnrecordedPages = Math.max(
        0,
        mergedVisited.filter((p) => !mergedRewarded.includes(p)).length
      );
      const nextStreak = userDoc.streak + 1;
      const streakBonus = nextStreak % 7 === 0 ? 25 : 0;
      const pointsEarned = DAILY_WIRD_POINTS + streakBonus;
      const nextPoints = userDoc.points + pointsEarned;
      const nextPagesRead = userDoc.pagesRead + remainingUnrecordedPages;
      const nextPage = userDoc.lastReadPage >= 604 ? 1 : userDoc.lastReadPage + 1;

      persistConfirmedDailyDoneLocally({
        points: nextPoints,
        pagesRead: nextPagesRead,
        lastReadPage: nextPage,
        streak: nextStreak,
        todayPagesVisited: mergedVisited,
        todayRewardedPages: mergedRewarded,
      });

      const batch = writeBatch(db);
      batch.update(userRef, {
        dailyDone: true,
        pointsAwardedToday: true,
        points: nextPoints,
        pagesRead: nextPagesRead,
        lastReadPage: nextPage,
        streak: nextStreak,
        lastActiveDate: today,
        todayPagesVisited: mergedVisited,
        todayRewardedPages: mergedRewarded,
        updatedAt: serverTimestamp(),
      });
      batch.update(pubRef, {
        points: nextPoints,
        pagesRead: nextPagesRead,
        streak: nextStreak,
        dailyDone: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(entryRef, {
        uid,
        title: `إتمام ورد اليوم (${targetRequired.toLocaleString('ar-EG')} صفحات)`,
        pointsDelta: DAILY_WIRD_POINTS,
        dateLabel: 'اليوم',
        createdAt: serverTimestamp(),
      });
      if (streakBonus > 0) {
        batch.set(bonusRef, {
          uid,
          title: `مكافأة المواظبة (${nextStreak.toLocaleString('ar-EG')} يومًا متتاليًا)`,
          pointsDelta: streakBonus,
          dateLabel: 'اليوم',
          createdAt: serverTimestamp(),
        });
      }
      for (const gid of joinedGroupIds) {
        batch.update(doc(db, 'groups', gid, 'members', uid), {
          points: nextPoints,
          streak: nextStreak,
          completedToday: true,
          lastCompletedDate: today,
          updatedAt: serverTimestamp(),
        });
      }
      void batch.commit().catch((err) => {
        logFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      });
      return { awarded: true, alreadyCompleted: false, pointsEarned };
    } catch (err) {
      try {
        const checkSnap = await getDoc(entryRef);
        if (checkSnap.exists()) {
          persistConfirmedDailyDoneLocally();
          return { awarded: true, alreadyCompleted: false, pointsEarned: DAILY_WIRD_POINTS };
        }
      } catch {
        // Ignore recheck failure
      }
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    } finally {
      inFlightDailyRef.current = false;
    }
  }, [firebaseUser, userDoc, currentDateKey, optimisticDailyDoneDate, joinedGroupIds, flushPendingPageRewards]);

  /**
   * Records a confirmed Sunnah Ratibah for the unified current day.
   * Never creates notifications or deletes previous days' records.
   */
  const markSunnahPrayed = useCallback(
    async (sunnahId: SunnahId) => {
      if (!firebaseUser || !userDoc) {
        return { recorded: false, alreadyRecorded: false };
      }
      const lockKey = `${currentDateKey}:${sunnahId}`;
      if (inFlightSunanRef.current.has(lockKey)) {
        return { recorded: false, alreadyRecorded: true };
      }
      if (todaySunanCompleted.includes(sunnahId)) {
        return { recorded: false, alreadyRecorded: true };
      }

      inFlightSunanRef.current.add(lockKey);
      const uid = firebaseUser.uid;
      const today = currentDateKey;
      const sunanDocRef = doc(db, 'users', uid, 'sunanLogs', today);

      try {
        const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
        if (isOnline) {
          const outcome = await runTransaction(db, async (tx) => {
            const snap = await tx.get(sunanDocRef);
            const memberSnaps = await Promise.all(
              joinedGroupIds.map((gid) => tx.get(doc(db, 'groups', gid, 'members', uid)))
            );
            const existingIds = snap.exists()
              ? sanitizeSunnahList((snap.data() as { completedIds?: string[] }).completedIds)
              : [];

            if (existingIds.includes(sunnahId)) {
              return { recorded: false, alreadyRecorded: true };
            }

            const nextIds = [...existingIds, sunnahId];
            if (snap.exists()) {
              tx.update(sunanDocRef, {
                completedIds: nextIds,
                updatedAt: serverTimestamp(),
              });
            } else {
              tx.set(sunanDocRef, {
                uid,
                dateKey: today,
                completedIds: nextIds,
                updatedAt: serverTimestamp(),
              });
            }

            memberSnaps.forEach((mSnap) => {
              if (mSnap.exists()) {
                tx.update(mSnap.ref, {
                  sunanDate: today,
                  sunanCompleted: nextIds,
                  updatedAt: serverTimestamp(),
                });
              }
            });

            return { recorded: true, alreadyRecorded: false };
          });
          return outcome;
        }

        const nextIds = [...todaySunanCompleted, sunnahId];
        const batch = writeBatch(db);
        batch.set(
          sunanDocRef,
          {
            uid,
            dateKey: today,
            completedIds: nextIds,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        for (const gid of joinedGroupIds) {
          batch.update(doc(db, 'groups', gid, 'members', uid), {
            sunanDate: today,
            sunanCompleted: nextIds,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
        return { recorded: true, alreadyRecorded: false };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/sunanLogs/${today}`);
      } finally {
        inFlightSunanRef.current.delete(lockKey);
      }
    },
    [firebaseUser, userDoc, currentDateKey, todaySunanCompleted, joinedGroupIds]
  );

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (!firebaseUser || !userDoc) return;
      const uid = firebaseUser.uid;

      if (typeof patch.browserNotificationsEnabled === 'boolean') {
        setBrowserNotificationsEnabled(patch.browserNotificationsEnabled);
        setLocalNotifPref(uid, patch.browserNotificationsEnabled);
      }

      const firestorePatch: Record<string, unknown> = {};
      if (patch.name !== undefined) {
        const trimmed = patch.name.trim().slice(0, 80);
        if (trimmed) firestorePatch.name = trimmed;
      }
      if (patch.avatarColor !== undefined && /^#[0-9a-fA-F]{3,8}$/.test(patch.avatarColor)) {
        firestorePatch.avatarColor = patch.avatarColor;
      }
      if (patch.dailyTargetPages !== undefined) {
        firestorePatch.dailyTargetPages = Math.max(1, Math.min(20, patch.dailyTargetPages));
      }
      if (patch.reminderTime !== undefined) {
        firestorePatch.reminderTime = patch.reminderTime.slice(0, 10);
      }
      if (patch.quranFontSize !== undefined) {
        firestorePatch.quranFontSize = Math.max(16, Math.min(40, patch.quranFontSize));
      }

      if (Object.keys(firestorePatch).length === 0) return;

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'users', uid), {
          ...firestorePatch,
          updatedAt: serverTimestamp(),
        });

        const nextName = (firestorePatch.name as string | undefined) ?? userDoc.name;
        const nextColor = (firestorePatch.avatarColor as string | undefined) ?? userDoc.avatarColor;
        const nextLetter = nextName.trim().charAt(0) || 'ق';

        if (firestorePatch.name !== undefined || firestorePatch.avatarColor !== undefined) {
          batch.update(doc(db, 'publicProfiles', uid), {
            displayName: nextName,
            avatarLetter: nextLetter,
            avatarColor: nextColor,
            updatedAt: serverTimestamp(),
          });

          for (const gid of joinedGroupIds) {
            batch.update(doc(db, 'groups', gid, 'members', uid), {
              displayName: nextName,
              avatarLetter: nextLetter,
              avatarColor: nextColor,
              updatedAt: serverTimestamp(),
            });
          }
        }

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [firebaseUser, userDoc, joinedGroupIds]
  );

  const createGroup = useCallback(
    async (input: {
      name: string;
      dailyPages: number;
      reminderTimeLabel: string;
      durationDays: number;
      icon: GroupIconKey;
      accent: string;
    }): Promise<QuranGroup> => {
      if (!firebaseUser || !userDoc) {
        throw new Error('يجب تسجيل الدخول لإنشاء مجموعة.');
      }
      const uid = firebaseUser.uid;
      const today = currentDateKey;
      const groupId = makeSafeId('grp');
      const inviteCode = makeInviteCode();
      const cleanName = input.name.trim().slice(0, 80);
      const cleanReminder = (input.reminderTimeLabel.trim() || 'بعد المغرب').slice(0, 40);
      const dailyPages = Math.max(1, Math.min(20, input.dailyPages));
      const durationDays = Math.max(1, Math.min(365, input.durationDays));
      const avatarLetter = userDoc.name.trim().charAt(0) || 'ق';
      const effectiveDailyDone = userDoc.lastActiveDate === today && userDoc.dailyDone;

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'groups', groupId), {
          id: groupId,
          name: cleanName,
          inviteCode,
          ownerId: uid,
          dailyPages,
          reminderTimeLabel: cleanReminder,
          durationDays,
          accent: input.accent,
          icon: input.icon,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'groups', groupId, 'members', uid), {
          uid,
          displayName: userDoc.name,
          avatarLetter,
          avatarColor: userDoc.avatarColor,
          points: userDoc.points,
          streak: userDoc.streak,
          completedToday: effectiveDailyDone,
          lastCompletedDate: effectiveDailyDone ? today : '',
          sunanDate: today,
          sunanCompleted: todaySunanCompleted,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'users', uid, 'groupRefs', groupId), {
          groupId,
          joinedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'invites', inviteCode), {
          groupId,
          groupName: cleanName,
          ownerId: uid,
          createdAt: serverTimestamp(),
        });

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `groups/${groupId}`);
      }

      return {
        id: groupId,
        name: cleanName,
        inviteCode,
        ownerId: uid,
        dailyPages,
        reminderTimeLabel: cleanReminder,
        durationDays,
        daysRemaining: durationDays,
        accent: input.accent,
        icon: input.icon,
          members: [
            {
              id: uid,
              name: userDoc.name,
              avatar: avatarLetter,
              color: userDoc.avatarColor,
              points: userDoc.points,
              streak: userDoc.streak,
              completedToday: effectiveDailyDone,
              sunanDate: today,
              sunanCompleted: todaySunanCompleted,
              isCurrentUser: true,
            },
          ],
          messages: [],
        };
      },
      [firebaseUser, userDoc, currentDateKey, todaySunanCompleted]
    );

  const joinGroupByCode = useCallback(
    async (
      rawCode: string
    ): Promise<{ ok: boolean; message: string; group?: QuranGroup }> => {
      if (!firebaseUser || !userDoc) {
        return { ok: false, message: 'يرجى تسجيل الدخول أولًا.' };
      }
      const code = rawCode.trim().toUpperCase();
      if (!code || code.length < 4 || code.length > 24 || !/^[A-Z0-9-]+$/.test(code)) {
        return { ok: false, message: 'يرجى إدخال رمز دعوة صحيح (أحرف إنجليزية وأرقام).' };
      }

      const alreadyInSynced = syncedGroups.find((g) => g.inviteCode.toUpperCase() === code);
      if (alreadyInSynced) {
        return {
          ok: false,
          message: `أنت منضم بالفعل إلى مجموعة «${alreadyInSynced.name}».`,
        };
      }

      try {
        const inviteSnap = await getDoc(doc(db, 'invites', code));
        if (!inviteSnap.exists()) {
          return { ok: false, message: 'لم نجد مجموعة بهذا الرمز. تأكد من كتابته بشكل صحيح.' };
        }
        const invite = inviteSnap.data() as { groupId: string; groupName: string };
        if (joinedGroupIds.includes(invite.groupId)) {
          return {
            ok: false,
            message: `أنت منضم بالفعل إلى مجموعة «${invite.groupName}».`,
          };
        }

        const groupSnap = await getDoc(doc(db, 'groups', invite.groupId));
        if (!groupSnap.exists()) {
          return { ok: false, message: 'تعذر العثور على بيانات هذه المجموعة.' };
        }
        const g = groupSnap.data() as FirestoreGroupDoc;
        const uid = firebaseUser.uid;
        const today = currentDateKey;
        const avatarLetter = userDoc.name.trim().charAt(0) || 'ق';
        const effectiveDailyDone = userDoc.lastActiveDate === today && userDoc.dailyDone;

        const batch = writeBatch(db);
        batch.set(doc(db, 'groups', g.id, 'members', uid), {
          uid,
          displayName: userDoc.name,
          avatarLetter,
          avatarColor: userDoc.avatarColor,
          points: userDoc.points,
          streak: userDoc.streak,
          completedToday: effectiveDailyDone,
          lastCompletedDate: effectiveDailyDone ? today : '',
          sunanDate: today,
          sunanCompleted: todaySunanCompleted,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', uid, 'groupRefs', g.id), {
          groupId: g.id,
          joinedAt: serverTimestamp(),
        });
        await batch.commit();

        return {
          ok: true,
          message: `تم الانضمام إلى «${g.name}» بنجاح.`,
          group: {
            id: g.id,
            name: g.name,
            inviteCode: g.inviteCode,
            ownerId: g.ownerId,
            dailyPages: g.dailyPages,
            reminderTimeLabel: g.reminderTimeLabel,
            durationDays: g.durationDays,
            daysRemaining: computeDaysRemaining(
              g.createdAt?.toMillis?.() ?? Date.now(),
              g.durationDays
            ),
            accent: g.accent,
            icon: g.icon,
            members: [],
            messages: [],
          },
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `invites/${code}`);
      }
    },
    [firebaseUser, userDoc, syncedGroups, joinedGroupIds, currentDateKey, todaySunanCompleted]
  );

  useEffect(() => {
    if (!firebaseUser || !accountReady || !userDoc || !pendingInviteCode) return;
    if (autoJoinedInviteRef.current === pendingInviteCode) return;
    autoJoinedInviteRef.current = pendingInviteCode;

    joinGroupByCode(pendingInviteCode)
      .catch(() => undefined)
      .finally(() => {
        try {
          sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
          const url = new URL(window.location.href);
          if (url.searchParams.has('invite')) {
            url.searchParams.delete('invite');
            window.history.replaceState({}, '', url.toString());
          }
        } catch {
          // Ignore URL cleanup error
        }
        setPendingInviteCode(null);
      });
  }, [firebaseUser, accountReady, userDoc, pendingInviteCode, joinGroupByCode]);

  const leaveGroup = useCallback(
    async (groupId: string) => {
      if (!firebaseUser) return;
      const uid = firebaseUser.uid;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', uid, 'groupRefs', groupId));
        batch.delete(doc(db, 'groups', groupId, 'members', uid));
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `groups/${groupId}/members/${uid}`);
      }
    },
    [firebaseUser]
  );

  const updateGroupReminder = useCallback(
    async (groupId: string, reminderTimeLabel: string) => {
      if (!firebaseUser) return;
      if (groupDocsMap[groupId]?.ownerId !== firebaseUser.uid) {
        throw new Error('صلاحية التعديل مخصصة لمشرف المجموعة فقط.');
      }
      try {
        await updateDoc(doc(db, 'groups', groupId), {
          reminderTimeLabel: reminderTimeLabel.slice(0, 40),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
      }
    },
    [firebaseUser, groupDocsMap]
  );

  const updateGroupSettings = useCallback(
    async (
      groupId: string,
      patch: {
        name: string;
        dailyPages: number;
        reminderTimeLabel: string;
        durationDays: number;
        icon: GroupIconKey;
        accent: string;
      }
    ) => {
      if (!firebaseUser) return;
      if (groupDocsMap[groupId]?.ownerId !== firebaseUser.uid) {
        throw new Error('صلاحية التعديل مخصصة لمشرف المجموعة فقط.');
      }
      const cleanName = patch.name.trim().slice(0, 80);
      if (!cleanName) return;
      const cleanReminder = (patch.reminderTimeLabel.trim() || 'بعد المغرب').slice(0, 40);
      const dailyPages = Math.max(1, Math.min(20, Math.floor(patch.dailyPages)));
      const durationDays = Math.max(1, Math.min(365, Math.floor(patch.durationDays)));
      try {
        await updateDoc(doc(db, 'groups', groupId), {
          name: cleanName,
          dailyPages,
          reminderTimeLabel: cleanReminder,
          durationDays,
          icon: patch.icon,
          accent: patch.accent,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
      }
    },
    [firebaseUser, groupDocsMap]
  );

  const removeGroupMember = useCallback(
    async (groupId: string, memberUid: string) => {
      if (!firebaseUser) return;
      if (groupDocsMap[groupId]?.ownerId !== firebaseUser.uid || memberUid === firebaseUser.uid) {
        throw new Error('صلاحية إزالة الأعضاء مخصصة لمشرف المجموعة فقط.');
      }
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'members', memberUid));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `groups/${groupId}/members/${memberUid}`);
      }
    },
    [firebaseUser, groupDocsMap]
  );

  const sendGroupMessage = useCallback(
    async (
      groupId: string,
      text: string,
      replyTo?: { id: string; senderName: string; text: string }
    ) => {
      if (!firebaseUser || !userDoc) return;
      const cleanText = text.trim().slice(0, 500);
      if (!cleanText) return;
      const uid = firebaseUser.uid;
      const msgId = makeSafeId('msg');
      const senderName = (userDoc.name.trim() || 'قارئ القرآن').slice(0, 80);
      const senderAvatar = (senderName.charAt(0) || 'ق').slice(0, 4);
      const payload: Record<string, unknown> = {
        uid,
        senderName,
        senderAvatar,
        senderColor: userDoc.avatarColor,
        text: cleanText,
        createdAt: serverTimestamp(),
      };
      if (replyTo && /^[a-zA-Z0-9_-]+$/.test(replyTo.id)) {
        const replySender = (replyTo.senderName.trim() || 'عضو').slice(0, 80);
        const replySnippet = (replyTo.text.trim() || 'رسالة').slice(0, 200);
        payload.replyToId = replyTo.id.slice(0, 128);
        payload.replyToSender = replySender;
        payload.replyToText = replySnippet;
      }
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'groups', groupId, 'messages', msgId), payload);
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `groups/${groupId}/messages/${msgId}`);
      }
    },
    [firebaseUser, userDoc]
  );

  const deleteGroupMessage = useCallback(
    async (groupId: string, messageId: string) => {
      if (!firebaseUser) return;
      try {
        await deleteDoc(doc(db, 'groups', groupId, 'messages', messageId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `groups/${groupId}/messages/${messageId}`);
      }
    },
    [firebaseUser]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      if (!firebaseUser) return;
      setReadNotifIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        saveReadNotifIds(firebaseUser.uid, next);
        return next;
      });
    },
    [firebaseUser]
  );

  const markAllNotificationsRead = useCallback(() => {
    if (!firebaseUser) return;
    setReadNotifIds((prev) => {
      const merged = Array.from(new Set([...prev, ...notifications.map((n) => n.id)]));
      saveReadNotifIds(firebaseUser.uid, merged);
      return merged;
    });
  }, [firebaseUser, notifications]);

  const deleteNotification = useCallback(
    async (id: string) => {
      if (!firebaseUser) return;
      const uid = firebaseUser.uid;
      const merged = Array.from(
        new Set([...dismissedNotifIds, ...(userDoc?.dismissedNotifIds ?? []), id])
      ).slice(-80);
      setDismissedNotifIds(merged);
      saveDismissedNotifIds(uid, merged);
      try {
        await updateDoc(doc(db, 'users', uid), {
          dismissedNotifIds: merged,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        logFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [firebaseUser, dismissedNotifIds, userDoc?.dismissedNotifIds]
  );

  const clearAllNotifications = useCallback(async () => {
    if (!firebaseUser || notifications.length === 0) return;
    const uid = firebaseUser.uid;
    const merged = Array.from(
      new Set([
        ...dismissedNotifIds,
        ...(userDoc?.dismissedNotifIds ?? []),
        ...notifications.map((n) => n.id),
      ])
    ).slice(-80);
    setDismissedNotifIds(merged);
    saveDismissedNotifIds(uid, merged);
    try {
      await updateDoc(doc(db, 'users', uid), {
        dismissedNotifIds: merged,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      logFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }, [firebaseUser, notifications, dismissedNotifIds, userDoc?.dismissedNotifIds]);

  const resetAllProgress = useCallback(async () => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const today = currentDateKey;
    pendingRewardsRef.current = [];
    setPendingRewards([]);
    savePendingPageRewards(uid, []);
    setStoredDailyDoneDate(uid, null);
    setOptimisticDailyDoneDate(null);
    const clearedOpt = { dateKey: today, pages: [] };
    optimisticVisitedRef.current = clearedOpt;
    setOptimisticVisited(clearedOpt);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        points: 0,
        pagesRead: 0,
        streak: 0,
        lastReadPage: 1,
        lastActiveDate: today,
        todayPagesVisited: [],
        todayRewardedPages: [],
        khatmahPages: [],
        khatmahCount: 0,
        dailyDone: false,
        pointsAwardedToday: false,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'publicProfiles', uid), {
        points: 0,
        pagesRead: 0,
        streak: 0,
        dailyDone: false,
        updatedAt: serverTimestamp(),
      });
      for (const gid of joinedGroupIds) {
        batch.update(doc(db, 'groups', gid, 'members', uid), {
          points: 0,
          streak: 0,
          completedToday: false,
          lastCompletedDate: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }, [firebaseUser, currentDateKey, joinedGroupIds]);

  const value: AppStateContextValue = {
    authReady,
    firebaseUser,
    accountReady,
    pendingInviteCode,
    theme,
    setTheme,
    reciter,
    setReciter,
    playbackRate,
    setPlaybackRate,
    currentDateKey,
    todaySunanCompleted,
    sunanHistory,
    signInWithGoogle,
    signOutUser,
    state,
    globalLeaderboard,
    myGlobalRank,
    pointsToNextRank,
    nextRankPersonName,
    unreadNotificationsCount,
    achievements,
    getGroupLeaderboard: (groupId: string) => {
      const grp = syncedGroups.find((g) => g.id === groupId);
      if (!grp) return [];
      return [...grp.members]
        .sort((a, b) => b.points - a.points)
        .map((m, idx) => ({ ...m, rank: idx + 1 }));
    },
    visitReadingPage,
    completeReadingPage,
    completeDailyReading,
    markSunnahPrayed,
    updateProfile,
    createGroup,
    joinGroupByCode,
    leaveGroup,
    updateGroupReminder,
    updateGroupSettings,
    removeGroupMember,
    sendGroupMessage,
    deleteGroupMessage,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearAllNotifications,
    resetAllProgress,
  };

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppStateProvider');
  }
  return ctx;
}
