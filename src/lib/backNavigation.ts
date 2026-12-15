import { useEffect, useRef } from 'react';

interface BackEntry {
  id: number;
  priority: number;
  handler: () => void;
}

let nextId = 1;
const entries: BackEntry[] = [];
let onRootBackCallback: (() => void) | null = null;
let initialized = false;
let bypassNextPop = false;

function ensureSentinel() {
  if (typeof window === 'undefined') return;
  try {
    if (!window.history.state || !window.history.state.natuhaddaGuard) {
      window.history.pushState(
        { ...(window.history.state ?? {}), natuhaddaGuard: true },
        ''
      );
    }
  } catch {
    // Ignore history API restrictions in embedded frames
  }
}

function handlePopState() {
  if (bypassNextPop) {
    bypassNextPop = false;
    return;
  }

  // Re-arm guard immediately so the app does not unexpectedly exit
  ensureSentinel();

  if (entries.length > 0) {
    // Pick highest priority, and latest registered on tie
    let bestIdx = 0;
    for (let i = 1; i < entries.length; i++) {
      if (entries[i].priority >= entries[bestIdx].priority) {
        bestIdx = i;
      }
    }
    const target = entries[bestIdx];
    target.handler();
    return;
  }

  if (onRootBackCallback) {
    onRootBackCallback();
  }
}

export function initBackNavigation(onRootBack: () => void): () => void {
  onRootBackCallback = onRootBack;
  const onFirstGesture = () => ensureSentinel();
  if (typeof window !== 'undefined') {
    ensureSentinel();
    if (!initialized) {
      initialized = true;
      window.addEventListener('popstate', handlePopState);
    }
    window.addEventListener('pointerdown', onFirstGesture, { passive: true, capture: true });
  }
  return () => {
    if (onRootBackCallback === onRootBack) {
      onRootBackCallback = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', onFirstGesture, { capture: true });
    }
  };
}

export function confirmAndExitApp(): void {
  if (typeof window === 'undefined') return;
  bypassNextPop = true;
  try {
    if (window.history.length > 2) {
      window.history.go(-2);
    } else {
      window.history.back();
    }
  } catch {
    try {
      window.history.back();
    } catch {
      // Ignore
    }
  }
  window.setTimeout(() => {
    try {
      window.close();
    } catch {
      // Ignore if browser disallows window.close()
    }
  }, 150);
}

/**
 * Registers a LIFO / priority-ordered handler for Android hardware Back (`popstate`).
 * Priorities:
 * - 10: non-home tab
 * - 20: ReadingView
 * - 25: Zen fullscreen inside ReadingView
 * - 30: Modals / Drawers
 * - 35: Nested modals (e.g., group edit / chat actions)
 */
export function useBackHandler(
  active: boolean,
  handler: () => void,
  priority = 30
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!active) return;
    ensureSentinel();
    const entry: BackEntry = {
      id: nextId++,
      priority,
      handler: () => handlerRef.current(),
    };
    entries.push(entry);
    return () => {
      const idx = entries.findIndex((e) => e.id === entry.id);
      if (idx !== -1) {
        entries.splice(idx, 1);
      }
    };
  }, [active, priority]);
}
