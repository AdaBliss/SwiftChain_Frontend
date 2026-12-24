import { act, renderHook, waitFor } from '@testing-library/react';
import { useReceiptOCR, validateReceiptValues } from '../useReceiptOCR';
import { receiptOcrService } from '@/services/receiptOcrService';
import type { ReceiptOcrFields } from '@/types/receiptOcr';

jest.mock('@/services/receiptOcrService', () => ({
  receiptOcrService: { extract: jest.fn() },
}));
const extract = jest.mocked(receiptOcrService.extract);
const file = (name = 'r.png') => new File(['x'], name, { type: 'image/png' });
const fields: ReceiptOcrFields = { amount: 42.5, date: '2026-12-01', merchant: 'Acme' };

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => jest.clearAllMocks());

describe('validateReceiptValues', () => {
  it('passes valid values', () => {
    expect(validateReceiptValues({ amount: '12.5', date: '2026-01-02', merchant: 'Shop' })).toEqual({});
  });
  it('flags empty, non-positive, invalid and future values', () => {
    expect(validateReceiptValues({ amount: '', date: '', merchant: ' ' })).toEqual({
      amount: 'Amount is required.',
      date: 'Date is required.',
      merchant: 'Merchant is required.',
    });
    expect(validateReceiptValues({ amount: '0', date: '2026-02-30', merchant: 'a' })).toMatchObject({
      amount: 'Enter an amount greater than zero.',
      date: 'Enter a valid date.',
    });
    expect(validateReceiptValues({ amount: 'abc', date: '2999-01-01', merchant: 'a' })).toMatchObject({
      amount: 'Enter an amount greater than zero.',
      date: 'The receipt date cannot be in the future.',
    });
  });
});

describe('useReceiptOCR', () => {
  it('is idle until a receipt is scanned', () => {
    const { result } = renderHook(() => useReceiptOCR());
    expect(result.current.status).toBe('idle');
    expect(extract).not.toHaveBeenCalled();
  });

  it('shows processing, then exposes the extracted amount, date and merchant', async () => {
    const d = deferred<ReceiptOcrFields>();
    extract.mockReturnValue(d.promise);
    const { result } = renderHook(() => useReceiptOCR());

    act(() => result.current.scan(file()));
    expect(result.current.status).toBe('processing');
    expect(extract).toHaveBeenCalledWith(expect.any(File), expect.any(AbortSignal));

    await act(async () => d.resolve(fields));
    expect(result.current.status).toBe('success');
    expect(result.current.values).toEqual({ amount: '42.5', date: '2026-12-01', merchant: 'Acme' });
    expect(result.current.missingFields).toEqual([]);
    expect(result.current.isConfirmed).toBe(false);
  });

  it('reports fields the OCR engine could not detect', async () => {
    extract.mockResolvedValue({ amount: null, date: '2026-12-01', merchant: null });
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current.missingFields).toEqual(['amount', 'merchant']);
    expect(result.current.values.amount).toBe('');
  });

  it('surfaces an OCR failure and can retry the same file', async () => {
    extract.mockRejectedValueOnce(new Error('OCR engine unavailable'));
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe('OCR engine unavailable');

    extract.mockResolvedValueOnce(fields);
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current.error).toBeNull();
    expect(extract).toHaveBeenCalledTimes(2);
  });

  it('lets the user edit values and confirms the edited values, not the OCR output', async () => {
    extract.mockResolvedValue(fields);
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    await waitFor(() => expect(result.current.status).toBe('success'));

    act(() => result.current.setField('amount', '50'));
    act(() => result.current.setField('merchant', ' Corrected Ltd '));
    let confirmed: ReturnType<typeof result.current.confirm> = null;
    act(() => {
      confirmed = result.current.confirm();
    });

    expect(confirmed).toEqual({ amount: 50, date: '2026-12-01', merchant: 'Corrected Ltd' });
    expect(result.current.isConfirmed).toBe(true);
    expect(result.current.confirmedDetails).toEqual(confirmed);
  });

  it('blocks confirmation with invalid values and shows errors that clear as the user fixes them', async () => {
    extract.mockResolvedValue({ amount: null, date: null, merchant: null });
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    await waitFor(() => expect(result.current.status).toBe('success'));

    let confirmed: ReturnType<typeof result.current.confirm> = null;
    act(() => {
      confirmed = result.current.confirm();
    });
    expect(confirmed).toBeNull();
    expect(result.current.isConfirmed).toBe(false);
    expect(Object.keys(result.current.fieldErrors).sort()).toEqual(['amount', 'date', 'merchant']);

    act(() => result.current.setField('amount', '9'));
    expect(result.current.fieldErrors.amount).toBeUndefined();
    expect(result.current.fieldErrors.merchant).toBeDefined();
  });

  it('drops a confirmation when a value is edited afterwards', async () => {
    extract.mockResolvedValue(fields);
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    await waitFor(() => expect(result.current.status).toBe('success'));
    act(() => {
      result.current.confirm();
    });
    expect(result.current.isConfirmed).toBe(true);
    act(() => result.current.setField('amount', '60'));
    expect(result.current.isConfirmed).toBe(false);
  });

  it('keeps edits made while the scan is still running', async () => {
    const d = deferred<ReceiptOcrFields>();
    extract.mockReturnValue(d.promise);
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    act(() => result.current.setField('merchant', 'Typed by user'));

    await act(async () => d.resolve(fields));
    expect(result.current.values.merchant).toBe('Typed by user');
    expect(result.current.values.amount).toBe('42.5');
  });

  it('preserves edits across rerenders', async () => {
    extract.mockResolvedValue(fields);
    const { result, rerender } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    await waitFor(() => expect(result.current.status).toBe('success'));
    act(() => result.current.setField('amount', '77'));
    rerender();
    rerender();
    expect(result.current.values.amount).toBe('77');
  });

  it('discards a stale response when a newer receipt is uploaded', async () => {
    const first = deferred<ReceiptOcrFields>();
    const second = deferred<ReceiptOcrFields>();
    extract.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useReceiptOCR());

    act(() => result.current.scan(file('a.png')));
    const firstSignal = extract.mock.calls[0][1] as AbortSignal;
    act(() => result.current.scan(file('b.png')));
    expect(firstSignal.aborted).toBe(true);

    await act(async () => second.resolve({ amount: 2, date: '2026-12-02', merchant: 'Second' }));
    await act(async () => first.resolve({ amount: 1, date: '2026-12-01', merchant: 'First' }));

    expect(result.current.values).toEqual({ amount: '2', date: '2026-12-02', merchant: 'Second' });
    expect(result.current.status).toBe('success');
  });

  it('ignores a stale failure from a replaced upload', async () => {
    const first = deferred<ReceiptOcrFields>();
    extract.mockReturnValueOnce(first.promise).mockResolvedValueOnce(fields);
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file('a.png')));
    act(() => result.current.scan(file('b.png')));
    await waitFor(() => expect(result.current.status).toBe('success'));
    await act(async () => first.reject(new Error('late failure')));
    expect(result.current.status).toBe('success');
    expect(result.current.error).toBeNull();
  });

  it('starts a new receipt from a clean slate', async () => {
    extract.mockResolvedValue(fields);
    const { result } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file('a.png')));
    await waitFor(() => expect(result.current.status).toBe('success'));
    act(() => result.current.setField('amount', '1'));

    extract.mockResolvedValueOnce({ amount: 9, date: '2026-12-05', merchant: 'New' });
    act(() => result.current.scan(file('b.png')));
    await waitFor(() => expect(result.current.values.merchant).toBe('New'));
    expect(result.current.values.amount).toBe('9');
  });

  it('aborts the request on unmount and on reset', () => {
    extract.mockReturnValue(new Promise(() => {}));
    const { result, unmount } = renderHook(() => useReceiptOCR());
    act(() => result.current.scan(file()));
    const signal = extract.mock.calls[0][1] as AbortSignal;
    act(() => result.current.reset());
    expect(signal.aborted).toBe(true);
    expect(result.current.status).toBe('idle');

    act(() => result.current.scan(file()));
    const second = extract.mock.calls[1][1] as AbortSignal;
    unmount();
    expect(second.aborted).toBe(true);
  });
});
