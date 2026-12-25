import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AddressAutocomplete from '@/components/logistics/AddressAutocomplete';
import { ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS } from '@/hooks/useAddressAutocomplete';
import { fetchPlaceSuggestions } from '@/services/places';
import { mockLagosSuggestions } from '../../../__tests__/__mocks__/placesMockData';

jest.mock('@/services/places', () => ({
  fetchPlaceSuggestions: jest.fn(),
}));

const fetchMock = fetchPlaceSuggestions as jest.MockedFunction<typeof fetchPlaceSuggestions>;
const PLACEHOLDER = /start typing an address/i;

function typeInto(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('AddressAutocomplete debounce', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(mockLagosSuggestions);
  });

  afterEach(() => {
    act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('debounces by exactly 300ms', () => {
    expect(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS).toBe(300);
  });

  it('calls the Places service once, with the final value, after rapid typing', async () => {
    render(<AddressAutocomplete />);
    const input = screen.getByPlaceholderText(PLACEHOLDER);

    for (const value of ['L', 'La', 'Lag', 'Lago', 'Lagos']) {
      typeInto(input, value);
    }

    expect(fetchMock).not.toHaveBeenCalled();

    await advance(299);
    expect(fetchMock).not.toHaveBeenCalled();

    await advance(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('Lagos');
    expect(fetchMock).not.toHaveBeenCalledWith('L');
    expect(fetchMock).not.toHaveBeenCalledWith('Lag');
  });

  it('restarts the 300ms window on every keystroke', async () => {
    render(<AddressAutocomplete />);
    const input = screen.getByPlaceholderText(PLACEHOLDER);

    typeInto(input, 'La');
    await advance(200);
    typeInto(input, 'Lag');
    await advance(200);

    // 400ms since the first keystroke, but only 200ms since the last one.
    expect(fetchMock).not.toHaveBeenCalled();

    await advance(100);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('Lag');
  });

  it('does not call the Places service for an empty input', async () => {
    render(<AddressAutocomplete />);

    await advance(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS * 2);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('clears suggestions without a Places call when the input is cleared', async () => {
    render(<AddressAutocomplete />);
    const input = screen.getByPlaceholderText(PLACEHOLDER);

    typeInto(input, 'Lagos');
    await advance(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS);
    expect(await screen.findByText(mockLagosSuggestions[0].place_name)).toBeInTheDocument();

    typeInto(input, '');
    await advance(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(mockLagosSuggestions[0].place_name)).not.toBeInTheDocument();
  });

  it('never calls the Places service if unmounted before the debounce completes', async () => {
    const { unmount } = render(<AddressAutocomplete />);
    typeInto(screen.getByPlaceholderText(PLACEHOLDER), 'Lagos');

    await advance(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS - 1);
    unmount();
    await advance(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS * 2);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows no suggestions and recovers when the Places service fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('Places unavailable'));
    render(<AddressAutocomplete />);
    const input = screen.getByPlaceholderText(PLACEHOLDER);

    typeInto(input, 'Lagos');
    await advance(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/searching/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();

    typeInto(input, 'Lagos Island');
    await advance(ADDRESS_AUTOCOMPLETE_DEBOUNCE_MS);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith('Lagos Island');
    expect(await screen.findByText(mockLagosSuggestions[0].place_name)).toBeInTheDocument();
  });
});
