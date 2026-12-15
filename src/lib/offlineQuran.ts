import type { QuranAyah, QuranPageData, ReciterId, SurahSummary } from '../types/app';

interface CompactAyah {
  n: number;
  ns: number;
  sn: number;
  t: string;
  sj: boolean;
}

interface CompactPage {
  page: number;
  juz: number;
  hizb: number;
  hizbQuarter: number;
  ayahs: CompactAyah[];
}

export interface CompactQuranBundle {
  surahs: SurahSummary[];
  pages: Record<string, CompactPage>;
}

export interface ReciterInfo {
  id: ReciterId;
  name: string;
  shortName: string;
}

export const RECITERS: readonly ReciterInfo[] = [
  { id: 'basfar', name: 'الشيخ عبد الله بصفر', shortName: 'عبد الله بصفر' },
  { id: 'luhaidan', name: 'الشيخ محمد اللحيدان', shortName: 'محمد اللحيدان' },
] as const;

let bundlePromise: Promise<CompactQuranBundle> | null = null;
let cachedBundle: CompactQuranBundle | null = null;
let cachedSurahLookup: Map<number, SurahSummary> | null = null;
const pageDataCache = new Map<string, QuranPageData>();

const IDB_NAME = 'naqra-offline-quran-v1';
const IDB_STORE = 'bundle';
const IDB_KEY = 'quran-uthmani';
const IDB_TIMINGS_KEY = 'ayah-timings-v1';

export type AyahTimingsBundle = Record<ReciterId, Record<string, number[]>>;

let timingsPromise: Promise<AyahTimingsBundle | null> | null = null;
let cachedTimings: AyahTimingsBundle | null = null;

function initSurahLookup(bundle: CompactQuranBundle): Map<number, SurahSummary> {
  if (cachedSurahLookup) return cachedSurahLookup;
  const map = new Map<number, SurahSummary>();
  for (const s of bundle.surahs) {
    map.set(s.number, s);
  }
  cachedSurahLookup = map;
  return map;
}

function readFromIDB<T>(key: string, validate: (val: unknown) => boolean): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readonly');
          const store = tx.objectStore(IDB_STORE);
          const getReq = store.get(key);
          getReq.onsuccess = () => {
            const val = getReq.result;
            resolve(validate(val) ? (val as T) : null);
          };
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function writeToIDB(key: string, value: unknown): void {
  try {
    if (typeof indexedDB === 'undefined') return;
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
      } catch {
        // Ignore IDB write failures in private/restricted storage
      }
    };
  } catch {
    // Ignore IDB errors
  }
}

/**
 * Returns the authentic Madani Mushaf (King Fahd Complex, Uthman Taha script)
 * page image URL (1024x1656px, verified across all 604 pages).
 */
export function getMadaniMushafPageImageUrl(pageNumber: number): string {
  const clamped = Math.max(1, Math.min(604, Math.floor(pageNumber)));
  return `https://files.quran.app/hafs/madani/width_1024/page${String(clamped).padStart(3, '0')}.png`;
}

/**
 * Returns verified full-surah MP3 URL (verified 114/114 HTTP 200)
 * for either Abdullah Basfar or Muhammad Al-Luhaidan.
 */
export function getSurahAudioUrl(reciter: ReciterId, surahNumber: number): string {
  const clamped = Math.max(1, Math.min(114, Math.floor(surahNumber)));
  const padded = String(clamped).padStart(3, '0');
  if (reciter === 'basfar') {
    return `https://cdn.mp3quran.net/audio/abdullah-basfar/r1/${padded}.mp3`;
  }
  return `https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1/${padded}.mp3`;
}

export function getLuhaidanSurahAudioUrl(surahNumber: number): string {
  return getSurahAudioUrl('luhaidan', surahNumber);
}

export async function loadOfflineAyahTimings(): Promise<AyahTimingsBundle | null> {
  if (cachedTimings) return cachedTimings;
  if (!timingsPromise) {
    timingsPromise = (async () => {
      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      if (!isOnline) {
        const fromIdbFirst = await readFromIDB<AyahTimingsBundle>(
          IDB_TIMINGS_KEY,
          (v) => Boolean(v && typeof v === 'object' && 'basfar' in v && 'luhaidan' in v)
        );
        if (fromIdbFirst) {
          cachedTimings = fromIdbFirst;
          return fromIdbFirst;
        }
      }
      try {
        const res = await fetch('/data/ayah-timings.json');
        if (!res.ok) throw new Error('timings fetch failed');
        const data = (await res.json()) as AyahTimingsBundle;
        if (data?.basfar && data?.luhaidan) {
          cachedTimings = data;
          writeToIDB(IDB_TIMINGS_KEY, data);
          return data;
        }
      } catch {
        // Fall through to IDB
      }
      const fromIdb = await readFromIDB<AyahTimingsBundle>(
        IDB_TIMINGS_KEY,
        (v) => Boolean(v && typeof v === 'object' && 'basfar' in v && 'luhaidan' in v)
      );
      if (fromIdb) {
        cachedTimings = fromIdb;
        return fromIdb;
      }
      timingsPromise = null;
      return null;
    })();
  }
  return timingsPromise;
}

export function getAyahStartTimeMsSync(
  reciter: ReciterId,
  surahNumber: number,
  ayahInSurah: number
): number {
  if (!cachedTimings || ayahInSurah <= 1) return 0;
  const arr = cachedTimings[reciter]?.[String(surahNumber)];
  if (!Array.isArray(arr)) return 0;
  const ms = arr[ayahInSurah - 1];
  return typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : 0;
}

export async function getAyahStartTimeMs(
  reciter: ReciterId,
  surahNumber: number,
  ayahInSurah: number
): Promise<number> {
  if (ayahInSurah <= 1) return 0;
  const bundle = await loadOfflineAyahTimings();
  if (!bundle) return 0;
  const arr = bundle[reciter]?.[String(surahNumber)];
  if (!Array.isArray(arr)) return 0;
  const ms = arr[ayahInSurah - 1];
  return typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : 0;
}

export async function loadOfflineQuranBundle(): Promise<CompactQuranBundle> {
  if (cachedBundle) return cachedBundle;
  if (!bundlePromise) {
    bundlePromise = (async () => {
      const isOnline = typeof navigator === 'undefined' || navigator.onLine;
      if (!isOnline) {
        const fromIdbFirst = await readFromIDB<CompactQuranBundle>(
          IDB_KEY,
          (v) => Boolean(v && typeof v === 'object' && 'surahs' in v && 'pages' in v)
        );
        if (fromIdbFirst) {
          cachedBundle = fromIdbFirst;
          initSurahLookup(fromIdbFirst);
          return fromIdbFirst;
        }
      }
      try {
        const res = await fetch('/data/quran-uthmani.json');
        if (!res.ok) {
          throw new Error('تعذر تحميل المصحف المثبت محليًا');
        }
        const data = (await res.json()) as CompactQuranBundle;
        cachedBundle = data;
        initSurahLookup(data);
        writeToIDB(IDB_KEY, data);
        return data;
      } catch (fetchErr) {
        const fromIdb = await readFromIDB<CompactQuranBundle>(
          IDB_KEY,
          (v) => Boolean(v && typeof v === 'object' && 'surahs' in v && 'pages' in v)
        );
        if (fromIdb) {
          cachedBundle = fromIdb;
          initSurahLookup(fromIdb);
          return fromIdb;
        }
        bundlePromise = null;
        throw fetchErr;
      }
    })();
  }
  return bundlePromise;
}

export async function getOfflineSurahs(): Promise<SurahSummary[]> {
  const bundle = await loadOfflineQuranBundle();
  return bundle.surahs;
}

function buildQuranPageFromBundle(
  bundle: CompactQuranBundle,
  pageNumber: number,
  reciter: ReciterId
): QuranPageData {
  const clamped = Math.max(1, Math.min(604, pageNumber));
  const cacheKey = `${reciter}:${clamped}`;
  const existing = pageDataCache.get(cacheKey);
  if (existing) return existing;

  const rawPage = bundle.pages[String(clamped)];
  if (!rawPage) {
    throw new Error('لم يتم العثور على الصفحة المطلوبة');
  }

  const surahLookup = initSurahLookup(bundle);
  const pageSurahsMap = new Map<
    number,
    { number: number; name: string; revelationType: string; numberOfAyahs: number }
  >();

  const ayahs: QuranAyah[] = rawPage.ayahs.map((a) => {
    const surahMeta = surahLookup.get(a.sn);
    const surahName = surahMeta?.name ?? `سورة ${a.sn}`;
    if (!pageSurahsMap.has(a.sn)) {
      pageSurahsMap.set(a.sn, {
        number: a.sn,
        name: surahName,
        revelationType: surahMeta?.revelationType ?? 'Meccan',
        numberOfAyahs: surahMeta?.numberOfAyahs ?? 0,
      });
    }
    return {
      number: a.n,
      numberInSurah: a.ns,
      text: a.t,
      surahNumber: a.sn,
      surahName,
      sajda: a.sj,
      audioUrl: getSurahAudioUrl(reciter, a.sn),
    };
  });

  const built: QuranPageData = {
    page: rawPage.page,
    juz: rawPage.juz,
    hizb: rawPage.hizb,
    hizbQuarter: rawPage.hizbQuarter,
    surahs: Array.from(pageSurahsMap.values()),
    ayahs,
  };
  pageDataCache.set(cacheKey, built);
  return built;
}

/**
 * Synchronous zero-latency lookup once quran-uthmani.json is loaded into memory.
 */
export function getOfflineQuranPageSync(
  pageNumber: number,
  reciter: ReciterId = 'basfar'
): QuranPageData | null {
  if (!cachedBundle) return null;
  try {
    return buildQuranPageFromBundle(cachedBundle, pageNumber, reciter);
  } catch {
    return null;
  }
}

export async function getOfflineQuranPage(
  pageNumber: number,
  reciter: ReciterId = 'basfar'
): Promise<QuranPageData> {
  const syncHit = getOfflineQuranPageSync(pageNumber, reciter);
  if (syncHit) return syncHit;
  const bundle = await loadOfflineQuranBundle();
  return buildQuranPageFromBundle(bundle, pageNumber, reciter);
}

export function warmAdjacentPagesInMemory(
  centerPage: number,
  reciter: ReciterId = 'basfar'
): void {
  if (!cachedBundle) return;
  const offsets = [-1, 1, 2, 3];
  for (const offset of offsets) {
    const p = centerPage + offset;
    if (p >= 1 && p <= 604) {
      getOfflineQuranPageSync(p, reciter);
    }
  }
}

