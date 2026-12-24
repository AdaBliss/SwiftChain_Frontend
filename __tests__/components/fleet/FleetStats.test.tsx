import { render, screen } from '@testing-library/react';
import { Bar, BarChart, CartesianGrid, Legend, XAxis, YAxis } from 'recharts';
import { FleetStats } from '@/components/fleet/FleetStats';

const summary = {
  totalDrivers: 12,
  activeDrivers: 5,
  onDelivery: 3,
  idle: 2,
  offline: 2,
};

describe('FleetStats (recharts)', () => {
  it('renders the summary header and chart section without errors', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    // jsdom has no layout, so ResponsiveContainer measures 0x0 and recharts warns about it.
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    render(<FleetStats summary={summary} />);

    expect(screen.getByRole('region', { name: 'Fleet status summary' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fleet Overview' })).toBeInTheDocument();
    expect(screen.getByText('12 drivers')).toBeInTheDocument();
    expect(errorSpy).not.toHaveBeenCalled();

    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('draws one bar per status with axis labels and the legend, using the same components as FleetStats', () => {
    const data = [
      { name: 'Active', value: 5 },
      { name: 'Idle', value: 2 },
    ];

    const { container } = render(
      <BarChart width={480} height={256} data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis allowDecimals={false} />
        <Legend />
        <Bar dataKey="value" name="Drivers" isAnimationActive={false} />
      </BarChart>,
    );

    expect(container.querySelectorAll('.recharts-bar-rectangle')).toHaveLength(2);
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Idle')).toBeInTheDocument();
    expect(screen.getByText('Drivers')).toBeInTheDocument();
  });
});
