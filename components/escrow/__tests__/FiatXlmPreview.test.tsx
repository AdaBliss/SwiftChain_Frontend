/**
 * Tests for FiatXlmPreview component
 *
 * Covers:
 * - Rendering of payment details
 * - Warning display for 2% slippage
 * - Critical warning with checkbox for 5% slippage
 * - Submission blocking when acknowledgment not checked
 * - Button state management
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { FiatXlmPreview } from '@/components/escrow/FiatXlmPreview';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageContext, type Locale } from '@/contexts/LanguageContext';

// Mock the hook
jest.mock('@/hooks/useFiatXlmSlippage', () => ({
  useFiatXlmSlippage: jest.fn(),
}));

import { useFiatXlmSlippage } from '@/hooks/useFiatXlmSlippage';

// Mock the API; formatting is exercised for real
jest.mock('@/services/currencyRateService', () => ({
  currencyRateService: {
    getXlmRate: jest.fn(async (fiatCode: string) => ({
      fiatCode,
      xlmRate: fiatCode === 'NGN' ? 1000 : 0.5,
      updatedAt: '2026-01-01T00:00:00Z',
    })),
  },
}));

const createQueryClient = () => new QueryClient();

const mockUseFiatXlmSlippage = useFiatXlmSlippage as jest.Mock;

describe('FiatXlmPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseFiatXlmSlippage.mockReturnValue({
      quotedRate: 1000,
      slippage: null,
      isVolatile: false,
      requiresAcknowledgment: false,
      isAcknowledged: false,
      setAcknowledged: jest.fn(),
      startQuote: jest.fn(),
      stopQuote: jest.fn(),
      isLoadingRate: false,
    });
  });

  const renderComponent = (props: Partial<React.ComponentProps<typeof FiatXlmPreview>> = {}) => {
    const defaultProps = {
      xlmAmount: 10,
      quotedNgnAmount: 10000,
      currentRate: 1000,
      onConfirm: jest.fn(),
      onCancel: jest.fn(),
      ...props,
    };

    const queryClient = createQueryClient();
    return render(
      <QueryClientProvider client={queryClient}>
        <FiatXlmPreview {...defaultProps} />
      </QueryClientProvider>
    );
  };

  describe('rendering', () => {
    it('should render the component with payment details', () => {
      renderComponent();

      expect(screen.getByText('Payment Confirmation')).toBeInTheDocument();
      expect(screen.getByText('Review before confirming the payment')).toBeInTheDocument();
      expect(screen.getByText('10.00 XLM')).toBeInTheDocument();
    });

    it('should display the quoted NGN amount', () => {
      renderComponent({ xlmAmount: 10, quotedNgnAmount: 10000 });

      expect(screen.getByText(/Quoted Rate/)).toBeInTheDocument();
    });

    it('should render confirm and cancel buttons', () => {
      renderComponent();

      const buttons = screen.getAllByRole('button');
      expect(buttons.length).toBeGreaterThanOrEqual(2);
    });

    it('should call onCancel when cancel button is clicked', () => {
      const mockCancel = jest.fn();
      renderComponent({ onCancel: mockCancel });

      const cancelButton = screen.getByRole('button', { name: /Cancel/i });
      fireEvent.click(cancelButton);

      expect(mockCancel).toHaveBeenCalled();
    });
  });

  describe('locale', () => {
    const renderWithLocale = (locale: Locale | undefined) => {
      if (locale) localStorage.setItem('swiftchain-language', locale);
      return render(
        <QueryClientProvider client={createQueryClient()}>
          <LanguageContext.Provider
            value={{ locale: locale as Locale, setLocale: jest.fn() }}
          >
            <FiatXlmPreview
              xlmAmount={10}
              quotedNgnAmount={12345.6}
              currentRate={1000}
              onConfirm={jest.fn()}
              onCancel={jest.fn()}
            />
          </LanguageContext.Provider>
        </QueryClientProvider>,
      );
    };

    const format = (amount: number, currency: string, locale: string) =>
      new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
      }).format(amount);

    afterEach(() => {
      localStorage.clear();
      jest.restoreAllMocks();
    });

    // Hausa puts a space after the symbol, so it differs from en-NG.
    it.each<Locale>(['en', 'ha'])('formats fiat amounts for %s', async (locale) => {
      const { container } = renderWithLocale(locale);

      expect(await screen.findByText('(USD)')).toBeInTheDocument();
      expect(container).toHaveTextContent(format(12345.6, 'NGN', locale).replace(/\s/g, ' '));
      expect(container).toHaveTextContent(format(1234.56, 'NGN', locale).replace(/\s/g, ' '));
      expect(container).toHaveTextContent(format(5, 'USD', locale).replace(/\s/g, ' '));
    });

    it('falls back to en-US when no locale is set', () => {
      const numberFormat = jest.spyOn(Intl, 'NumberFormat');
      renderWithLocale(undefined);

      expect(numberFormat.mock.calls.length).toBeGreaterThan(0);
      numberFormat.mock.calls.forEach(([locales]) => {
        expect(locales).toEqual(['en-US', 'en-US']);
      });
    });
  });

  describe('warning display', () => {
    it('should not display warning when slippage is minimal', () => {
      renderComponent();

      expect(screen.queryByText(/FX Rate Volatility Detected/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/High FX Rate Volatility/i)).not.toBeInTheDocument();
    });

    it('should display warning for volatile slippage (>2%)', () => {
      mockUseFiatXlmSlippage.mockReturnValue({
        quotedRate: 1000,
        slippage: {
          slippagePercent: 3,
          isVolatile: true,
          requiresAcknowledgment: false,
          currentRate: 1030,
          quotedRate: 1000,
        },
        isVolatile: true,
        requiresAcknowledgment: false,
        isAcknowledged: false,
        setAcknowledged: jest.fn(),
        startQuote: jest.fn(),
        stopQuote: jest.fn(),
        isLoadingRate: false,
      });

      renderComponent({ currentRate: 1030 });

      expect(screen.getByText(/FX Rate Volatility Detected/i)).toBeInTheDocument();
    });

    it('should display critical warning for slippage >5%', () => {
      mockUseFiatXlmSlippage.mockReturnValue({
        quotedRate: 1000,
        slippage: {
          slippagePercent: 6,
          isVolatile: true,
          requiresAcknowledgment: true,
          currentRate: 1060,
          quotedRate: 1000,
        },
        isVolatile: true,
        requiresAcknowledgment: true,
        isAcknowledged: false,
        setAcknowledged: jest.fn(),
        startQuote: jest.fn(),
        stopQuote: jest.fn(),
        isLoadingRate: false,
      });

      renderComponent({ currentRate: 1060 });

      expect(screen.getByText(/High FX Rate Volatility/i)).toBeInTheDocument();
    });
  });

  describe('acknowledgment checkbox', () => {
    beforeEach(() => {
      mockUseFiatXlmSlippage.mockReturnValue({
        quotedRate: 1000,
        slippage: {
          slippagePercent: 6,
          isVolatile: true,
          requiresAcknowledgment: true,
          currentRate: 1060,
          quotedRate: 1000,
        },
        isVolatile: true,
        requiresAcknowledgment: true,
        isAcknowledged: false,
        setAcknowledged: jest.fn(),
        startQuote: jest.fn(),
        stopQuote: jest.fn(),
        isLoadingRate: false,
      });
    });

    it('should show checkbox when slippage is critical', () => {
      renderComponent({ currentRate: 1060 });

      const checkbox = screen.getByLabelText(/I acknowledge the rate volatility/i) as HTMLInputElement;
      expect(checkbox).toBeInTheDocument();
      expect(checkbox.checked).toBe(false);
    });

    it('should block submission when checkbox is not checked', () => {
      renderComponent({ currentRate: 1060 });

      const buttons = screen.getAllByRole('button');
      const confirmBtn = buttons.find(btn => btn.textContent?.includes('Confirm'));
      
      expect(confirmBtn).toBeDisabled();
    });

    it('should enable submission after acknowledgment', () => {
      mockUseFiatXlmSlippage.mockReturnValue({
        quotedRate: 1000,
        slippage: {
          slippagePercent: 6,
          isVolatile: true,
          requiresAcknowledgment: true,
          currentRate: 1060,
          quotedRate: 1000,
        },
        isVolatile: true,
        requiresAcknowledgment: true,
        isAcknowledged: true,
        setAcknowledged: jest.fn(),
        startQuote: jest.fn(),
        stopQuote: jest.fn(),
        isLoadingRate: false,
      });

      const mockConfirm = jest.fn();
      renderComponent({ onConfirm: mockConfirm, currentRate: 1060 });

      const buttons = screen.getAllByRole('button');
      const confirmBtn = buttons.find(btn => btn.textContent?.includes('Confirm'));
      
      expect(confirmBtn).not.toBeDisabled();
    });
  });

  describe('submission behavior', () => {
    it('should call onConfirm when confirm button is clicked', () => {
      const mockConfirm = jest.fn();
      renderComponent({ onConfirm: mockConfirm });

      const buttons = screen.getAllByRole('button');
      const confirmBtn = buttons.find(btn => btn.textContent?.includes('Confirm'));
      fireEvent.click(confirmBtn!);

      expect(mockConfirm).toHaveBeenCalled();
    });

    it('should show loading state during submission', () => {
      renderComponent({ isSubmitting: true });

      expect(screen.getByText(/Processing…/)).toBeInTheDocument();
    });
  });

  describe('rate change display', () => {
    it('should display current rate when it differs from quoted rate', () => {
      mockUseFiatXlmSlippage.mockReturnValue({
        quotedRate: 1000,
        slippage: {
          slippagePercent: 3,
          isVolatile: true,
          requiresAcknowledgment: false,
          currentRate: 1030,
          quotedRate: 1000,
        },
        isVolatile: true,
        requiresAcknowledgment: false,
        isAcknowledged: false,
        setAcknowledged: jest.fn(),
        startQuote: jest.fn(),
        stopQuote: jest.fn(),
        isLoadingRate: false,
      });

      renderComponent({ currentRate: 1030 });

      expect(screen.getByText(/Current Rate/)).toBeInTheDocument();
    });
  });

  describe('loading states', () => {
    it('should show loading state when fetching rates', () => {
      mockUseFiatXlmSlippage.mockReturnValue({
        quotedRate: 1000,
        slippage: null,
        isVolatile: false,
        requiresAcknowledgment: false,
        isAcknowledged: false,
        setAcknowledged: jest.fn(),
        startQuote: jest.fn(),
        stopQuote: jest.fn(),
        isLoadingRate: true,
      });

      renderComponent();

      expect(screen.getByText(/Checking current rates/i)).toBeInTheDocument();
    });
  });
});
