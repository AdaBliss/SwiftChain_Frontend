import axios from 'axios';
import {
  buildRatingDistribution,
  reputationReviewService,
} from '@/services/reputationReviewService';

jest.mock('axios');
const mockGet = axios.get as jest.Mock;

const review = (rating: unknown) => ({ id: String(Math.random()), rating });

describe('buildRatingDistribution', () => {
  it('counts reviews per star value', () => {
    const result = buildRatingDistribution({
      reviews: [5, 5, 5, 4, 4, 3, 1].map(review),
      averageRating: 4.0,
      totalCount: 7,
    });
    expect(result.buckets).toEqual([
      { stars: 1, count: 1 },
      { stars: 2, count: 0 },
      { stars: 3, count: 1 },
      { stars: 4, count: 2 },
      { stars: 5, count: 3 },
    ]);
    expect(result.totalCount).toBe(7);
    expect(result.averageRating).toBe(4.0);
    expect(result.isPartial).toBe(false);
  });

  it('reports 0 for star values that are missing without inventing counts', () => {
    const result = buildRatingDistribution({ reviews: [review(5)], averageRating: 5, totalCount: 1 });
    expect(result.buckets.filter((b) => b.count > 0)).toEqual([{ stars: 5, count: 1 }]);
    expect(result.buckets).toHaveLength(5);
  });

  it('returns a null average and zero counts for no reviews', () => {
    const result = buildRatingDistribution({ reviews: [], averageRating: 0, totalCount: 0 });
    expect(result.totalCount).toBe(0);
    expect(result.averageRating).toBeNull();
    expect(result.buckets.every((b) => b.count === 0)).toBe(true);
  });

  it('computes the average from reviews when the backend average is unusable', () => {
    const result = buildRatingDistribution({ reviews: [review(4), review(5)], averageRating: 'x' });
    expect(result.averageRating).toBe(4.5);
  });

  it('ignores malformed ratings', () => {
    const result = buildRatingDistribution({
      reviews: [review(0), review(6), review(3.5), review('5'), review(null), null, 7, review(2)],
    });
    expect(result.totalCount).toBe(1);
    expect(result.buckets[1]).toEqual({ stars: 2, count: 1 });
  });

  it('flags a partial result when the backend reports more reviews than returned', () => {
    const result = buildRatingDistribution({ reviews: [review(5)], totalCount: 40 });
    expect(result.isPartial).toBe(true);
  });

  it.each([null, undefined, 'x', {}, { reviews: 'nope' }])('rejects an invalid payload: %p', (payload) => {
    expect(() => buildRatingDistribution(payload)).toThrow('Invalid reviews response');
  });
});

describe('reputationReviewService.getRatingDistribution', () => {
  afterEach(() => jest.clearAllMocks());

  it('requests the existing reviews endpoint unfiltered and aggregates the result', async () => {
    mockGet.mockResolvedValue({ data: { reviews: [review(5), review(1)], averageRating: 3, totalCount: 2 } });
    const controller = new AbortController();

    const result = await reputationReviewService.getRatingDistribution('driver 1', controller.signal);

    expect(mockGet).toHaveBeenCalledWith(
      expect.stringContaining('/fleet/drivers/driver 1/reviews'),
      { params: {}, signal: controller.signal },
    );
    expect(result.totalCount).toBe(2);
    expect(result.averageRating).toBe(3);
  });

  it('propagates network failures', async () => {
    mockGet.mockRejectedValue(new Error('Network Error'));
    await expect(reputationReviewService.getRatingDistribution('d')).rejects.toThrow('Network Error');
  });

  it('rejects a malformed response body', async () => {
    mockGet.mockResolvedValue({ data: { unexpected: true } });
    await expect(reputationReviewService.getRatingDistribution('d')).rejects.toThrow('Invalid reviews response');
  });
});
