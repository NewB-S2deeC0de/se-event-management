import { useEffect, useRef } from 'react';

/**
 * Polls `callback` on an interval while the browser tab is visible, pauses when hidden,
 * and triggers an immediate refresh when the tab becomes visible again.
 */
export function useVisibilityPolling(
  callback: () => void,
  intervalMs = 5000,
  enabled = true,
): void {
  const savedCallback = useRef(callback);

  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) return;

    let timerId: number | undefined;

    const clearTimer = () => {
      if (timerId !== undefined) {
        window.clearInterval(timerId);
        timerId = undefined;
      }
    };

    const startTimer = () => {
      clearTimer();
      if (document.visibilityState === 'visible') {
        timerId = window.setInterval(() => {
          savedCallback.current();
        }, intervalMs);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        savedCallback.current();
        startTimer();
      } else {
        clearTimer();
      }
    };

    startTimer();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [intervalMs, enabled]);
}
