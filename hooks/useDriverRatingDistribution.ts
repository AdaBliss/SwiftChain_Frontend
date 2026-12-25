'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { reputationReviewService } from '@/services/reputationReviewService';
import type { DriverRatingDistribution } from '@/types/reputationReview';

export interface UseDriverRatingDistributionResult {
  distribution: DriverRatingDistribution | null;
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
}

interface Settled {
  driverId: string;
  revision: number;
  distribution: DriverRatingDistribution | null;
  error: string | null;
}

/**
 * useDriverRatingDistribution — loads a driver's star-rating distribution.
 *
 * Nothing is requested until `enabled` is true, so list rows that never open
 * the reputation details cost no extra requests. In-flight requests are
 * aborted, and late responses ignored, when the driver changes or the
 * component unmounts, so one driver's data is never shown for another.
 */
export function useDriverRatingDistribution(
  driverId: string,
  enabled = true,
): UseDriverRatingDistributionResult {
  const [revision, setRevision] = useState(0);
  const [settled, setSettled] = useState<Settled | null>(null);
  const refetch = useCallback(() => setRevision((value) => value + 1), []);
  const active = enabled && Boolean(driverId);

  useEffect(() => {
    if (!active) return;

    const controller = new AbortController();
    let cancelled = false;

    reputationReviewService
      .getRatingDistribution(driverId, controller.signal)
      .then((distribution) => {
        if (cancelled) return;
        setSettled({ driverId, revision, distribution, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled || axios.isCancel(err)) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Failed to load rating distribution';
        setSettled({ driverId, revision, distribution: null, error: message });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [active, driverId, revision]);

  if (!active) {
    return { distribution: null, isLoading: false, error: null, refetch };
  }

  // A result for a different driver or an older revision means the current
  // request is still in flight.
  if (!settled || settled.driverId !== driverId || settled.revision !== revision) {
    return { distribution: null, isLoading: true, error: null, refetch };
  }

  return {
    distribution: settled.distribution,
    isLoading: false,
    error: settled.error,
    refetch,
  };
}
