export type TabId = 'home' | 'sunan' | 'groups' | 'leaderboard' | 'profile';

export type ThemeId = 'light' | 'emerald-night' | 'midnight-slate' | 'warm-charcoal';

export type ReciterId = 'basfar' | 'luhaidan';

export type PlaybackRateOption = 1 | 1.25 | 1.5 | 1.75 | 2;

export type SunnahId =
  | 'fajr_before'
  | 'dhuhr_before'
  | 'dhuhr_after'
  | 'maghrib_after'
  | 'isha_after';

export type GroupIconKey = 'users' | 'home' | 'briefcase' | 'book' | 'sunrise';

export interface GroupMember {
  id: string;
  name: string;
  avatar: string;
  color: string;
  points: number;
  streak: number;
  completedToday: boolean;
  sunanDate?: string;
  sunanCompleted?: SunnahId[];
  isCurrentUser?: boolean;
}

export interface GroupMessage {
  id: string;
  uid: string;
  senderName: string;
  senderAvatar: string;
  senderColor: string;
  text: string;
  replyToId?: string;
  replyToSender?: string;
  replyToText?: string;
  timeLabel: string;
  createdAtMs: number;
}

export interface QuranGroup {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  dailyPages: number;
  reminderTimeLabel: string;
  durationDays: number;
  daysRemaining: number;
  accent: string;
  icon: GroupIconKey;
  members: GroupMember[];
  messages?: GroupMessage[];
}

export interface NotificationItem {
  id: string;
  type: 'reminder' | 'rank' | 'achievement';
  title: string;
  body: string;
  timeLabel: string;
  unread: boolean;
}

export interface PointsLogEntry {
  id: string;
  title: string;
  pointsDelta: number;
  dateLabel: string;
}

export interface UserProfile {
  name: string;
  email?: string | null;
  avatarColor: string;
  memberSince: string;
  dailyTargetPages: number;
  reminderTime: string;
  quranFontSize: number;
  browserNotificationsEnabled: boolean;
}

export interface QuranAyah {
  number: number;
  numberInSurah: number;
  text: string;
  surahNumber: number;
  surahName: string;
  sajda: boolean;
  audioUrl: string;
}

export interface QuranPageData {
  page: number;
  juz: number;
  hizb: number;
  hizbQuarter: number;
  surahs: Array<{
    number: number;
    name: string;
    revelationType: string;
    numberOfAyahs: number;
  }>;
  ayahs: QuranAyah[];
}

export interface SurahSummary {
  number: number;
  name: string;
  englishName: string;
  numberOfAyahs: number;
  revelationType: string;
  startPage: number;
}
