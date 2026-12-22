import { render, screen } from '@testing-library/react';
import { VirtualizedDriverList } from '../VirtualizedDriverList';
import type { Driver } from '@/types/fleet';

const makeDrivers = (count: number): Driver[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `driver-${index}`,
    name: `Driver ${index}`,
    phone: '000',
    vehicleType: 'Van',
    vehiclePlate: `ABC-${index}`,
    status: 'active',
    rating: 4.5,
    activeDeliveries: 1,
    completedDeliveries: 2,
    location: { lat: 0, lng: 0, updatedAt: '2026-01-01T00:00:00Z' },
  }));

describe('VirtualizedDriverList', () => {
  // jsdom has no layout, so give the scroll container and its rows a height.
  beforeEach(() => {
    jest
      .spyOn(Element.prototype, 'clientHeight', 'get')
      .mockReturnValue(480);
    jest
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockReturnValue(64);
  });

  afterEach(() => jest.restoreAllMocks());

  it('mounts only part of a large fleet', () => {
    render(<VirtualizedDriverList drivers={makeDrivers(1000)} />);

    const rows = screen.getAllByRole('listitem');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(100);
    expect(rows[0]).toHaveTextContent('Driver 0');
    expect(rows[0]).toHaveAttribute('aria-setsize', '1000');
  });

  it('shows the empty message when there are no drivers', () => {
    render(<VirtualizedDriverList drivers={[]} />);

    expect(screen.getByText('No drivers in your fleet yet.')).toBeInTheDocument();
  });
});
