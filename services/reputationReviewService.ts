import axios from 'axios';
import type {
  DriverRatingDistribution,
  RatingDistributionBucket,
  ReputationReviewFilterParams,
  ReputationReviewsResponse,
  StarRating,
} from '@/types/reputationReview';

const STAR_VALUES: readonly StarRating[] = [1, 2, 3, 4, 5];

/**
 * Builds the star distribution from the review records returned by
 * `GET /fleet/drivers/:id/reviews`. Ratings outside 1-5 are ignored. Star
 * values with no reviews are reported as 0.
 *
 * @throws if the payload is not an object with a `reviews` array.
 */
export function buildRatingDistribution(payload: unknown): DriverRatingDistribution {
  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { reviews?: unknown }).reviews)) {
    throw new Error('Invalid reviews response');
  }
  const { reviews, averageRating, totalCount } = payload as {
    reviews: unknown[];
    averageRating?: unknown;
    totalCount?: unknown;
  };

  const counts = new Map<StarRating, number>(STAR_VALUES.map((stars) => [stars, 0]));
  let counted = 0;
  let sum = 0;
  for (const review of reviews) {
    const rating = review && typeof review === 'object' ? (review as { rating?: unknown }).rating : undefined;
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) continue;
    counts.set(rating as StarRating, (counts.get(rating as StarRating) ?? 0) + 1);
    counted += 1;
    sum += rating;
  }

  const buckets: RatingDistributionBucket[] = STAR_VALUES.map((stars) => ({
    stars,
    count: counts.get(stars) ?? 0,
  }));

  const hasBackendAverage =
    typeof averageRating === 'number' && Number.isFinite(averageRating) && averageRating >= 1 && averageRating <= 5;
  const average = counted === 0 ? null : hasBackendAverage ? (averageRating as number) : sum / counted;

  return {
    buckets,
    totalCount: counted,
    averageRating: average,
    isPartial: typeof totalCount === 'number' && totalCount > reviews.length,
  };
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

/**
 * reputationReviewService — fetches driver/customer reviews and feedback,
 * including on-chain verification status, for the reputation reviews grid.
 *
 * Hooks call this; components never call this directly.
 */
export const reputationReviewService = {
  async getReviews(
    driverId: string,
    filters?: ReputationReviewFilterParams,
    signal?: AbortSignal
  ): Promise<ReputationReviewsResponse> {
    const params: Record<string, string> = {};
    if (filters?.rating && filters.rating !== 'all') {
      params.rating = String(filters.rating);
    }
    if (filters?.fromDate) params.fromDate = filters.fromDate;
    if (filters?.toDate) params.toDate = filters.toDate;
    if (filters?.verifiedOnly) params.verifiedOnly = 'true';

    const { data } = await axios.get<ReputationReviewsResponse>(
      `${API_BASE_URL}/fleet/drivers/${driverId}/reviews`,
      { params, signal }
    );
    return data;
  },

  /**
   * Rating distribution for a driver, aggregated from the existing reviews
   * endpoint. No dedicated aggregate endpoint exists in the backend contract.
   */
  async getRatingDistribution(
    driverId: string,
    signal?: AbortSignal
  ): Promise<DriverRatingDistribution> {
    const response = await this.getReviews(driverId, undefined, signal);
    return buildRatingDistribution(response);
  },
};
