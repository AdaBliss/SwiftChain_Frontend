'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StarIcon } from '@heroicons/react/24/solid';
import { useDriverRatingDistribution } from '@/hooks/useDriverRatingDistribution';

interface RatingDistributionChartProps {
  driverId: string;
  enabled?: boolean;
}

/**
 * RatingDistributionChart — bar chart of a driver's reviews per star value,
 * with the average score beside it. Data comes from useDriverRatingDistribution.
 */
export function RatingDistributionChart({ driverId, enabled = true }: RatingDistributionChartProps) {
  const { distribution, isLoading, error, refetch } = useDriverRatingDistribution(driverId, enabled);

  if (isLoading) {
    return (
      <div role="status" aria-label="Loading rating distribution" className="h-40 animate-pulse rounded-lg bg-gray-200 dark:bg-gray-700" />
    );
  }

  if (error) {
    return (
      <div role="alert" className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
        <span>Rating distribution unavailable.</span>
        <button type="button" onClick={refetch} className="rounded text-blue-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:text-blue-300">
          Retry
        </button>
      </div>
    );
  }

  if (!distribution) return null;

  if (distribution.totalCount === 0) {
    return <p className="text-sm text-gray-600 dark:text-gray-300">No reviews yet.</p>;
  }

  const data = distribution.buckets.map(({ stars, count }) => ({
    label: `${stars}★`,
    stars,
    count,
  }));
  const average = distribution.averageRating;
  const summary = data.map((d) => `${d.stars} star: ${d.count}`).join(', ');

  return (
    <div>
      <div className="flex items-center gap-2">
        <StarIcon className="h-5 w-5 text-amber-500" aria-hidden="true" />
        <span className="text-2xl font-semibold text-gray-900 dark:text-white" aria-label={average === null ? undefined : `Average rating ${average.toFixed(1)} out of 5`}>
          {average === null ? '—' : average.toFixed(1)}
        </span>
        <span className="text-sm text-gray-600 dark:text-gray-300">
          from {distribution.totalCount.toLocaleString()} {distribution.totalCount === 1 ? 'review' : 'reviews'}
        </span>
      </div>
      <div className="mt-3 h-40 w-full" role="img" aria-label={`Rating distribution. ${summary}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
            <Tooltip formatter={(value) => [value, 'Reviews']} labelFormatter={(label) => `${label} rating`} />
            <Bar dataKey="count" name="Reviews" fill="#f59e0b" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {distribution.isPartial && (
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">Based on the most recent reviews returned by the server.</p>
      )}
    </div>
  );
}

export default RatingDistributionChart;
