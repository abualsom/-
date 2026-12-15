import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DAILY_WIRD_POINTS,
  POINTS_PER_PAGE,
  useAppState,
  VALID_PLAYBACK_RATES,
} from '../context/AppStateContext';
import {
  getAyahStartTimeMs,
  getAyahStartTimeMsSync,
  getMadaniMushafPageImageUrl,
  getOfflineQuranPage,
  getOfflineQuranPageSync,
  getOfflineSurahs,
  getSurahAudioUrl,
  loadOfflineAyahTimings,
  RECITERS,
  warmAdjacentPagesInMemory,
} from '../lib/offlineQuran';
import {
  getCachedSurahBlobUrlSync,
  getSurahTotalBytesSync,
  hydrateCachedSurahBlobUrl,
  pinActiveAudioKey,
  preloadSurahAudio,
  warmAudioByteRange,
} from '../lib/audioPreloader';
import { useBackHandler } from '../lib/backNavigation';
import type {
  PlaybackRateOption,
  QuranAyah,
  QuranPageData,
  ReciterId,
  SurahSummary,
} from '../types/app';

const PAGE_READ_DWELL_MS = 4000;

function applyAudioSpeed(
  audio: HTMLAudioElement,
  rate: number,
  initializeDefaults = false
) {
  try {
    if (initializeDefaults) {
      const media = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      media.preservesPitch = true;
      media.mozPreservesPitch = true;
      media.webkitPreservesPitch = true;
      audio.defaultPlaybackRate = rate;
    }
    if (audio.playbackRate !== rate) {
      audio.playbackRate = rate;
    }
  } catch {
    // Ignore unsupported browser property
  }
}

function getBufferedAheadSeconds(audio: HTMLAudioElement): number {
  try {
    const t = audio.currentTime || 0;
    const ranges = audio.buffered;
    for (let i = 0; i < ranges.length; i++) {
      const start = ranges.start(i);
      const end = ranges.end(i);
      if (t >= start - 0.15 && t <= end) {
        return Math.max(0, end - t);
      }
    }
  } catch {
    // Ignore buffered inspection errors
  }
  return 0;
}

const BASMALA_PREFIX = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ';
const OFFLINE_LAST_PAGE_KEY = 'naqra-offline-last-page';
const loadedMadaniImgCache = new Set<string>();

function toArabicNum(n: number): string {
  return n.toLocaleString('ar-EG');
}

function readOfflineLastPage(): number {
  try {
    const raw = Number.parseInt(localStorage.getItem(OFFLINE_LAST_PAGE_KEY) || '1', 10);
    if (Number.isFinite(raw) && raw >= 1 && raw <= 604) return raw;
  } catch {
    // Ignore storage issues
  }
  return 1;
}

interface SurahSection {
  surahNumber: number;
  surahName: string;
  startsHere: boolean;
  showBasmala: boolean;
  ayahs: QuranAyah[];
}

/**
 * Renders the authentic offline Uthmani Mushaf page text inside a fixed zero-scroll viewport,
 * automatically binary-searching fontSize + lineHeight so all ayahs fit 100% with zero clipping.
 */
function OfflineMushafTextPage({
  sections,
  isZenFullscreen,
  onRetryImage,
}: {
  sections: SurahSection[];
  isZenFullscreen: boolean;
  onRetryImage: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [fontSizePx, setFontSizePx] = useState<number>(17);
  const [lineHeightVal, setLineHeightVal] = useState<number>(1.8);

  const fitTextToContainer = useCallback(() => {
    const container = containerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const maxH = container.clientHeight;
    const maxW = container.clientWidth;
    if (maxH <= 0 || maxW <= 0) return;

    const baseLineHeight = (px: number) =>
      px <= 13 ? 1.5 : px <= 16 ? 1.65 : isZenFullscreen ? 1.76 : 1.8;

    let low = 10;
    let high = isZenFullscreen ? 46 : 24;
    let best = 10;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const lh = baseLineHeight(mid);
      content.style.fontSize = `${mid}px`;
      content.style.lineHeight = String(lh);

      if (content.scrollHeight <= maxH && content.scrollWidth <= maxW) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    let finalLh = baseLineHeight(best);
    content.style.fontSize = `${best}px`;
    content.style.lineHeight = String(finalLh);

    // In fullscreen mode, expand lineHeight smoothly when extra vertical space exists
    // so pages span naturally from top to bottom edge without empty margins or clipping.
    if (isZenFullscreen && content.scrollHeight < maxH * 0.92) {
      let lhLow = finalLh;
      let lhHigh = 2.45;
      for (let step = 0; step < 8; step++) {
        const lhMid = (lhLow + lhHigh) / 2;
        content.style.lineHeight = lhMid.toFixed(3);
        if (content.scrollHeight <= maxH && content.scrollWidth <= maxW) {
          finalLh = Number(lhMid.toFixed(3));
          lhLow = lhMid;
        } else {
          lhHigh = lhMid;
        }
      }
      content.style.lineHeight = String(finalLh);
    }

    setFontSizePx(best);
    setLineHeightVal(finalLh);
  }, [isZenFullscreen]);

  useLayoutEffect(() => {
    fitTextToContainer();
  }, [sections, fitTextToContainer]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onResize = () => fitTextToContainer();
    window.addEventListener('resize', onResize);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize);
      observer.observe(container);
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(onResize);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [fitTextToContainer]);

  return (
    <div
      className={`flex h-full w-full flex-col overflow-hidden ${
        isZenFullscreen ? 'px-3.5 sm:px-6' : 'px-3 py-1 sm:px-5 sm:py-2'
      }`}
      style={
        isZenFullscreen
          ? {
              paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
              paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
            }
          : undefined
      }
    >
      {!isZenFullscreen && (
        <div className="flex shrink-0 items-center justify-between pb-1 text-[10px] text-[var(--mushaf-meta)]">
          <span>نسخة عثمانية محلية (تعمل دون اتصال)</span>
          <button
            type="button"
            onClick={onRetryImage}
            className="font-bold underline cursor-pointer"
          >
            تحديث الصورة
          </button>
        </div>
      )}

      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 items-center justify-center overflow-hidden"
      >
        <div
          ref={contentRef}
          dir="rtl"
          className="w-full font-quran text-[var(--mushaf-text)]"
          style={{
            fontSize: `${fontSizePx}px`,
            lineHeight: lineHeightVal,
          }}
        >
          {sections.map((sec) => (
            <div
              key={`${sec.surahNumber}-${sec.ayahs[0]?.number}`}
              className={isZenFullscreen ? 'mb-2 last:mb-0' : 'mb-1.5 last:mb-0'}
            >
              {sec.startsHere && (
                <p className="mb-1 rounded-lg bg-[var(--mushaf-header-bg)] py-0.5 text-center font-quran text-[1.06em] font-bold text-[var(--mushaf-header-text)]">
                  {sec.surahName}
                </p>
              )}
              {sec.showBasmala && (
                <p className="mb-1 text-center font-quran text-[0.94em] text-[var(--mushaf-text)]">
                  بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                </p>
              )}
              <div className="text-justify [text-align-last:center]">
                {sec.ayahs.map((ayah) => {
                  let cleanText = ayah.text;
                  if (
                    sec.showBasmala &&
                    ayah.numberInSurah === 1 &&
                    cleanText.startsWith(BASMALA_PREFIX)
                  ) {
                    cleanText = cleanText.slice(BASMALA_PREFIX.length);
                  }
                  return (
                    <span key={ayah.number} className="inline">
                      {cleanText}{' '}
                      <span className="mx-0.5 inline-block text-[0.82em] font-bold text-[var(--mushaf-ayah-num)]">
                        ﴿{toArabicNum(ayah.numberInSurah)}﴾
                      </span>{' '}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReadingView({
  onBack,
  offlineOnly = false,
}: {
  onBack: () => void;
  offlineOnly?: boolean;
}) {
  const {
    state,
    currentDateKey,
    reciter,
    setReciter,
    playbackRate,
    setPlaybackRate,
    visitReadingPage,
    completeReadingPage,
    completeDailyReading,
  } = useAppState();
  const playbackRateRef = useRef<PlaybackRateOption>(playbackRate);
  playbackRateRef.current = playbackRate;

  const [currentPage, setCurrentPage] = useState<number>(() =>
    offlineOnly ? readOfflineLastPage() : state.lastReadPage || 1
  );
  const initialSyncPage = useMemo(
    () => getOfflineQuranPageSync(currentPage, reciter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [pageData, setPageData] = useState<QuranPageData | null>(initialSyncPage);
  const [loadingMeta, setLoadingMeta] = useState<boolean>(() => !initialSyncPage);
  const [errorMeta, setErrorMeta] = useState<string | null>(null);

  // Pure fullscreen mode toggled exclusively via double-tap / double-click
  const [isZenFullscreen, setIsZenFullscreen] = useState<boolean>(false);

  // Madani Mushaf PNG image status (instant true if already preloaded/cached in RAM)
  const [imgLoaded, setImgLoaded] = useState<boolean>(() =>
    loadedMadaniImgCache.has(getMadaniMushafPageImageUrl(currentPage))
  );
  const [imgError, setImgError] = useState<boolean>(false);
  const [imgReloadNonce, setImgReloadNonce] = useState<number>(0);

  // Surah / Page jumper modal
  const [showJumper, setShowJumper] = useState(false);
  const [surahs, setSurahs] = useState<SurahSummary[]>([]);
  const [surahQuery, setSurahQuery] = useState('');
  const [jumpPageInput, setJumpPageInput] = useState('');

  // Top-bar Audio Playback (Abdullah Basfar & Muhammad Al-Luhaidan, starting at current page's first Ayah)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const nextAudioPrewarmRef = useRef<HTMLAudioElement | null>(null);
  const unmuteTimerRef = useRef<number | null>(null);
  const rebufferTimerRef = useRef<number | null>(null);
  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(
    () => initialSyncPage?.surahs[0]?.number || 1
  );
  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(false);
  const [isAudioBuffering, setIsAudioBuffering] = useState<boolean>(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  // Completion & Feedback states
  const completingDailyRef = useRef<boolean>(false);
  const [completingDaily, setCompletingDaily] = useState<boolean>(false);
  const [completedDailyLocalDate, setCompletedDailyLocalDate] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  // Swipe & double-tap gesture refs
  const touchStartRef = useRef<{ x: number; y: number; ignored: boolean } | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; ignored: boolean } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastTouchToggleMsRef = useRef<number>(0);

  // Android hardware back handlers inside Mushaf
  useBackHandler(showJumper, () => setShowJumper(false), 30);
  useBackHandler(isZenFullscreen, () => setIsZenFullscreen(false), 25);

  const showToast = useCallback((msg: string) => {
    setFeedbackBanner(msg);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedbackBanner(null);
    }, 3400);
  }, []);

  useEffect(() => {
    loadOfflineAyahTimings().catch(() => undefined);
    return () => {
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const stopAudio = useCallback(() => {
    if (unmuteTimerRef.current) {
      window.clearTimeout(unmuteTimerRef.current);
      unmuteTimerRef.current = null;
    }
    if (rebufferTimerRef.current) {
      window.clearInterval(rebufferTimerRef.current);
      rebufferTimerRef.current = null;
    }
    if (nextAudioPrewarmRef.current) {
      nextAudioPrewarmRef.current.pause();
      nextAudioPrewarmRef.current.removeAttribute('src');
      nextAudioPrewarmRef.current.load();
      nextAudioPrewarmRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.oncanplay = null;
      audioRef.current.oncanplaythrough = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.onseeked = null;
      audioRef.current.onwaiting = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onprogress = null;
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
      audioRef.current = null;
    }
    pinActiveAudioKey(null, null);
    setIsAudioPlaying(false);
    setIsAudioBuffering(false);
  }, []);

  const visitReadingPageRef = useRef(visitReadingPage);
  visitReadingPageRef.current = visitReadingPage;

  // Instant synchronous lookup when bundle is in memory + silent background preloading
  useEffect(() => {
    let active = true;
    const baseImgUrl = getMadaniMushafPageImageUrl(currentPage);
    const alreadyCachedImg = imgReloadNonce === 0 && loadedMadaniImgCache.has(baseImgUrl);

    setErrorMeta(null);
    setImgLoaded(alreadyCachedImg);
    setImgError(false);

    if (offlineOnly) {
      try {
        localStorage.setItem(OFFLINE_LAST_PAGE_KEY, String(currentPage));
      } catch {
        // Ignore storage issues
      }
    }

    const syncPage = getOfflineQuranPageSync(currentPage, reciter);
    if (syncPage) {
      setPageData(syncPage);
      setLoadingMeta(false);
      if (syncPage.surahs.length > 0) {
        setSelectedSurahNum((prev) =>
          syncPage.surahs.some((s) => s.number === prev) ? prev : syncPage.surahs[0].number
        );
      }
      warmAdjacentPagesInMemory(currentPage, reciter);
      if (!offlineOnly) {
        visitReadingPageRef.current(currentPage, { recordRead: false });
      }
    } else {
      setLoadingMeta(true);
      getOfflineQuranPage(currentPage, reciter)
        .then((data) => {
          if (!active) return;
          setPageData(data);
          if (data.surahs.length > 0) {
            setSelectedSurahNum((prev) =>
              data.surahs.some((s) => s.number === prev) ? prev : data.surahs[0].number
            );
          }
          warmAdjacentPagesInMemory(currentPage, reciter);
          if (!offlineOnly) {
            visitReadingPageRef.current(currentPage, { recordRead: false });
          }
        })
        .catch((err) => {
          if (!active) return;
          setErrorMeta(err instanceof Error ? err.message : 'تعذر قراءة بيانات الصفحة.');
        })
        .finally(() => {
          if (active) setLoadingMeta(false);
        });
    }

    // Offline fast path: skip network <img> immediately unless present in RAM or CacheStorage
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (!isOnline && !alreadyCachedImg) {
      setImgError(true);
      if (typeof caches !== 'undefined') {
        caches
          .match(baseImgUrl)
          .then((matched) => {
            if (active && matched) {
              setImgError(false);
            }
          })
          .catch(() => undefined);
      }
    }

    // Preload adjacent Madani Mushaf pages (ahead & behind) when online so page turns are 0ms
    if (typeof Image !== 'undefined' && isOnline) {
      const neighborOffsets = [1, 2, 3, -1];
      for (const offset of neighborOffsets) {
        const targetPage = currentPage + offset;
        if (targetPage < 1 || targetPage > 604) continue;
        const url = getMadaniMushafPageImageUrl(targetPage);
        if (loadedMadaniImgCache.has(url)) continue;
        const img = new Image();
        img.onload = () => {
          loadedMadaniImgCache.add(url);
        };
        img.src = url;
      }
    }

    return () => {
      active = false;
    };
  }, [currentPage, reciter, offlineOnly, imgReloadNonce]);

  // Verify genuine page reading via active visible dwell (>= 4 seconds on the page)
  useEffect(() => {
    if (offlineOnly) return;
    let timerId: number | null = null;
    let verified = false;

    const scheduleDwellCheck = () => {
      if (verified) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
          return;
        }
        verified = true;
        visitReadingPageRef.current(currentPage, { recordRead: true });
      }, PAGE_READ_DWELL_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        scheduleDwellCheck();
      } else if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    scheduleDwellCheck();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentPage, offlineOnly]);

  // Update active audio playback speed live without restarting or resetting pitch pipeline
  useEffect(() => {
    if (audioRef.current) {
      applyAudioSpeed(audioRef.current, playbackRate, false);
    }
  }, [playbackRate]);

  // Proactively preload the active surah audio so playback & higher speeds start from local cache with zero stuttering
  useEffect(() => {
    if (!selectedSurahNum) return;
    const timer = window.setTimeout(() => {
      void preloadSurahAudio(reciter, selectedSurahNum);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [reciter, selectedSurahNum]);

  useEffect(() => {
    return () => stopAudio();
  }, [stopAudio]);

  useEffect(() => {
    if (!showJumper || surahs.length > 0) return;
    getOfflineSurahs()
      .then((list) => setSurahs(list))
      .catch(() => undefined);
  }, [showJumper, surahs.length]);

  /**
   * Plays Surah audio starting from the exact first visible ayah of that surah on the currently open page,
   * keeping audio.play() synchronous inside the user gesture, preferring RAM/CacheStorage blob URLs,
   * and cushioning rebuffers cleanly at 1.25x-2x playback speeds.
   */
  const playSurahFromAyah = useCallback(
    (surahNum: number, targetReciter: ReciterId = reciter, startAyahInSurah = 1) => {
      const clampedSurah = Math.max(1, Math.min(114, surahNum));
      const clampedAyah = Math.max(1, startAyahInSurah);
      const syncBlobUrl = getCachedSurahBlobUrlSync(targetReciter, clampedSurah);
      const isOnline = typeof navigator === 'undefined' || navigator.onLine;

      if (!isOnline && !syncBlobUrl) {
        setAudioNotice(
          'التلاوة الصوتية تتطلب اتصالًا بالإنترنت للسور غير المحفوظة مؤقتًا، بينما المصحف الكامل (٦٠٤ صفحة) يعمل دون نت.'
        );
        return;
      }

      setAudioNotice(null);
      stopAudio();
      pinActiveAudioKey(targetReciter, clampedSurah);

      const audioUrl = getSurahAudioUrl(targetReciter, clampedSurah);
      const audioSrc = syncBlobUrl || audioUrl;
      const audio = new Audio(audioSrc);
      audio.preload = 'auto';
      applyAudioSpeed(audio, playbackRateRef.current, true);
      audioRef.current = audio;
      setSelectedSurahNum(clampedSurah);
      setIsAudioPlaying(true);
      setIsAudioBuffering(!syncBlobUrl);

      // Kick off silent CacheStorage hydration / preload for next time (without interrupting active stream)
      if (!syncBlobUrl) {
        void hydrateCachedSurahBlobUrl(targetReciter, clampedSurah);
        void preloadSurahAudio(targetReciter, clampedSurah);
      }

      let syncMs = getAyahStartTimeMsSync(targetReciter, clampedSurah, clampedAyah);
      let seekApplied = false;
      let isRebufferingPause = false;
      let nextSurahPreloaded = false;
      let nextAudioWarmed = false;
      let lastByteWarmMs = 0;

      if (clampedAyah > 1 && syncMs > 0) {
        // Mute transiently until metadata seek lands so Ayah 1 never leaks briefly
        audio.muted = true;
      }

      const clearRebufferLoop = () => {
        if (rebufferTimerRef.current) {
          window.clearInterval(rebufferTimerRef.current);
          rebufferTimerRef.current = null;
        }
        isRebufferingPause = false;
      };

      const applySeek = (sec: number) => {
        if (audioRef.current !== audio || seekApplied || sec <= 0) return;
        seekApplied = true;
        const duration = Number.isFinite(audio.duration) ? audio.duration : sec + 1;
        const safeSec = Math.max(0, Math.min(sec, Math.max(0, duration - 0.5)));

        // Warm byte range around the target ayah timestamp for very large surahs (> 24 MB)
        if (!syncBlobUrl && Number.isFinite(audio.duration) && audio.duration > 0) {
          const totalBytes = getSurahTotalBytesSync(targetReciter, clampedSurah);
          if (totalBytes && totalBytes > 0) {
            const targetByte = Math.floor((safeSec / audio.duration) * totalBytes);
            void warmAudioByteRange(targetReciter, clampedSurah, Math.max(0, targetByte - 256 * 1024));
          }
        }

        try {
          audio.currentTime = safeSec;
        } catch {
          audio.muted = false;
        }
        if (unmuteTimerRef.current) window.clearTimeout(unmuteTimerRef.current);
        unmuteTimerRef.current = window.setTimeout(() => {
          if (audioRef.current === audio) {
            audio.muted = false;
            setIsAudioBuffering(false);
          }
        }, 450);
      };

      const maybeWarmAhead = () => {
        if (audioRef.current !== audio) return;
        const bufferedAhead = getBufferedAheadSeconds(audio);

        if (!nextSurahPreloaded && clampedSurah < 114 && (syncBlobUrl || bufferedAhead >= 8)) {
          nextSurahPreloaded = true;
          void preloadSurahAudio(targetReciter, clampedSurah + 1);
        }

        // For large remote surahs (> 24 MB), keep prefetching 3 MB chunks ahead during faster playback
        if (!syncBlobUrl && Number.isFinite(audio.duration) && audio.duration > 0) {
          const leadThreshold = Math.max(10, 6 * playbackRateRef.current);
          const now = Date.now();
          if (bufferedAhead < leadThreshold && now - lastByteWarmMs > 4500) {
            const totalBytes = getSurahTotalBytesSync(targetReciter, clampedSurah);
            if (totalBytes && totalBytes > 0) {
              lastByteWarmMs = now;
              const futureSec = Math.min(audio.duration, audio.currentTime + bufferedAhead);
              const targetByte = Math.floor((futureSec / audio.duration) * totalBytes);
              void warmAudioByteRange(targetReciter, clampedSurah, targetByte);
            }
          }
        }

        // Near end of current surah, prepare a warm <audio> for the next surah so transition has 0ms gap
        if (
          !nextAudioWarmed &&
          clampedSurah < 114 &&
          Number.isFinite(audio.duration) &&
          audio.duration > 0
        ) {
          const remainingRealSeconds =
            (audio.duration - audio.currentTime) / Math.max(1, playbackRateRef.current);
          if (remainingRealSeconds <= 22) {
            nextAudioWarmed = true;
            const nextSrc =
              getCachedSurahBlobUrlSync(targetReciter, clampedSurah + 1) ||
              getSurahAudioUrl(targetReciter, clampedSurah + 1);
            const warmNext = new Audio(nextSrc);
            warmNext.preload = 'auto';
            nextAudioPrewarmRef.current = warmNext;
          }
        }
      };

      audio.onloadedmetadata = () => {
        if (audioRef.current !== audio) return;
        applyAudioSpeed(audio, playbackRateRef.current, false);
        if (clampedAyah > 1) {
          if (syncMs > 0) {
            applySeek(syncMs / 1000);
          } else {
            getAyahStartTimeMs(targetReciter, clampedSurah, clampedAyah)
              .then((fetchedMs) => {
                if (audioRef.current !== audio) return;
                syncMs = fetchedMs;
                if (fetchedMs > 0) {
                  applySeek(fetchedMs / 1000);
                } else {
                  audio.muted = false;
                }
              })
              .catch(() => {
                if (audioRef.current === audio) audio.muted = false;
              });
          }
        }
      };

      audio.onseeked = () => {
        if (audioRef.current !== audio) return;
        applyAudioSpeed(audio, playbackRateRef.current, false);
        if (unmuteTimerRef.current) {
          window.clearTimeout(unmuteTimerRef.current);
          unmuteTimerRef.current = null;
        }
        audio.muted = false;
        setIsAudioBuffering(false);
      };

      audio.oncanplay = () => {
        if (audioRef.current !== audio) return;
        applyAudioSpeed(audio, playbackRateRef.current, false);
        if (clampedAyah <= 1 || seekApplied || syncMs <= 0) {
          audio.muted = false;
          if (!isRebufferingPause) {
            setIsAudioBuffering(false);
          }
        }
      };

      audio.oncanplaythrough = () => {
        if (audioRef.current !== audio) return;
        setIsAudioBuffering(false);
      };

      audio.ontimeupdate = maybeWarmAhead;
      audio.onprogress = maybeWarmAhead;

      audio.onwaiting = () => {
        if (audioRef.current !== audio) return;
        setIsAudioBuffering(true);
        // At faster playback speeds over slower connections, cushion buffer ahead instead of rapid micro-stutters
        if (
          !syncBlobUrl &&
          playbackRateRef.current > 1 &&
          !isRebufferingPause &&
          (clampedAyah <= 1 || seekApplied || syncMs <= 0)
        ) {
          const desiredLead = Math.min(5.5, 2.4 * playbackRateRef.current);
          const ahead = getBufferedAheadSeconds(audio);
          if (ahead < desiredLead && audio.readyState < 4) {
            isRebufferingPause = true;
            const startedAt = Date.now();
            try {
              audio.pause();
            } catch {
              // Ignore pause errors
            }
            if (rebufferTimerRef.current) {
              window.clearInterval(rebufferTimerRef.current);
            }
            rebufferTimerRef.current = window.setInterval(() => {
              if (audioRef.current !== audio) {
                clearRebufferLoop();
                return;
              }
              const readyLead = getBufferedAheadSeconds(audio);
              const timedOut = Date.now() - startedAt >= 2400;
              if (readyLead >= desiredLead || audio.readyState >= 4 || audio.ended || timedOut) {
                clearRebufferLoop();
                setIsAudioBuffering(false);
                if (!audio.ended) {
                  applyAudioSpeed(audio, playbackRateRef.current, false);
                  audio.play().catch(() => undefined);
                }
              }
            }, 220);
          }
        }
      };

      audio.onended = () => {
        if (audioRef.current !== audio) return;
        clearRebufferLoop();
        if (clampedSurah < 114) {
          playSurahFromAyah(clampedSurah + 1, targetReciter, 1);
        } else {
          stopAudio();
        }
      };

      audio.onerror = () => {
        if (audioRef.current !== audio) return;
        clearRebufferLoop();
        stopAudio();
        setAudioNotice('تعذر تحميل التلاوة الصوتية الآن. تأكد من الاتصال وحاول مجددًا.');
      };

      audio.play().catch((err) => {
        if (err && (err as { name?: string }).name === 'AbortError') return;
        if (audioRef.current === audio && !isRebufferingPause) {
          stopAudio();
          setAudioNotice('تعذر بدء الصوت تلقائيًا. اضغط زر استماع في الشريط العلوي.');
        }
      });
    },
    [reciter, stopAudio]
  );

  // Top-bar audio toggle — starts from the first ayah visible on the open page for the selected surah
  const handleTopBarAudioToggle = () => {
    if (isAudioPlaying) {
      stopAudio();
      return;
    }
    const targetSurah =
      selectedSurahNum && pageData?.surahs.some((s) => s.number === selectedSurahNum)
        ? selectedSurahNum
        : pageData?.surahs[0]?.number || 1;
    const firstAyahOnPage =
      pageData?.ayahs.find((a) => a.surahNumber === targetSurah)?.numberInSurah ?? 1;
    playSurahFromAyah(targetSurah, reciter, firstAyahOnPage);
  };

  const handleTopBarSurahSelect = (nextSurahNum: number) => {
    setSelectedSurahNum(nextSurahNum);
    if (isAudioPlaying) {
      const firstAyahOnPage =
        pageData?.ayahs.find((a) => a.surahNumber === nextSurahNum)?.numberInSurah ?? 1;
      playSurahFromAyah(nextSurahNum, reciter, firstAyahOnPage);
    }
  };

  const handleTopBarReciterChange = (nextReciter: ReciterId) => {
    setReciter(nextReciter);
    if (isAudioPlaying) {
      const targetSurah =
        selectedSurahNum && pageData?.surahs.some((s) => s.number === selectedSurahNum)
          ? selectedSurahNum
          : pageData?.surahs[0]?.number || 1;
      const firstAyahOnPage =
        pageData?.ayahs.find((a) => a.surahNumber === targetSurah)?.numberInSurah ?? 1;
      playSurahFromAyah(targetSurah, nextReciter, firstAyahOnPage);
    }
  };

  const goToPage = useCallback((pageNum: number) => {
    const clamped = Math.max(1, Math.min(604, pageNum));
    setCurrentPage(clamped);
  }, []);

  // Keyboard Left/Right arrows + Escape to exit fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isZenFullscreen) {
        setIsZenFullscreen(false);
        return;
      }
      if (showJumper) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToPage(currentPage + 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToPage(currentPage - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, goToPage, showJumper, isZenFullscreen]);

  // Touch & pointer swipe + double-tap fullscreen handlers:
  // Arabic RTL Mushaf book direction (matching validated RTL Tab swipe):
  // - Swipe RIGHT (deltaX > 48) => Next Page (currentPage + 1)
  // - Swipe LEFT (deltaX < -48) => Previous Page (currentPage - 1)
  // - Double-tap anywhere on Mushaf page => Toggle Pure Fullscreen (no buttons!)
  // - Single tap on Ayah/Page => NEVER triggers audio!
  const isInteractiveTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    return Boolean(target.closest('button, a, input, select, textarea'));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    touchStartRef.current = {
      x: t.clientX,
      y: t.clientY,
      ignored: isInteractiveTarget(e.target),
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.ignored || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const deltaX = t.clientX - start.x;
    const deltaY = t.clientY - start.y;

    // Horizontal page swipe (RTL book flow: drag right -> next page, drag left -> previous page)
    if (Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.15) {
      lastTapRef.current = null;
      if (deltaX > 0) {
        if (currentPage < 604) goToPage(currentPage + 1);
      } else {
        if (currentPage > 1) goToPage(currentPage - 1);
      }
      return;
    }

    // Pure tap (minimal finger movement) -> detect double-tap for pure fullscreen toggle
    if (Math.abs(deltaX) < 16 && Math.abs(deltaY) < 16) {
      const now = Date.now();
      const prev = lastTapRef.current;
      if (
        prev &&
        now - prev.time < 320 &&
        Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 44
      ) {
        lastTapRef.current = null;
        lastTouchToggleMsRef.current = now;
        setIsZenFullscreen((v) => !v);
      } else {
        lastTapRef.current = { time: now, x: t.clientX, y: t.clientY };
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ignored: isInteractiveTarget(e.target),
    };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.ignored) return;
    const deltaX = e.clientX - start.x;
    const deltaY = e.clientY - start.y;
    if (Math.abs(deltaX) < 56 || Math.abs(deltaX) <= Math.abs(deltaY) * 1.15) {
      return;
    }
    if (deltaX > 0) {
      if (currentPage < 604) goToPage(currentPage + 1);
    } else {
      if (currentPage > 1) goToPage(currentPage - 1);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (isInteractiveTarget(e.target)) return;
    if (Date.now() - lastTouchToggleMsRef.current < 450) return;
    setIsZenFullscreen((v) => !v);
  };

  const handleCompletePage = () => {
    if (offlineOnly) return;
    const pageSnapshot = currentPage;
    void completeReadingPage(pageSnapshot)
      .then((res) => {
        if (res.khatmahCompletedNow) {
          showToast(
            `مبارك! أتممت ختمة كاملة للقرآن الكريم (${toArabicNum(res.newKhatmahCount || 1)})! تقبّل الله منك.`
          );
        } else if (res.awarded) {
          showToast(
            `أُضيفت +${toArabicNum(res.pointsEarned)} نقطة لصفحة ${toArabicNum(pageSnapshot)} · مجموعك ${toArabicNum(res.newPoints)} نقطة`
          );
        } else if (res.alreadyCompleted) {
          showToast(`تم احتساب صفحة ${toArabicNum(pageSnapshot)} مسبقًا لليوم — انتقلنا للصفحة التالية.`);
        }
      })
      .catch(() => {
        showToast('تعذر حفظ النقاط الآن. ستتم المزامنة تلقائيًا عند استقرار الاتصال.');
      });
    if (pageSnapshot < 604) {
      goToPage(pageSnapshot + 1);
    }
  };

  const targetPages = Math.max(1, state.profile.dailyTargetPages);
  const completedCountToday = offlineOnly
    ? 0
    : new Set([...state.todayRewardedPages, ...state.todayPagesVisited]).size;
  const dailyGoalMet = !offlineOnly && completedCountToday >= targetPages;
  const isDailyCompleted =
    !offlineOnly &&
    (state.dailyDone ||
      state.pointsAwardedToday ||
      completedDailyLocalDate === currentDateKey);

  const handleFinishDaily = async () => {
    if (completingDailyRef.current || completingDaily || isDailyCompleted || offlineOnly) return;
    if (!dailyGoalMet) {
      showToast('تمهّل، اقرأ كامل الورد المقرر عليك أولاً');
      return;
    }
    completingDailyRef.current = true;
    setCompletingDaily(true);
    try {
      const res = await completeDailyReading();
      if (res.insufficientPages) {
        showToast('تمهّل، اقرأ كامل الورد المقرر عليك أولاً');
      } else if (res.awarded) {
        setCompletedDailyLocalDate(currentDateKey);
        showToast(
          `تقبّل الله طاعتك! أُضيفت +${toArabicNum(res.pointsEarned)} نقطة لورد اليوم ويمكنك مواصلة القراءة الإضافية بلا حدود.`
        );
      } else if (res.alreadyCompleted) {
        setCompletedDailyLocalDate(currentDateKey);
        showToast('تم احتساب ورد اليوم مسبقًا — واصل القراءة الإضافية لتكسب نقاطًا عن كل صفحة!');
      }
    } catch {
      showToast('تعذر تسجيل ورد اليوم الآن. تأكد من الاتصال وحاول مجددًا.');
    } finally {
      completingDailyRef.current = false;
      setCompletingDaily(false);
    }
  };

  // Offline Uthmani text sections
  const fallbackSurahSections = useMemo<SurahSection[]>(() => {
    if (!pageData) return [];
    const sections: SurahSection[] = [];

    for (const ayah of pageData.ayahs) {
      let current = sections[sections.length - 1];
      if (!current || current.surahNumber !== ayah.surahNumber) {
        const startsHere = ayah.numberInSurah === 1;
        current = {
          surahNumber: ayah.surahNumber,
          surahName: ayah.surahName,
          startsHere,
          showBasmala: startsHere && ayah.surahNumber !== 1 && ayah.surahNumber !== 9,
          ayahs: [],
        };
        sections.push(current);
      }
      current.ayahs.push(ayah);
    }
    return sections;
  }, [pageData]);

  const filteredSurahs = useMemo(() => {
    const q = surahQuery.trim();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        s.name.includes(q) ||
        s.englishName.toLowerCase().includes(q.toLowerCase()) ||
        String(s.number) === q
    );
  }, [surahs, surahQuery]);

  const pageAlreadyRewardedToday = !offlineOnly && state.todayRewardedPages.includes(currentPage);
  const mushafImgUrl = `${getMadaniMushafPageImageUrl(currentPage)}${
    imgReloadNonce > 0 ? `?r=${imgReloadNonce}` : ''
  }`;
  const currentSurahLabel =
    pageData?.surahs.map((s) => s.name).join(' · ') || 'المصحف العثماني';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-40 flex h-dvh w-screen flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none"
    >
      {/* Top Bar (hidden cleanly in Pure Double-Tap Fullscreen Mode) */}
      {!isZenFullscreen && (
        <header className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-1.5 px-2 sm:gap-2 sm:px-4">
            {/* Right zone: Back + Page title */}
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  onBack();
                }}
                aria-label="العودة للرئيسية"
                className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                  {currentSurahLabel}
                </p>
                <p className="text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
                  {pageData
                    ? `الجزء ${toArabicNum(pageData.juz)} · ص ${toArabicNum(currentPage)} / ٦٠٤`
                    : `ص ${toArabicNum(currentPage)} / ٦٠٤`}
                </p>
              </div>
            </div>

            {/* Center/Left zone: EXCLUSIVE Top-Bar Audio Controls (Multi-Surah + Reciter + Speed + Play) + Index */}
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {pageData && pageData.surahs.length > 1 && (
                <select
                  value={selectedSurahNum}
                  onChange={(e) => handleTopBarSurahSelect(Number(e.target.value))}
                  aria-label="اختيار السورة للتلاوة"
                  className="h-9 sm:h-10 max-w-[68px] sm:max-w-[120px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 sm:px-2 text-[11px] sm:text-xs font-bold text-[var(--text-primary)]"
                >
                  {pageData.surahs.map((s) => (
                    <option key={s.number} value={s.number}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={reciter}
                onChange={(e) => handleTopBarReciterChange(e.target.value as ReciterId)}
                aria-label="اختيار القارئ"
                className="h-9 sm:h-10 max-w-[78px] sm:max-w-[130px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 sm:px-2.5 text-[11px] sm:text-xs font-bold text-[var(--text-primary)]"
              >
                {RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.shortName}
                  </option>
                ))}
              </select>

              <select
                dir="ltr"
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value) as PlaybackRateOption)}
                aria-label="سرعة التلاوة"
                title="سرعة التلاوة"
                className="h-9 sm:h-10 w-[50px] sm:w-[60px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1 text-center text-[11px] sm:text-xs font-extrabold text-[var(--text-accent)] tabular-nums cursor-pointer"
              >
                {VALID_PLAYBACK_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleTopBarAudioToggle}
                disabled={loadingMeta}
                aria-label={isAudioPlaying ? 'إيقاف التلاوة' : 'تشغيل التلاوة من أول آية في الصفحة'}
                className="inline-flex h-9 sm:h-10 items-center gap-1 rounded-xl bg-[var(--accent)] px-2 sm:px-3 text-[11px] sm:text-xs font-extrabold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {isAudioBuffering && isAudioPlaying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isAudioPlaying ? (
                  <Pause className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )}
                <span>{isAudioPlaying ? 'إيقاف' : 'استماع'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowJumper(true)}
                aria-label="فهرس السور والصفحات"
                className="inline-flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] sm:px-3 text-xs font-extrabold text-[var(--text-accent)] hover:bg-[var(--bg-accent-soft-hover)] whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="h-4 w-4" />
                <span className="hidden sm:inline">الفهرس</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Audio / Feedback Toast Strip (hidden in pure fullscreen mode) */}
      {!isZenFullscreen && (audioNotice || feedbackBanner) && (
        <div className="pointer-events-none fixed top-16 right-0 left-0 z-50 flex justify-center px-3">
          <div className="pointer-events-auto max-w-md rounded-xl border border-[var(--border-gold)] bg-[var(--bg-gold-soft)] px-3.5 py-2 text-center text-xs font-bold text-[var(--text-gold)] shadow-lg">
            {audioNotice || feedbackBanner}
          </div>
        </div>
      )}

      {/* Fullscreen Zero-Scroll Mushaf Canvas (Double-tap toggles pure fullscreen) */}
      <main
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        style={{ touchAction: 'none' }}
        className={`relative min-h-0 flex-1 overflow-hidden flex items-stretch justify-center ${
          isZenFullscreen ? 'p-0 bg-[var(--mushaf-bg)]' : 'px-1.5 py-1.5 sm:px-4 sm:py-2.5'
        }`}
      >
        {/* Theme-Reactive Mushaf Paper Frame */}
        <div
          className={`relative flex h-full w-full flex-col overflow-hidden bg-[var(--mushaf-bg)] text-[var(--mushaf-text)] ${
            isZenFullscreen
              ? 'max-w-3xl mx-auto rounded-none border-0'
              : 'max-w-2xl rounded-2xl border border-[var(--mushaf-border)] shadow-md'
          }`}
        >
          {/* Top Inner Madani Paper Bar (hidden in pure fullscreen) */}
          {!isZenFullscreen && (
            <div className="flex h-6 shrink-0 items-center justify-between border-b border-[var(--mushaf-divider)] px-3 text-[10px] font-bold text-[var(--mushaf-meta)]">
              <span className="truncate">
                {pageData
                  ? `الجزء ${toArabicNum(pageData.juz)} · الحزب ${toArabicNum(pageData.hizb)}`
                  : 'مصحف المدينة'}
              </span>
              <span className="truncate">مصحف المدينة النبوية · عثمان طه</span>
            </div>
          )}

          {/* Mushaf Image / Instant Local Uthmani Viewport (Zero blocking delay) */}
          <div
            className={`relative min-h-0 flex-1 flex items-center justify-center overflow-hidden ${
              isZenFullscreen ? 'p-0' : 'p-1 sm:p-2'
            }`}
          >
            {errorMeta && !pageData ? (
              <div className="flex flex-col items-center justify-center gap-3 p-4 text-center">
                <p className="text-xs font-bold text-[var(--text-danger)]">{errorMeta}</p>
                <button
                  type="button"
                  onClick={() => {
                    setImgError(false);
                    setImgLoaded(false);
                    setImgReloadNonce((n) => n + 1);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-white cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>إعادة التحميل</span>
                </button>
              </div>
            ) : isZenFullscreen && pageData ? (
              /* Pure Fullscreen Mode: Responsive Uthmani Mushaf fills 100% of screen height edge-to-edge */
              <OfflineMushafTextPage
                sections={fallbackSurahSections}
                isZenFullscreen
                onRetryImage={() => {
                  setImgError(false);
                  setImgLoaded(false);
                  setImgReloadNonce((n) => n + 1);
                }}
              />
            ) : (
              <>
                {/* Instant local Uthmani page renders at 0ms whenever Madani PNG is still fetching or offline */}
                {(!imgLoaded || imgError) && (
                  pageData ? (
                    <OfflineMushafTextPage
                      sections={fallbackSurahSections}
                      isZenFullscreen={false}
                      onRetryImage={() => {
                        setImgError(false);
                        setImgLoaded(false);
                        setImgReloadNonce((n) => n + 1);
                      }}
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[var(--mushaf-meta)]">
                      <Loader2 className="h-7 w-7 animate-spin text-[var(--text-accent)]" />
                      <span className="text-xs font-bold">
                        جارٍ عرض صفحة {toArabicNum(currentPage)}...
                      </span>
                    </div>
                  )
                )}

                {!imgError && (
                  <img
                    key={`${currentPage}-${imgReloadNonce}`}
                    src={mushafImgUrl}
                    alt={`صفحة ${toArabicNum(currentPage)} من مصحف المدينة المنورة`}
                    draggable={false}
                    decoding="async"
                    onLoad={() => {
                      loadedMadaniImgCache.add(getMadaniMushafPageImageUrl(currentPage));
                      setImgLoaded(true);
                    }}
                    onError={() => {
                      setImgError(true);
                    }}
                    style={{ filter: 'var(--mushaf-img-filter)' }}
                    className={`max-h-full max-w-full h-full w-auto object-contain pointer-events-none ${
                      imgLoaded
                        ? 'relative opacity-100 transition-opacity duration-150'
                        : 'absolute inset-0 m-auto opacity-0'
                    }`}
                  />
                )}
              </>
            )}
          </div>

          {/* Bottom Inner Madani Page Number (hidden in pure fullscreen) */}
          {!isZenFullscreen && (
            <div className="flex h-6 shrink-0 items-center justify-between border-t border-[var(--mushaf-divider)] px-3 text-[10px] font-bold text-[var(--mushaf-meta)]">
              <span>نقر مزدوج لملء الشاشة · اسحب يمينًا للتالية ويسارًا للسابقة</span>
              <span className="rounded-full bg-[var(--mushaf-pill-bg)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--mushaf-pill-text)] tabular-nums">
                {toArabicNum(currentPage)}
              </span>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Compact Control Bar (hidden in Pure Double-Tap Fullscreen Mode) */}
      {!isZenFullscreen && (
        <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 sm:px-4">
          <div className="mx-auto flex max-w-5xl flex-col gap-2">
            {!offlineOnly && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCompletePage}
                  className={`flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition active:scale-[0.99] cursor-pointer ${
                    pageAlreadyRewardedToday
                      ? 'border border-[var(--border-accent)] bg-[var(--bg-accent-soft)] text-[var(--text-accent)]'
                      : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                  }`}
                >
                  <Sparkles className="h-4 w-4" />
                  <span className="truncate">
                    {pageAlreadyRewardedToday
                      ? `ص ${toArabicNum(currentPage)} محسوبة · التالي`
                      : isDailyCompleted
                        ? `أنهيت الصفحة (+${toArabicNum(POINTS_PER_PAGE)} إضافية)`
                        : `أنهيت الصفحة (+${toArabicNum(POINTS_PER_PAGE)})`}
                  </span>
                </button>

                {!isDailyCompleted ? (
                  <button
                    type="button"
                    onClick={handleFinishDaily}
                    disabled={completingDaily}
                    aria-disabled={!dailyGoalMet || completingDaily}
                    className={`flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition active:scale-[0.99] disabled:opacity-60 cursor-pointer ${
                      dailyGoalMet
                        ? 'bg-[var(--gold-cta)] text-[var(--gold-cta-fg)] hover:bg-[var(--gold-cta-hover)]'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {completingDaily
                        ? 'جارٍ الحفظ...'
                        : `أنهيت وردي الأساسي (+${toArabicNum(DAILY_WIRD_POINTS)})`}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-neutral-200 px-3.5 text-xs font-extrabold text-neutral-500 cursor-not-allowed dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>أنهيت وردي الأساسي</span>
                  </button>
                )}
              </div>
            )}

            {/* Page Turn Row (RTL: Right = Previous, Middle = Stats, Left = Next) */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => goToPage(currentPage - 1)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
                <span>السابقة</span>
              </button>

              <button
                type="button"
                onClick={() => setShowJumper(true)}
                className="flex items-center gap-2 rounded-xl px-2.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] tabular-nums cursor-pointer"
              >
                <span>ص {toArabicNum(currentPage)} / ٦٠٤</span>
                {!offlineOnly && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--text-accent)]">
                      اليوم: {toArabicNum(completedCountToday)}/{toArabicNum(targetPages)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--text-gold)]">
                      {toArabicNum(state.points)} ن
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={currentPage >= 604}
                onClick={() => goToPage(currentPage + 1)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
              >
                <span>التالية</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        </footer>
      )}

      {/* Surah & Page Jumper Modal */}
      {showJumper && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
          onClick={() => setShowJumper(false)}
        >
          <div
            className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-[var(--text-accent)]" />
                <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                  الانتقال إلى سورة أو صفحة
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowJumper(false)}
                aria-label="إغلاق"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Number.parseInt(jumpPageInput, 10);
                  if (Number.isFinite(num) && num >= 1 && num <= 604) {
                    goToPage(num);
                    setShowJumper(false);
                    setJumpPageInput('');
                  }
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="number"
                  min={1}
                  max={604}
                  value={jumpPageInput}
                  onChange={(e) => setJumpPageInput(e.target.value)}
                  placeholder="رقم الصفحة (١ - ٦٠٤)"
                  className="min-h-[42px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[var(--accent)] px-4 text-xs font-bold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  انتقال
                </button>
              </form>

              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  value={surahQuery}
                  onChange={(e) => setSurahQuery(e.target.value)}
                  placeholder="ابحث باسم السورة أو رقمها..."
                  className="min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pr-9 pl-3 text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {surahs.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-sm text-[var(--text-secondary)]">
                  جارٍ تحميل فهرس السور...
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-divider)]">
                  {filteredSurahs.map((s) => (
                    <button
                      key={s.number}
                      type="button"
                      onClick={() => {
                        goToPage(s.startPage);
                        setShowJumper(false);
                      }}
                      className="flex w-full min-h-[52px] items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-right transition hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-accent-soft)] text-xs font-extrabold text-[var(--text-accent)] tabular-nums">
                          {toArabicNum(s.number)}
                        </span>
                        <div>
                          <p className="text-sm font-extrabold text-[var(--text-primary)]">
                            {s.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} ·{' '}
                            {toArabicNum(s.numberOfAyahs)} آية
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[var(--text-accent)] tabular-nums">
                        ص {toArabicNum(s.startPage)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
