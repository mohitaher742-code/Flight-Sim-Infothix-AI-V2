import { useCallback, useEffect, useState } from 'react';

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'portrait' | 'any') => Promise<void>;
  unlock?: () => void;
};

export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || '',
  );
  return coarse || uaMobile;
}

/**
 * Best-effort horizontal/landscape orientation lock for mobile gameplay.
 * Must be called inside a user gesture (e.g. clicking FLY) because browsers
 * typically require fullscreen mode to lock screen orientation.
 */
export async function requestLandscapeLock(): Promise<boolean> {
  if (!isMobileTouchDevice()) return false;
  try {
    const docEl = document.documentElement;
    if (!document.fullscreenElement && docEl.requestFullscreen) {
      try {
        await docEl.requestFullscreen();
      } catch {
        // iOS Safari & some embedded webviews decline fullscreen; fall through cleanly
      }
    }
    const orientation = screen.orientation as LockableOrientation | undefined;
    if (orientation?.lock) {
      await orientation.lock('landscape');
      return true;
    }
  } catch {
    // Orientation lock unsupported or blocked; RotateToLandscapeOverlay handles fallback
  }
  return false;
}

export function releaseLandscapeLock(): void {
  try {
    const orientation = screen.orientation as LockableOrientation | undefined;
    orientation?.unlock?.();
  } catch {
    // Ignore unsupported unlock
  }
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => undefined);
    }
  } catch {
    // Ignore
  }
}

export function useMobilePortraitWarning(active: boolean) {
  const [isMobile, setIsMobile] = useState(isMobileTouchDevice);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      setIsMobile(isMobileTouchDevice());
      const portrait = window.innerHeight > window.innerWidth;
      setIsPortrait(portrait);
      if (!portrait) {
        setDismissed(false);
      }
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  const retryLock = useCallback(async () => {
    await requestLandscapeLock();
  }, []);

  return {
    showRotatePrompt: active && isMobile && isPortrait && !dismissed,
    dismiss: () => setDismissed(true),
    retryLock,
  };
}
