import { useCallback, useRef, useState } from 'react';
import type { KeyboardEvent, TouchEvent } from 'react';

/** Minimum horizontal travel, in px, for a touch to count as a swipe. */
export const SWIPE_MIN_DISTANCE = 50;

/** Horizontal travel must exceed vertical travel by this factor. */
const HORIZONTAL_DOMINANCE = 1.5;

interface TouchOrigin {
  x: number;
  y: number;
}

export interface UseMobileHeroCarouselResult {
  activeIndex: number;
  goTo: (index: number) => void;
  next: () => void;
  prev: () => void;
  canGoNext: boolean;
  canGoPrev: boolean;
  handlers: {
    onTouchStart: (event: TouchEvent<HTMLElement>) => void;
    onTouchEnd: (event: TouchEvent<HTMLElement>) => void;
    onTouchCancel: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  };
}

/**
 * useMobileHeroCarousel — active-slide state and swipe detection for the
 * mobile hero carousel.
 *
 * Navigation is clamped to [0, slideCount - 1] (no looping). The active index
 * is clamped on read, so a shrinking slide collection never yields an invalid
 * index. Touch coordinates live in a ref, so moving a finger causes no
 * re-render, and no global listeners are registered.
 */
export function useMobileHeroCarousel(
  slideCount: number,
): UseMobileHeroCarouselResult {
  const [requestedIndex, setRequestedIndex] = useState(0);
  const touchOrigin = useRef<TouchOrigin | null>(null);

  const lastIndex = Math.max(0, slideCount - 1);
  const activeIndex = Math.min(Math.max(requestedIndex, 0), lastIndex);

  const goTo = useCallback(
    (index: number) => {
      if (!Number.isInteger(index)) return;
      setRequestedIndex(Math.min(Math.max(index, 0), lastIndex));
    },
    [lastIndex],
  );

  const next = useCallback(() => {
    setRequestedIndex(Math.min(activeIndex + 1, lastIndex));
  }, [activeIndex, lastIndex]);

  const prev = useCallback(() => {
    setRequestedIndex(Math.max(activeIndex - 1, 0));
  }, [activeIndex]);

  const onTouchStart = useCallback((event: TouchEvent<HTMLElement>) => {
    // Multi-finger gestures (pinch zoom) are never swipes.
    if (event.touches.length !== 1) {
      touchOrigin.current = null;
      return;
    }
    const touch = event.touches[0];
    touchOrigin.current = { x: touch.clientX, y: touch.clientY };
  }, []);

  const onTouchEnd = useCallback(
    (event: TouchEvent<HTMLElement>) => {
      const origin = touchOrigin.current;
      touchOrigin.current = null;
      const touch = event.changedTouches[0];
      if (!origin || !touch) return;

      const dx = touch.clientX - origin.x;
      const dy = touch.clientY - origin.y;

      if (Math.abs(dx) < SWIPE_MIN_DISTANCE) return;
      if (Math.abs(dx) < Math.abs(dy) * HORIZONTAL_DOMINANCE) return;

      if (dx < 0) next();
      else prev();
    },
    [next, prev],
  );

  const onTouchCancel = useCallback(() => {
    touchOrigin.current = null;
  }, []);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === 'ArrowRight') next();
      else if (event.key === 'ArrowLeft') prev();
    },
    [next, prev],
  );

  return {
    activeIndex,
    goTo,
    next,
    prev,
    canGoNext: activeIndex < lastIndex,
    canGoPrev: activeIndex > 0,
    handlers: { onTouchStart, onTouchEnd, onTouchCancel, onKeyDown },
  };
}
