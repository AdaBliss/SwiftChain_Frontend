import { fireEvent, render, screen, waitForElementToBeRemoved, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MobileHero } from '@/components/mobile/MobileHero';
import { useMobileHeroContent } from '@/hooks/useMobileHeroContent';

jest.mock('@/hooks/useMobileHeroContent');
const mockUseMobileHeroContent = useMobileHeroContent as jest.Mock;

const baseContent = {
  networkBadge: 'MAINNET V4.0 ACTIVE',
  headline: 'Deliver Anything. Pay Only When It Arrives.',
  subheadline: 'SwiftChain protects your deliveries using blockchain escrow.',
  primaryCta: { label: 'Secure Your Shipment', href: '/dashboard' },
  secondaryCta: { label: 'See How It Works', href: '#value-props' },
};

const secondSlide = {
  id: 'reputation',
  networkBadge: 'ON-CHAIN REPUTATION',
  headline: 'Drivers You Can Verify.',
  subheadline: 'Scores are read from the Stellar network.',
  primaryCta: { label: 'Browse Drivers', href: '/drivers' },
  secondaryCta: { label: 'Learn More', href: '#more' },
};
const thirdSlide = { ...secondSlide, id: 'settlement', headline: 'Paid On Delivery.', primaryCta: { label: 'Start Shipping', href: '/ship' } };
const firstSlide = { id: 'escrow', ...baseContent };

function mockSlides(slides: unknown[]) {
  mockUseMobileHeroContent.mockReturnValue({
    content: baseContent,
    slides,
    isLoading: false,
    error: null,
    refetch: jest.fn(),
  });
}

function touchSwipe(target: Element, fromX: number, toX: number, fromY = 100, toY = 100) {
  fireEvent.touchStart(target, { touches: [{ clientX: fromX, clientY: fromY }] });
  fireEvent.touchEnd(target, { changedTouches: [{ clientX: toX, clientY: toY }] });
}

describe('MobileHero', () => {
  it('renders the network badge and headline once loaded', () => {
    mockUseMobileHeroContent.mockReturnValue({
      content: baseContent,
      slides: [firstSlide],
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });

    render(<MobileHero />);

    expect(screen.getByText('MAINNET V4.0 ACTIVE')).toBeInTheDocument();
    expect(
      screen.getByText('Deliver Anything. Pay Only When It Arrives.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Secure Your Shipment' }),
    ).toBeInTheDocument();
  });

  it('shows a loading skeleton while data is being fetched', () => {
    mockUseMobileHeroContent.mockReturnValue({
      content: null,
      slides: [],
      isLoading: true,
      error: null,
      refetch: jest.fn(),
    });

    const { container } = render(<MobileHero />);

    expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
    expect(screen.queryByText('MAINNET V4.0 ACTIVE')).not.toBeInTheDocument();
  });

  it('renders an error message when the fetch fails', () => {
    mockUseMobileHeroContent.mockReturnValue({
      content: null,
      slides: [],
      isLoading: false,
      error: 'Failed to load hero content',
      refetch: jest.fn(),
    });

    render(<MobileHero />);

    expect(screen.getByText('Failed to load hero content')).toBeInTheDocument();
  });

  it('opens the hamburger menu overlay and closes it via the close button', async () => {
    mockUseMobileHeroContent.mockReturnValue({
      content: baseContent,
      slides: [firstSlide],
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });

    const user = userEvent.setup();
    render(<MobileHero />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getByRole('dialog', { name: 'Mobile navigation' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close menu' }));
    await waitForElementToBeRemoved(() => screen.queryByRole('dialog'));
  });

  it('disables body scroll while the menu overlay is open', async () => {
    mockUseMobileHeroContent.mockReturnValue({
      content: baseContent,
      slides: [firstSlide],
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });

    const user = userEvent.setup();
    render(<MobileHero />);

    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(document.body.style.overflow).toBe('hidden');

    await user.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(document.body.style.overflow).toBe('');
  });

  it('gives the menu toggle and CTAs at least a 44px touch target', () => {
    mockUseMobileHeroContent.mockReturnValue({
      content: baseContent,
      slides: [firstSlide],
      isLoading: false,
      error: null,
      refetch: jest.fn(),
    });

    render(<MobileHero />);

    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    expect(menuButton.className).toContain('h-11');
    expect(menuButton.className).toContain('w-11');

    const primaryCta = screen.getByRole('link', { name: 'Secure Your Shipment' });
    expect(primaryCta.className).toContain('min-h-[44px]');
  });

  describe('carousel', () => {
    const track = () => screen.getByTestId('hero-track');
    const swipeArea = () => track().parentElement as HTMLElement;
    const dots = () =>
      within(screen.getByRole('group', { name: 'Choose slide' })).getAllByRole('button');

    it('renders one dot per slide with the first active', () => {
      mockSlides([firstSlide, secondSlide, thirdSlide]);
      render(<MobileHero />);

      expect(dots()).toHaveLength(3);
      expect(dots()[0]).toHaveAttribute('aria-current', 'true');
      expect(dots()[1]).not.toHaveAttribute('aria-current');
      expect(screen.getByRole('button', { name: 'Go to slide 2 of 3' })).toBeInTheDocument();
    });

    it('hides pagination when there is a single slide', () => {
      mockSlides([firstSlide]);
      render(<MobileHero />);
      expect(screen.queryByRole('group', { name: 'Choose slide' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Next slide' })).not.toBeInTheDocument();
    });

    it('moves to the next slide on a left swipe and back on a right swipe', () => {
      mockSlides([firstSlide, secondSlide]);
      render(<MobileHero />);

      touchSwipe(swipeArea(), 300, 100);
      expect(track()).toHaveStyle({ transform: 'translateX(-100%)' });
      expect(dots()[1]).toHaveAttribute('aria-current', 'true');
      expect(dots()[0]).not.toHaveAttribute('aria-current');

      touchSwipe(swipeArea(), 100, 300);
      expect(track()).toHaveStyle({ transform: 'translateX(-0%)' });
      expect(dots()[0]).toHaveAttribute('aria-current', 'true');
    });

    it('ignores short movements and vertical scrolling', () => {
      mockSlides([firstSlide, secondSlide]);
      render(<MobileHero />);

      touchSwipe(swipeArea(), 200, 170);
      touchSwipe(swipeArea(), 200, 120, 100, 420);
      expect(dots()[0]).toHaveAttribute('aria-current', 'true');
    });

    it('does not move past the first or last slide', () => {
      mockSlides([firstSlide, secondSlide]);
      render(<MobileHero />);

      touchSwipe(swipeArea(), 100, 300);
      expect(dots()[0]).toHaveAttribute('aria-current', 'true');
      touchSwipe(swipeArea(), 300, 100);
      touchSwipe(swipeArea(), 300, 100);
      expect(dots()[1]).toHaveAttribute('aria-current', 'true');
      expect(screen.getByRole('button', { name: 'Next slide' })).toBeDisabled();
    });

    it('navigates when a pagination dot or arrow button is clicked', async () => {
      mockSlides([firstSlide, secondSlide, thirdSlide]);
      const user = userEvent.setup();
      render(<MobileHero />);

      await user.click(screen.getByRole('button', { name: 'Go to slide 3 of 3' }));
      expect(dots()[2]).toHaveAttribute('aria-current', 'true');

      await user.click(screen.getByRole('button', { name: 'Previous slide' }));
      expect(dots()[1]).toHaveAttribute('aria-current', 'true');

      await user.click(screen.getByRole('button', { name: 'Next slide' }));
      expect(dots()[2]).toHaveAttribute('aria-current', 'true');
    });

    it('supports arrow key navigation', async () => {
      mockSlides([firstSlide, secondSlide]);
      const user = userEvent.setup();
      render(<MobileHero />);

      await user.click(screen.getByRole('button', { name: 'Go to slide 1 of 2' }));
      await user.keyboard('{ArrowRight}');
      expect(dots()[1]).toHaveAttribute('aria-current', 'true');
      await user.keyboard('{ArrowLeft}');
      expect(dots()[0]).toHaveAttribute('aria-current', 'true');
    });

    it('keeps links in every slide and only exposes the active slide to assistive tech', () => {
      mockSlides([firstSlide, secondSlide]);
      const { container } = render(<MobileHero />);

      expect(screen.getByRole('link', { name: 'Secure Your Shipment' })).toHaveAttribute(
        'href',
        '/dashboard',
      );
      expect(screen.queryByRole('link', { name: 'Browse Drivers' })).not.toBeInTheDocument();
      expect(
        container.querySelector('a[href="/drivers"]'),
      ).toHaveAttribute('href', '/drivers');
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    });

    it('shows the next slide content and links after navigating', async () => {
      mockSlides([firstSlide, secondSlide]);
      const user = userEvent.setup();
      render(<MobileHero />);

      await user.click(screen.getByRole('button', { name: 'Next slide' }));
      expect(screen.getByRole('link', { name: 'Browse Drivers' })).toHaveAttribute('href', '/drivers');
      expect(screen.queryByRole('link', { name: 'Secure Your Shipment' })).not.toBeInTheDocument();
    });

    it('stays on a valid slide when the slide collection shrinks', async () => {
      mockSlides([firstSlide, secondSlide, thirdSlide]);
      const user = userEvent.setup();
      const { rerender } = render(<MobileHero />);

      await user.click(screen.getByRole('button', { name: 'Go to slide 3 of 3' }));
      mockSlides([firstSlide, secondSlide]);
      rerender(<MobileHero />);

      expect(dots()).toHaveLength(2);
      expect(dots()[1]).toHaveAttribute('aria-current', 'true');
    });

    it('renders the loading skeleton instead of a carousel for an empty collection', () => {
      mockSlides([]);
      const { container } = render(<MobileHero />);
      expect(container.querySelectorAll('.animate-pulse').length).toBeGreaterThan(0);
      expect(screen.queryByTestId('hero-track')).not.toBeInTheDocument();
    });

    it('respects reduced motion on the track and dots', () => {
      mockSlides([firstSlide, secondSlide]);
      render(<MobileHero />);
      expect(track().className).toContain('motion-reduce:transition-none');
    });
  });
});
