export interface ReputationReview {
  id: string;
  reviewerName: string;
  reviewerAvatarUrl: string | null;
  rating: number; // 1-5
  feedback: string;
  createdAt: string; // ISO timestamp
  /** True when this review's rating/feedback is anchored on-chain (Stellar). */
  isOnChainVerified: boolean;
  onChainTransactionHash: string | null;
}

export type RatingFilter = 'all' | 5 | 4 | 3;

export interface ReputationReviewFilterParams {
  rating?: RatingFilter;
  fromDate?: string;
  toDate?: string;
  verifiedOnly?: boolean;
}

export interface ReputationReviewsResponse {
  reviews: ReputationReview[];
  averageRating: number;
  totalCount: number;
}

export type StarRating = 1 | 2 | 3 | 4 | 5;

export interface RatingDistributionBucket {
  stars: StarRating;
  count: number;
}

export interface DriverRatingDistribution {
  /** One bucket per star value, 1 through 5. Missing categories count as 0. */
  buckets: RatingDistributionBucket[];
  /** Number of valid ratings that were counted. */
  totalCount: number;
  /** Average rating, or null when the driver has no ratings. */
  averageRating: number | null;
  /** True when the backend reports more reviews than it returned. */
  isPartial: boolean;
}
