import axios from 'axios';
import api from '@/lib/api';
import {
  RECEIPT_OCR_ENDPOINT,
  ReceiptOcrError,
  parseReceiptOcrResponse,
  receiptOcrService,
  validateReceiptImage,
} from '@/services/receiptOcrService';

jest.mock('@/lib/api', () => ({ __esModule: true, default: { post: jest.fn() } }));
const mockPost = api.post as jest.Mock;

const png = () => new File(['x'], 'r.png', { type: 'image/png' });
const ok = (ocr: unknown) => ({ success: true, data: { ocr } });

describe('validateReceiptImage', () => {
  it('accepts JPEG and PNG', () => {
    expect(validateReceiptImage(png())).toBeNull();
    expect(validateReceiptImage(new File(['x'], 'r.jpg', { type: 'image/jpeg' }))).toBeNull();
  });
  it('rejects other types, empty and oversized files', () => {
    expect(validateReceiptImage(new File(['x'], 'r.gif', { type: 'image/gif' }))).toMatch(/JPEG or PNG/);
    expect(validateReceiptImage(new File([], 'r.png', { type: 'image/png' }))).toMatch(/empty/);
    const big = new File(['x'], 'r.png', { type: 'image/png' });
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 });
    expect(validateReceiptImage(big)).toMatch(/5MB/);
  });
});

describe('parseReceiptOcrResponse', () => {
  it('returns amount, date and merchant', () => {
    expect(parseReceiptOcrResponse(ok({ amount: 42.5, date: '2026-12-01', merchant: ' Acme ' }))).toEqual({
      amount: 42.5,
      date: '2026-12-01',
      merchant: 'Acme',
    });
  });
  it('accepts numeric strings and ISO timestamps', () => {
    expect(parseReceiptOcrResponse(ok({ amount: '10.20', date: '2026-12-01T10:00:00Z', merchant: 'A' }))).toMatchObject({
      amount: 10.2,
      date: '2026-12-01',
    });
  });
  it('treats missing or null fields as not detected', () => {
    expect(parseReceiptOcrResponse(ok({}))).toEqual({ amount: null, date: null, merchant: null });
    expect(parseReceiptOcrResponse(ok({ amount: null, date: null, merchant: '  ' }))).toEqual({
      amount: null,
      date: null,
      merchant: null,
    });
  });
  it.each([
    ['non-object body', 'oops'],
    ['missing data', { success: true }],
    ['missing ocr', { success: true, data: {} }],
    ['array ocr', ok([])],
    ['success not true', { data: { ocr: {} } }],
    ['negative amount', ok({ amount: -1 })],
    ['NaN amount', ok({ amount: 'abc' })],
    ['bad date', ok({ date: '2026-13-45' })],
    ['non-string date', ok({ date: 20261201 })],
    ['non-string merchant', ok({ merchant: 5 })],
  ])('rejects an invalid response: %s', (_name, body) => {
    expect(() => parseReceiptOcrResponse(body)).toThrow(ReceiptOcrError);
  });
  it('surfaces the backend message when success is false', () => {
    expect(() => parseReceiptOcrResponse({ success: false, message: 'Blurry image' })).toThrow('Blurry image');
  });
});

describe('receiptOcrService.extract', () => {
  afterEach(() => jest.clearAllMocks());

  it('posts the file as multipart form data to the OCR endpoint', async () => {
    mockPost.mockResolvedValue({ data: ok({ amount: 5, date: '2026-12-01', merchant: 'Shop' }) });
    const controller = new AbortController();
    const file = png();

    const result = await receiptOcrService.extract(file, controller.signal);

    const [url, body, config] = mockPost.mock.calls[0];
    expect(url).toBe(RECEIPT_OCR_ENDPOINT);
    expect((body as FormData).get('file')).toBe(file);
    expect(config.signal).toBe(controller.signal);
    expect(result.merchant).toBe('Shop');
  });

  it('does not call the API for an unsupported file', async () => {
    await expect(receiptOcrService.extract(new File(['x'], 'r.pdf', { type: 'application/pdf' }))).rejects.toThrow(/JPEG or PNG/);
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('maps a network failure to a friendly message', async () => {
    mockPost.mockRejectedValue(new axios.AxiosError('Network Error'));
    await expect(receiptOcrService.extract(png())).rejects.toThrow(/Network error/);
  });

  it('uses the backend error message for an OCR failure', async () => {
    const error = new axios.AxiosError('bad', '500', undefined, undefined, {
      status: 500,
      data: { success: false, message: 'OCR engine unavailable' },
    } as never);
    mockPost.mockRejectedValue(error);
    await expect(receiptOcrService.extract(png())).rejects.toThrow('OCR engine unavailable');
  });

  it('maps authorization failures', async () => {
    const error = new axios.AxiosError('no', '401', undefined, undefined, { status: 401, data: {} } as never);
    mockPost.mockRejectedValue(error);
    await expect(receiptOcrService.extract(png())).rejects.toThrow(/not authorized/);
  });

  it('rejects an invalid response body', async () => {
    mockPost.mockResolvedValue({ data: { success: true, data: { ocr: { amount: -3 } } } });
    await expect(receiptOcrService.extract(png())).rejects.toThrow(/unexpected response/);
  });

  it('rethrows cancellations unchanged', async () => {
    const cancel = new axios.CanceledError('canceled');
    mockPost.mockRejectedValue(cancel);
    await expect(receiptOcrService.extract(png())).rejects.toBe(cancel);
  });
});
