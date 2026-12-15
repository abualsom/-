import type { ReciterId } from '../types/app';
import { getSurahAudioUrl } from './offlineQuran';

export const AUDIO_CACHE_NAME = 'mp3quran-audio-cache';
export const MAX_CACHEABLE_SURAH_BYTES = 24 * 1024 * 1024;
const MAX_MEMORY_BLOBS = 6;
const LARGE_SURAH_WARM_CHUNK_BYTES = 3 * 1024 * 1024;

interface MemoryBlobEntry {
  key: string;
  blobUrl: string;
  size: number;
}

const memoryBlobLru = new Map<string, MemoryBlobEntry>();
const contentLengthCache = new Map<string, number>();
const inFlightPreloads = new Map<string, Promise<boolean>>();
const inFlightHydrations = new Map<string, Promise<string | null>>();
const warmedByteBuckets = new Set<string>();
let pinnedAudioKey: string | null = null;

function makeAudioKey(reciter: ReciterId, surahNumber: number): string {
  const clamped = Math.max(1, Math.min(114, Math.floor(surahNumber)));
  return `${reciter}:${String(clamped).padStart(3, '0')}`;
}

export function pinActiveAudioKey(reciter: ReciterId | null, surahNumber: number | null): void {
  pinnedAudioKey =
    reciter && surahNumber ? makeAudioKey(reciter, surahNumber) : null;
}

function storeMemoryBlob(key: string, blob: Blob): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const existing = memoryBlobLru.get(key);
  if (existing) {
    // Refresh LRU order
    memoryBlobLru.delete(key);
    memoryBlobLru.set(key, existing);
    return existing.blobUrl;
  }

  const blobUrl = URL.createObjectURL(blob);
  memoryBlobLru.set(key, { key, blobUrl, size: blob.size });

  if (memoryBlobLru.size > MAX_MEMORY_BLOBS) {
    for (const [candidateKey, entry] of memoryBlobLru) {
      if (memoryBlobLru.size <= MAX_MEMORY_BLOBS) break;
      if (candidateKey === pinnedAudioKey) continue;
      memoryBlobLru.delete(candidateKey);
      try {
        URL.revokeObjectURL(entry.blobUrl);
      } catch {
        // Ignore revoke failure
      }
    }
  }
  return blobUrl;
}

export function getCachedSurahBlobUrlSync(
  reciter: ReciterId,
  surahNumber: number
): string | null {
  const key = makeAudioKey(reciter, surahNumber);
  const entry = memoryBlobLru.get(key);
  if (!entry) return null;
  // Refresh LRU recency
  memoryBlobLru.delete(key);
  memoryBlobLru.set(key, entry);
  return entry.blobUrl;
}

export function getSurahTotalBytesSync(
  reciter: ReciterId,
  surahNumber: number
): number | null {
  const key = makeAudioKey(reciter, surahNumber);
  return contentLengthCache.get(key) ?? null;
}

export async function hydrateCachedSurahBlobUrl(
  reciter: ReciterId,
  surahNumber: number
): Promise<string | null> {
  const syncHit = getCachedSurahBlobUrlSync(reciter, surahNumber);
  if (syncHit) return syncHit;

  const key = makeAudioKey(reciter, surahNumber);
  const existingPromise = inFlightHydrations.get(key);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    try {
      if (typeof caches === 'undefined') return null;
      const url = getSurahAudioUrl(reciter, surahNumber);
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const matched = await cache.match(url);
      if (!matched || matched.status !== 200) return null;

      const contentLen = Number(matched.headers.get('content-length') || '0');
      if (Number.isFinite(contentLen) && contentLen > 0) {
        contentLengthCache.set(key, contentLen);
      }
      if (contentLen > MAX_CACHEABLE_SURAH_BYTES) {
        return null;
      }

      const blob = await matched.blob();
      if (!blob || blob.size === 0 || blob.size > MAX_CACHEABLE_SURAH_BYTES) {
        return null;
      }
      contentLengthCache.set(key, blob.size);
      return storeMemoryBlob(key, blob);
    } catch {
      return null;
    } finally {
      inFlightHydrations.delete(key);
    }
  })();

  inFlightHydrations.set(key, task);
  return task;
}

export async function warmAudioByteRange(
  reciter: ReciterId,
  surahNumber: number,
  startByte = 0,
  chunkBytes = LARGE_SURAH_WARM_CHUNK_BYTES
): Promise<void> {
  if (typeof fetch === 'undefined') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (getCachedSurahBlobUrlSync(reciter, surahNumber)) return;

  const clampedStart = Math.max(0, Math.floor(startByte));
  const bucketSize = 1024 * 1024;
  const bucketIndex = Math.floor(clampedStart / bucketSize);
  const key = makeAudioKey(reciter, surahNumber);
  const bucketKey = `${key}:b${bucketIndex}`;
  if (warmedByteBuckets.has(bucketKey)) return;

  warmedByteBuckets.add(bucketKey);
  if (warmedByteBuckets.size > 160) {
    warmedByteBuckets.clear();
  }

  const totalBytes = contentLengthCache.get(key);
  if (totalBytes && clampedStart >= totalBytes) return;

  const endByte = totalBytes
    ? Math.min(totalBytes - 1, clampedStart + chunkBytes - 1)
    : clampedStart + chunkBytes - 1;

  try {
    const url = getSurahAudioUrl(reciter, surahNumber);
    const res = await fetch(url, {
      method: 'GET',
      mode: 'cors',
      headers: {
        Range: `bytes=${clampedStart}-${endByte}`,
      },
    });
    const contentRange = res.headers.get('content-range');
    if (contentRange) {
      const totalMatch = /\/(\d+)$/.exec(contentRange);
      if (totalMatch) {
        const parsedTotal = Number(totalMatch[1]);
        if (Number.isFinite(parsedTotal) && parsedTotal > 0) {
          contentLengthCache.set(key, parsedTotal);
        }
      }
    }
    if (res.body) {
      // Drain stream cleanly so browser TCP/HTTP cache holds the warmed chunk
      await res.arrayBuffer();
    }
  } catch {
    warmedByteBuckets.delete(bucketKey);
  }
}

export async function preloadSurahAudio(
  reciter: ReciterId,
  surahNumber: number
): Promise<boolean> {
  const clamped = Math.max(1, Math.min(114, Math.floor(surahNumber)));
  const key = makeAudioKey(reciter, clamped);

  if (getCachedSurahBlobUrlSync(reciter, clamped)) {
    return true;
  }

  const existing = inFlightPreloads.get(key);
  if (existing) return existing;

  const task = (async () => {
    try {
      const cachedBlobUrl = await hydrateCachedSurahBlobUrl(reciter, clamped);
      if (cachedBlobUrl) return true;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return false;
      }

      const url = getSurahAudioUrl(reciter, clamped);
      let knownLength = contentLengthCache.get(key) ?? 0;

      if (knownLength === 0) {
        try {
          const headRes = await fetch(url, { method: 'HEAD', mode: 'cors' });
          if (headRes.ok) {
            const len = Number(headRes.headers.get('content-length') || '0');
            if (Number.isFinite(len) && len > 0) {
              knownLength = len;
              contentLengthCache.set(key, len);
            }
          }
        } catch {
          // Proceed with cautious fallback if HEAD fails
        }
      }

      if (knownLength > MAX_CACHEABLE_SURAH_BYTES) {
        await warmAudioByteRange(reciter, clamped, 0, LARGE_SURAH_WARM_CHUNK_BYTES);
        return true;
      }

      if (knownLength > 0 && knownLength <= MAX_CACHEABLE_SURAH_BYTES) {
        const res = await fetch(url, { method: 'GET', mode: 'cors' });
        if (!res.ok) return false;

        if (typeof caches !== 'undefined') {
          try {
            const cache = await caches.open(AUDIO_CACHE_NAME);
            await cache.put(url, res.clone());
          } catch {
            // Ignore quota errors while keeping in-memory blob usable
          }
        }

        const blob = await res.blob();
        if (blob.size > 0) {
          contentLengthCache.set(key, blob.size);
          storeMemoryBlob(key, blob);
          return true;
        }
        return false;
      }

      // Unknown length fallback: warm initial 3 MB range safely
      await warmAudioByteRange(reciter, clamped, 0, LARGE_SURAH_WARM_CHUNK_BYTES);
      return true;
    } catch {
      return false;
    } finally {
      inFlightPreloads.delete(key);
    }
  })();

  inFlightPreloads.set(key, task);
  return task;
}
