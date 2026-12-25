import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RatingDistributionChart } from '../RatingDistributionChart';
import { useDriverRatingDistribution } from '@/hooks/useDriverRatingDistribution';

jest.mock('@/hooks/useDriverRatingDistribution', () => ({
  useDriverRatingDistribution: jest.fn(),
}));

let lastBarChartData: unknown;
jest.mock('recharts', () => {
  const Passthrough = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    ResponsiveContainer: Passthrough,
    BarChart: ({ data, children }: { data: unknown; children?: React.ReactNode }) => {
      lastBarChartData = data;
      return <div data-testid="bar-chart">{children}</div>;
    },
    Bar: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    XAxis: () => null,
    YAxis: () => null,
  };
});

const mockHook = useDriverRatingDistribution as jest.Mock;

const distribution = {
  buckets: [
    { stars: 1, count: 1 },
    { stars: 2, count: 0 },
    { stars: 3, count: 2 },
    { stars: 4, count: 4 },
    { stars: 5, count: 8 },
  ],
  totalCount: 15,
  averageRating: 4.2,
  isPartial: false,
};

function setHook(value: Partial<ReturnType<typeof useDriverRatingDistribution>>) {
  mockHook.mockReturnValue({
    distribution: null,
    isLoading: false,
    error: null,
    refetch: jest.fn(),
    ...value,
  });
}

describe('RatingDistributionChart', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    lastBarChartData = undefined;
  });

  it('passes the driver and enabled flag to the hook', () => {
    setHook({ distribution });
    render(<RatingDistributionChart driverId="d1" enabled={false} />);
    expect(mockHook).toHaveBeenCalledWith('d1', false);
  });

  it('renders counts for every star value and the average score', () => {
    setHook({ distribution });
    render(<RatingDistributionChart driverId="d1" />);

    expect(lastBarChartData).toEqual([
      { label: '1★', stars: 1, count: 1 },
      { label: '2★', stars: 2, count: 0 },
      { label: '3★', stars: 3, count: 2 },
      { label: '4★', stars: 4, count: 4 },
      { label: '5★', stars: 5, count: 8 },
    ]);
    expect(screen.getByText('4.2')).toBeInTheDocument();
    expect(screen.getByText(/from 15 reviews/)).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Rating distribution. 1 star: 1, 2 star: 0, 3 star: 2, 4 star: 4, 5 star: 8',
      }),
    ).toBeInTheDocument();
  });

  it('uses the singular for one review', () => {
    setHook({ distribution: { ...distribution, totalCount: 1, averageRating: 5 } });
    render(<RatingDistributionChart driverId="d1" />);
    expect(screen.getByText(/from 1 review$/)).toBeInTheDocument();
    expect(screen.getByText('5.0')).toBeInTheDocument();
  });

  it('shows a loading state', () => {
    setHook({ isLoading: true });
    render(<RatingDistributionChart driverId="d1" />);
    expect(screen.getByRole('status', { name: 'Loading rating distribution' })).toBeInTheDocument();
    expect(screen.queryByTestId('bar-chart')).not.toBeInTheDocument();
  });

  it('shows an error with a working retry button', async () => {
    const refetch = jest.fn();
    setHook({ error: 'boom', refetch });
    const user = userEvent.setup();
    render(<RatingDistributionChart driverId="d1" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Rating distribution unavailable.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows an empty state for zero reviews without rendering a chart', () => {
    setHook({
      distribution: {
        buckets: distribution.buckets.map((b) => ({ ...b, count: 0 })),
        totalCount: 0,
        averageRating: null,
        isPartial: false,
      },
    });
    render(<RatingDistributionChart driverId="d1" />);
    expect(screen.getByText('No reviews yet.')).toBeInTheDocument();
    expect(screen.queryByTestId('bar-chart')).not.toBeInTheDocument();
  });

  it('notes when the backend returned fewer reviews than it reports', () => {
    setHook({ distribution: { ...distribution, isPartial: true } });
    render(<RatingDistributionChart driverId="d1" />);
    expect(screen.getByText(/most recent reviews/)).toBeInTheDocument();
  });

  it('renders nothing when there is no data and no error', () => {
    setHook({});
    const { container } = render(<RatingDistributionChart driverId="d1" />);
    expect(container).toBeEmptyDOMElement();
  });
});
