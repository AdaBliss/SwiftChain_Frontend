import { act, renderHook, waitFor } from '@testing-library/react';
import { useCustomsAutoFill } from '@/hooks/useCustomsAutoFill';
import { customsService } from '@/services/customsService';
import type { CustomsSuggestion } from '@/types/customsDocumentation';

jest.mock('@/services/customsService', () => ({
  customsService: { getCustomsSuggestions: jest.fn() },
}));

const mockedGet = jest.mocked(customsService.getCustomsSuggestions);

const suggestion = (code: string, extra: CustomsSuggestion['fields'] = {}) => ({
  hsCodes: [{ code, description: `Goods ${code}` }],
  fields: { hsCode: code, goodsDescription: `Goods ${code}`, ...extra },
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useCustomsAutoFill', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does not request suggestions without both origin and destination', async () => {
    const { result, rerender } = renderHook((props) => useCustomsAutoFill(props), {
      initialProps: { origin: 'Lagos', destination: '' },
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    expect(mockedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);

    rerender({ origin: '  ', destination: 'Accra' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it('requests suggestions with the route, shows loading, then fills values', async () => {
    const pending = deferred<CustomsSuggestion>();
    mockedGet.mockReturnValue(pending.promise);

    const { result } = renderHook(() =>
      useCustomsAutoFill({ origin: ' Lagos ', destination: 'Accra' }),
    );

    await waitFor(() => expect(result.current.isLoading).toBe(true));
    expect(mockedGet).toHaveBeenCalledWith('Lagos', 'Accra', expect.any(AbortSignal));

    await act(async () => {
      pending.resolve(suggestion('8517', { countryOfOrigin: 'Nigeria' }));
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.values).toEqual({
      hsCode: '8517',
      goodsDescription: 'Goods 8517',
      countryOfOrigin: 'Nigeria',
    });
    expect(result.current.hsCodeSuggestions).toEqual([
      { code: '8517', description: 'Goods 8517' },
    ]);
    expect(result.current.isEmpty).toBe(false);
  });

  it('flags an empty backend response and leaves fields blank', async () => {
    mockedGet.mockResolvedValue({ hsCodes: [], fields: {} });
    const { result } = renderHook(() =>
      useCustomsAutoFill({ origin: 'Lagos', destination: 'Accra' }),
    );

    await waitFor(() => expect(result.current.isEmpty).toBe(true));
    expect(result.current.values.hsCode).toBe('');
  });

  it('exposes API failures and recovers on retry', async () => {
    mockedGet.mockRejectedValueOnce(new Error('Customs service unavailable'));
    const { result } = renderHook(() =>
      useCustomsAutoFill({ origin: 'Lagos', destination: 'Accra' }),
    );

    await waitFor(() =>
      expect(result.current.errorMessage).toBe('Customs service unavailable'),
    );

    mockedGet.mockResolvedValueOnce(suggestion('8517'));
    act(() => result.current.retry());

    await waitFor(() => expect(result.current.values.hsCode).toBe('8517'));
    expect(result.current.errorMessage).toBeNull();
  });

  it('does not make a duplicate request when rerendered with the same route', async () => {
    mockedGet.mockResolvedValue(suggestion('8517'));
    const { result, rerender } = renderHook(
      (props) => useCustomsAutoFill(props),
      { initialProps: { origin: 'Lagos', destination: 'Accra' } },
    );
    await waitFor(() => expect(result.current.values.hsCode).toBe('8517'));

    rerender({ origin: 'Lagos', destination: 'Accra' });
    rerender({ origin: ' Lagos', destination: 'Accra ' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });

    expect(mockedGet).toHaveBeenCalledTimes(1);
  });

  it('refreshes untouched fields when the route changes', async () => {
    mockedGet
      .mockResolvedValueOnce(suggestion('8517'))
      .mockResolvedValueOnce(suggestion('6403'));
    const { result, rerender } = renderHook(
      (props) => useCustomsAutoFill(props),
      { initialProps: { origin: 'Lagos', destination: 'Accra' } },
    );
    await waitFor(() => expect(result.current.values.hsCode).toBe('8517'));

    rerender({ origin: 'Lagos', destination: 'Nairobi' });
    await waitFor(() => expect(result.current.values.hsCode).toBe('6403'));
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it('preserves manual overrides when a new suggestion arrives', async () => {
    mockedGet
      .mockResolvedValueOnce(suggestion('8517'))
      .mockResolvedValueOnce(suggestion('6403', { countryOfOrigin: 'Kenya' }));
    const { result, rerender } = renderHook(
      (props) => useCustomsAutoFill(props),
      { initialProps: { origin: 'Lagos', destination: 'Accra' } },
    );
    await waitFor(() => expect(result.current.values.hsCode).toBe('8517'));

    act(() => result.current.setFieldValue('hsCode', '9999.00'));
    expect(result.current.isDirty('hsCode')).toBe(true);
    expect(result.current.isDirty('goodsDescription')).toBe(false);

    rerender({ origin: 'Lagos', destination: 'Nairobi' });
    await waitFor(() => expect(result.current.values.countryOfOrigin).toBe('Kenya'));

    expect(result.current.values.hsCode).toBe('9999.00');
    expect(result.current.values.goodsDescription).toBe('Goods 6403');
  });

  it('keeps an edit made while the request is still in flight', async () => {
    const pending = deferred<CustomsSuggestion>();
    mockedGet.mockReturnValue(pending.promise);
    const { result } = renderHook(() =>
      useCustomsAutoFill({ origin: 'Lagos', destination: 'Accra' }),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(true));

    act(() => result.current.setFieldValue('hsCode', 'MINE'));
    await act(async () => {
      pending.resolve(suggestion('8517'));
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.values.hsCode).toBe('MINE');
    expect(result.current.values.goodsDescription).toBe('Goods 8517');
  });

  it('ignores a stale response that resolves after a newer route', async () => {
    const first = deferred<CustomsSuggestion>();
    const second = deferred<CustomsSuggestion>();
    mockedGet
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { result, rerender } = renderHook(
      (props) => useCustomsAutoFill(props),
      { initialProps: { origin: 'Lagos', destination: 'Accra' } },
    );
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(1));

    rerender({ origin: 'Lagos', destination: 'Nairobi' });
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2));
    expect(mockedGet.mock.calls[0][2]?.aborted).toBe(true);

    await act(async () => {
      second.resolve(suggestion('6403'));
    });
    await waitFor(() => expect(result.current.values.hsCode).toBe('6403'));

    await act(async () => {
      first.resolve(suggestion('8517'));
    });
    expect(result.current.values.hsCode).toBe('6403');
  });

  it('clears auto-filled values but keeps user edits when the route becomes incomplete', async () => {
    mockedGet.mockResolvedValue(suggestion('8517'));
    const { result, rerender } = renderHook(
      (props) => useCustomsAutoFill(props),
      { initialProps: { origin: 'Lagos', destination: 'Accra' } },
    );
    await waitFor(() => expect(result.current.values.hsCode).toBe('8517'));
    act(() => result.current.setFieldValue('goodsDescription', 'Phones'));

    rerender({ origin: 'Lagos', destination: '' });

    await waitFor(() => expect(result.current.values.hsCode).toBe(''));
    expect(result.current.values.goodsDescription).toBe('Phones');
  });

  it('does not update state after unmount', async () => {
    const pending = deferred<CustomsSuggestion>();
    mockedGet.mockReturnValue(pending.promise);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { unmount } = renderHook(() =>
      useCustomsAutoFill({ origin: 'Lagos', destination: 'Accra' }),
    );
    await waitFor(() => expect(mockedGet).toHaveBeenCalled());

    unmount();
    await act(async () => {
      pending.resolve(suggestion('8517'));
    });

    expect(mockedGet.mock.calls[0][2]?.aborted).toBe(true);
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
