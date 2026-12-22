import { act, renderHook, waitFor } from '@testing-library/react';
import { useForcedTheme } from '@/hooks/useForcedTheme';
import { themeService } from '@/services/themeService';
import { useAuthStore } from '@/store/authStore';

jest.mock('@/services/themeService', () => ({
  themeService: { getThemePreference: jest.fn() },
}));

const getThemePreference = themeService.getThemePreference as jest.Mock;

describe('useForcedTheme', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    act(() => {
      useAuthStore
        .getState()
        .setUser({ id: '1', email: 'ada@example.com', role: 'Customer' });
    });
  });

  afterEach(() => {
    act(() => useAuthStore.getState().clearUser());
  });

  it('returns the theme the backend enforces', async () => {
    getThemePreference.mockResolvedValue({ theme: 'light', forcedTheme: 'dark' });
    const { result } = renderHook(() => useForcedTheme());

    await waitFor(() => expect(result.current.forcedTheme).toBe('dark'));
  });

  it('returns undefined when no theme is enforced', async () => {
    getThemePreference.mockResolvedValue({ theme: 'dark', forcedTheme: null });
    const { result } = renderHook(() => useForcedTheme());

    await act(async () => {});
    expect(getThemePreference).toHaveBeenCalledTimes(1);
    expect(result.current.forcedTheme).toBeUndefined();
  });

  it('returns undefined when the request fails', async () => {
    getThemePreference.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useForcedTheme());

    await act(async () => {});
    expect(result.current.forcedTheme).toBeUndefined();
  });

  it('makes no request for signed-out visitors', () => {
    act(() => useAuthStore.getState().clearUser());
    const { result } = renderHook(() => useForcedTheme());

    expect(getThemePreference).not.toHaveBeenCalled();
    expect(result.current.forcedTheme).toBeUndefined();
  });

  it('drops the enforced theme on sign-out', async () => {
    getThemePreference.mockResolvedValue({ theme: 'light', forcedTheme: 'dark' });
    const { result } = renderHook(() => useForcedTheme());
    await waitFor(() => expect(result.current.forcedTheme).toBe('dark'));

    act(() => useAuthStore.getState().clearUser());
    expect(result.current.forcedTheme).toBeUndefined();
  });
});
