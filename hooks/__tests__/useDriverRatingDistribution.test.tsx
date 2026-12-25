import { act, renderHook, waitFor } from '@testing-library/react';
import { useDriverRatingDistribution } from '../useDriverRatingDistribution';
import { reputationReviewService } from '@/services/reputationReviewService';
import type { DriverRatingDistribution } from '@/types/reputationReview';

jest.mock('@/services/reputationReviewService', () => ({
  reputationReviewService: { getRatingDistribution: jest.fn() },
}));

const fetchDistribution = jest.mocked(reputationReviewService.getRatingDistribution);

function make(totalCount: number): DriverRatingDistribution {
  return {
    buckets: [1, 2, 3, 4, 5].map((stars) => ({ stars: stars as 1 | 2 | 3 | 4 | 5, count: 0 })),
    totalCount,
    averageRating: totalCount ? 4 : null,
    isPartial: false,
  };
}

beforeEach(() => jest.clearAllMocks());

it('loads the distribution for a driver', async () => {
  fetchDistribution.mockResolvedValue(make(3));
  const { result } = renderHook(() => useDriverRatingDistribution('a'));

  expect(result.current.isLoading).toBe(true);
  await waitFor(() => expect(result.current.distribution?.totalCount).toBe(3));
  expect(result.current.isLoading).toBe(false);
  expect(result.current.error).toBeNull();
  expect(fetchDistribution).toHaveBeenCalledWith('a', expect.any(AbortSignal));
});

it('makes no request while disabled or without a driver id', () => {
  const { result: disabled } = renderHook(() => useDriverRatingDistribution('a', false));
  const { result: empty } = renderHook(() => useDriverRatingDistribution(''));

  expect(fetchDistribution).not.toHaveBeenCalled();
  expect(disabled.current).toMatchObject({ distribution: null, isLoading: false, error: null });
  expect(empty.current).toMatchObject({ distribution: null, isLoading: false, error: null });
});

it('starts fetching once enabled', async () => {
  fetchDistribution.mockResolvedValue(make(1));
  const { result, rerender } = renderHook(
    ({ enabled }) => useDriverRatingDistribution('a', enabled),
    { initialProps: { enabled: false } },
  );
  expect(fetchDistribution).not.toHaveBeenCalled();
  rerender({ enabled: true });
  await waitFor(() => expect(result.current.distribution?.totalCount).toBe(1));
  expect(fetchDistribution).toHaveBeenCalledTimes(1);
});

it('surfaces an API failure and retries', async () => {
  fetchDistribution.mockRejectedValueOnce(new Error('Network down'));
  const { result } = renderHook(() => useDriverRatingDistribution('a'));
  await waitFor(() => expect(result.current.error).toBe('Network down'));
  expect(result.current.isLoading).toBe(false);

  fetchDistribution.mockResolvedValueOnce(make(2));
  act(() => result.current.refetch());
  expect(result.current.isLoading).toBe(true);
  await waitFor(() => expect(result.current.distribution?.totalCount).toBe(2));
  expect(result.current.error).toBeNull();
});

it('falls back to a generic message for errors without one', async () => {
  fetchDistribution.mockRejectedValueOnce('nope');
  const { result } = renderHook(() => useDriverRatingDistribution('a'));
  await waitFor(() => expect(result.current.error).toBe('Failed to load rating distribution'));
});

it('ignores a stale response after the driver changes', async () => {
  let resolveA!: (value: DriverRatingDistribution) => void;
  fetchDistribution.mockImplementationOnce(
    () => new Promise<DriverRatingDistribution>((resolve) => { resolveA = resolve; }),
  );
  fetchDistribution.mockResolvedValueOnce(make(9));

  const { result, rerender } = renderHook(
    ({ id }) => useDriverRatingDistribution(id),
    { initialProps: { id: 'a' } },
  );
  rerender({ id: 'b' });
  expect(result.current.isLoading).toBe(true);
  await waitFor(() => expect(result.current.distribution?.totalCount).toBe(9));

  await act(async () => resolveA(make(1)));
  expect(result.current.distribution?.totalCount).toBe(9);
});

it('aborts the in-flight request on unmount', () => {
  fetchDistribution.mockReturnValue(new Promise(() => {}));
  const { unmount } = renderHook(() => useDriverRatingDistribution('a'));
  const signal = fetchDistribution.mock.calls[0][1] as AbortSignal;
  expect(signal.aborted).toBe(false);
  unmount();
  expect(signal.aborted).toBe(true);
});
