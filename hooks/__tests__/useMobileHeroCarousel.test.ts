import { act, renderHook } from '@testing-library/react';
import type { KeyboardEvent, TouchEvent } from 'react';
import {
  SWIPE_MIN_DISTANCE,
  useMobileHeroCarousel,
} from '@/hooks/useMobileHeroCarousel';

function touch(x: number, y: number, kind: 'touches' | 'changedTouches') {
  return { [kind]: [{ clientX: x, clientY: y }] } as unknown as TouchEvent<HTMLElement>;
}

function swipe(
  result: { current: ReturnType<typeof useMobileHeroCarousel> },
  from: [number, number],
  to: [number, number],
) {
  act(() => result.current.handlers.onTouchStart(touch(from[0], from[1], 'touches')));
  act(() => result.current.handlers.onTouchEnd(touch(to[0], to[1], 'changedTouches')));
}

describe('useMobileHeroCarousel', () => {
  it('starts on the first slide', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    expect(result.current.activeIndex).toBe(0);
    expect(result.current.canGoPrev).toBe(false);
    expect(result.current.canGoNext).toBe(true);
  });

  it('advances on a left swipe and goes back on a right swipe', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    swipe(result, [300, 100], [100, 100]);
    expect(result.current.activeIndex).toBe(1);
    swipe(result, [100, 100], [300, 100]);
    expect(result.current.activeIndex).toBe(0);
  });

  it('ignores movements shorter than the minimum swipe distance', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    swipe(result, [200, 100], [200 - (SWIPE_MIN_DISTANCE - 1), 100]);
    expect(result.current.activeIndex).toBe(0);
  });

  it('treats a swipe at exactly the minimum distance as navigation', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    swipe(result, [200, 100], [200 - SWIPE_MIN_DISTANCE, 100]);
    expect(result.current.activeIndex).toBe(1);
  });

  it('ignores mostly vertical gestures such as page scrolling', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    swipe(result, [200, 100], [140, 400]);
    expect(result.current.activeIndex).toBe(0);
  });

  it('ignores multi-touch gestures', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    act(() =>
      result.current.handlers.onTouchStart({
        touches: [
          { clientX: 300, clientY: 100 },
          { clientX: 320, clientY: 100 },
        ],
      } as unknown as TouchEvent<HTMLElement>),
    );
    act(() => result.current.handlers.onTouchEnd(touch(50, 100, 'changedTouches')));
    expect(result.current.activeIndex).toBe(0);
  });

  it('ignores a touch end that follows a cancel', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    act(() => result.current.handlers.onTouchStart(touch(300, 100, 'touches')));
    act(() => result.current.handlers.onTouchCancel());
    act(() => result.current.handlers.onTouchEnd(touch(50, 100, 'changedTouches')));
    expect(result.current.activeIndex).toBe(0);
  });

  it('does not navigate past the first or last slide', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(2));
    swipe(result, [100, 100], [300, 100]);
    expect(result.current.activeIndex).toBe(0);
    swipe(result, [300, 100], [100, 100]);
    swipe(result, [300, 100], [100, 100]);
    expect(result.current.activeIndex).toBe(1);
    expect(result.current.canGoNext).toBe(false);
  });

  it('goTo clamps out-of-range and non-integer indexes', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    act(() => result.current.goTo(99));
    expect(result.current.activeIndex).toBe(2);
    act(() => result.current.goTo(-5));
    expect(result.current.activeIndex).toBe(0);
    act(() => result.current.goTo(1));
    act(() => result.current.goTo(Number.NaN));
    expect(result.current.activeIndex).toBe(1);
  });

  it('supports arrow key navigation', () => {
    const { result } = renderHook(() => useMobileHeroCarousel(3));
    act(() =>
      result.current.handlers.onKeyDown({ key: 'ArrowRight' } as KeyboardEvent<HTMLElement>),
    );
    expect(result.current.activeIndex).toBe(1);
    act(() =>
      result.current.handlers.onKeyDown({ key: 'ArrowLeft' } as KeyboardEvent<HTMLElement>),
    );
    expect(result.current.activeIndex).toBe(0);
  });

  it('clamps the active index when the slide collection shrinks', () => {
    const { result, rerender } = renderHook(
      ({ count }) => useMobileHeroCarousel(count),
      { initialProps: { count: 3 } },
    );
    act(() => result.current.goTo(2));
    expect(result.current.activeIndex).toBe(2);
    rerender({ count: 2 });
    expect(result.current.activeIndex).toBe(1);
    rerender({ count: 0 });
    expect(result.current.activeIndex).toBe(0);
  });
});
