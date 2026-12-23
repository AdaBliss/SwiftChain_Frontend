/**
 * httpClient 401 handling.
 *
 * Axios is mocked at the module boundary so the real response interceptor that
 * lib/httpClient.ts registers is captured and exercised, rather than a helper
 * re-implemented inside the test.
 */

type ResponseRejected = (error: unknown) => Promise<unknown>;

const mockResponseUse = jest.fn();
const mockRequestUse = jest.fn();

jest.mock('axios', () => {
  const instance = {
    defaults: {},
    interceptors: {
      request: { use: (...args: unknown[]) => mockRequestUse(...args) },
      response: { use: (...args: unknown[]) => mockResponseUse(...args) },
    },
  };
  const axiosMock = {
    create: jest.fn(() => instance),
    isCancel: jest.fn(() => false),
    isAxiosError: jest.fn(() => true),
  };
  return { __esModule: true, default: axiosMock, ...axiosMock };
});

jest.mock('@/lib/analytics', () => ({
  normalizeApiPath: jest.fn((path: string) => path),
  track: jest.fn(),
}));

import { AUTH_REQUIRED_EVENT } from '@/lib/httpClient';
import { TOKEN_KEY } from '@/lib/auth-token';

function unauthorizedError(status: number, url = '/api/protected') {
  return { response: { status }, config: { method: 'get', url } };
}

describe('httpClient response interceptor: 401 Unauthorized', () => {
  // Captured once at import time, before any test clears the mocks.
  const onRejected = mockResponseUse.mock.calls[0][1] as ResponseRejected;
  const onFulfilled = mockResponseUse.mock.calls[0][0] as (value: unknown) => unknown;

  let removeItemSpy: jest.SpyInstance;
  let authListener: jest.Mock;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    localStorage.clear();
    removeItemSpy = jest.spyOn(Storage.prototype, 'removeItem');
    authListener = jest.fn();
    window.addEventListener(AUTH_REQUIRED_EVENT, authListener);
    // jsdom reports an unimplemented-navigation error through console.error if
    // anything tries to navigate; keep it observable.
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    window.removeEventListener(AUTH_REQUIRED_EVENT, authListener);
    removeItemSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('registers exactly one response interceptor', () => {
    expect(mockResponseUse).toHaveBeenCalledTimes(1);
  });

  it('removes the auth token, fires the auth event and does not navigate', async () => {
    localStorage.setItem(TOKEN_KEY, 'jwt');
    const pathBefore = window.location.pathname;
    const error = unauthorizedError(401);

    await expect(onRejected(error)).rejects.toBe(error);

    expect(removeItemSpy).toHaveBeenCalledWith('authToken');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(authListener).toHaveBeenCalledTimes(1);
    const event = authListener.mock.calls[0][0] as CustomEvent;
    expect(event).toBeInstanceOf(CustomEvent);
    expect(event.detail).toEqual({ status: 401 });
    expect(window.location.pathname).toBe(pathBefore);
    // window.location.assign cannot be replaced in jsdom, but any attempted
    // navigation (assign, replace or href) is reported as a "not implemented:
    // navigation" error, so its absence proves no redirect happened.
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('still rejects with the original error so callers can handle it', async () => {
    const error = unauthorizedError(401);
    await expect(onRejected(error)).rejects.toBe(error);
  });

  it('handles a 401 when no token was stored', async () => {
    await expect(onRejected(unauthorizedError(401))).rejects.toBeDefined();

    expect(removeItemSpy).toHaveBeenCalledWith('authToken');
    expect(authListener).toHaveBeenCalledTimes(1);
  });

  it('fires the auth event once per unauthorized response', async () => {
    localStorage.setItem(TOKEN_KEY, 'jwt');

    await expect(onRejected(unauthorizedError(401, '/a'))).rejects.toBeDefined();
    await expect(onRejected(unauthorizedError(401, '/b'))).rejects.toBeDefined();
    await expect(onRejected(unauthorizedError(401, '/c'))).rejects.toBeDefined();

    expect(authListener).toHaveBeenCalledTimes(3);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it.each([400, 403, 404, 500])(
    'does not treat a %i response as unauthorized',
    async (status) => {
      localStorage.setItem(TOKEN_KEY, 'jwt');
      const error = unauthorizedError(status);

      await expect(onRejected(error)).rejects.toBe(error);

      expect(removeItemSpy).not.toHaveBeenCalled();
      expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt');
      expect(authListener).not.toHaveBeenCalled();
    },
  );

  it('does not treat a network error without a response as unauthorized', async () => {
    localStorage.setItem(TOKEN_KEY, 'jwt');
    const error = { config: { method: 'get', url: '/x' } };

    await expect(onRejected(error)).rejects.toBe(error);

    expect(authListener).not.toHaveBeenCalled();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('jwt');
  });

  it('passes successful responses through untouched', () => {
    const response = { status: 200, data: { ok: true } };
    expect(onFulfilled(response)).toBe(response);
    expect(authListener).not.toHaveBeenCalled();
  });
});
