import { renderHook, act } from '@testing-library/react';
import useOffline from '@/hooks/useOffline';
import { networkService } from '@/services/networkService';

jest.mock('@/services/networkService', () => ({
  networkService: {
    getIsOnline: jest.fn(),
    checkConnectivity: jest.fn(),
  },
}));

/** Resolves once all pending microtasks have flushed (safe under fake timers). */
const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('useOffline', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should initialize with the current network status', () => {
    (networkService.getIsOnline as jest.Mock).mockReturnValue(true);
    const { result } = renderHook(() => useOffline());
    expect(result.current.isOnline).toBe(true);
    expect(networkService.getIsOnline).toHaveBeenCalled();
  });

  it('trusts an offline event immediately, without verification', async () => {
    (networkService.getIsOnline as jest.Mock).mockReturnValue(true);
    const { result } = renderHook(() => useOffline());

    await act(async () => {
      window.dispatchEvent(new Event('offline'));
      await flushMicrotasks();
    });

    expect(result.current.isOnline).toBe(false);
    expect(result.current.showBackOnline).toBe(false);
    expect(networkService.checkConnectivity).not.toHaveBeenCalled();
  });

  it('verifies an online event against the backend before flipping isOnline', async () => {
    (networkService.getIsOnline as jest.Mock).mockReturnValue(false);
    (networkService.checkConnectivity as jest.Mock).mockResolvedValue(true);
    const { result } = renderHook(() => useOffline());

    window.dispatchEvent(new Event('offline'));
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await flushMicrotasks();
    });

    expect(networkService.checkConnectivity).toHaveBeenCalledTimes(1);
    expect(result.current.isOnline).toBe(true);
    expect(result.current.showBackOnline).toBe(true);

    act(() => {
      jest.advanceTimersByTime(2000);
    });

    expect(result.current.isOnline).toBe(true);
    expect(result.current.showBackOnline).toBe(false);
  });

  it('stays offline when the backend reachability check fails', async () => {
    (networkService.getIsOnline as jest.Mock).mockReturnValue(false);
    (networkService.checkConnectivity as jest.Mock).mockResolvedValue(false);
    const { result } = renderHook(() => useOffline());

    window.dispatchEvent(new Event('offline'));
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await flushMicrotasks();
    });

    expect(result.current.isOnline).toBe(false);
    expect(result.current.showBackOnline).toBe(false);
  });

  it('ignores a stale verification result superseded by a later offline event (flapping)', async () => {
    (networkService.getIsOnline as jest.Mock).mockReturnValue(false);

    let resolveFirstCheck: (_value: boolean) => void = () => {};
    const firstCheck = new Promise<boolean>((resolve) => {
      resolveFirstCheck = resolve;
    });
    (networkService.checkConnectivity as jest.Mock).mockReturnValueOnce(
      firstCheck
    );

    const { result } = renderHook(() => useOffline());

    // Network flaps online -> offline before the first verification resolves.
    act(() => {
      window.dispatchEvent(new Event('online'));
      window.dispatchEvent(new Event('offline'));
    });

    expect(result.current.isOnline).toBe(false);

    // The stale "online" check finally resolves (true) — it must be ignored.
    await act(async () => {
      resolveFirstCheck(true);
      await flushMicrotasks();
    });

    expect(result.current.isOnline).toBe(false);
    expect(result.current.showBackOnline).toBe(false);
  });

  it('should cleanup event listeners and abort in-flight verification on unmount', () => {
    (networkService.getIsOnline as jest.Mock).mockReturnValue(true);

    const { unmount } = renderHook(() => useOffline());
    unmount();

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(networkService.checkConnectivity).not.toHaveBeenCalled();
  });

  describe('generation guard under rapid connectivity changes', () => {
    const deferred = () => {
      let resolve: (_value: boolean) => void = () => {};
      const promise = new Promise<boolean>((res) => {
        resolve = res;
      });
      return { promise, resolve };
    };

    it('stays offline when the first online check resolves after offline -> online -> offline', async () => {
      (networkService.getIsOnline as jest.Mock).mockReturnValue(true);
      const firstCheck = deferred();
      (networkService.checkConnectivity as jest.Mock).mockReturnValueOnce(firstCheck.promise);

      const { result } = renderHook(() => useOffline());

      act(() => {
        window.dispatchEvent(new Event('offline'));
      });
      expect(result.current.isOnline).toBe(false);

      act(() => {
        window.dispatchEvent(new Event('online'));
      });
      expect(networkService.checkConnectivity).toHaveBeenCalledTimes(1);
      expect(result.current.isOnline).toBe(false);

      act(() => {
        window.dispatchEvent(new Event('offline'));
      });
      expect(result.current.isOnline).toBe(false);

      await act(async () => {
        firstCheck.resolve(true);
        await flushMicrotasks();
      });

      expect(result.current.isOnline).toBe(false);
      expect(result.current.showBackOnline).toBe(false);
    });

    it('aborts the superseded verification', () => {
      (networkService.getIsOnline as jest.Mock).mockReturnValue(false);
      (networkService.checkConnectivity as jest.Mock).mockReturnValue(new Promise(() => {}));
      renderHook(() => useOffline());

      act(() => {
        window.dispatchEvent(new Event('online'));
      });
      const signal = (networkService.checkConnectivity as jest.Mock).mock.calls[0][0] as AbortSignal;
      expect(signal.aborted).toBe(false);

      act(() => {
        window.dispatchEvent(new Event('offline'));
      });
      expect(signal.aborted).toBe(true);
    });

    it('only the latest of several rapid online events decides the state', async () => {
      (networkService.getIsOnline as jest.Mock).mockReturnValue(false);
      const first = deferred();
      const second = deferred();
      (networkService.checkConnectivity as jest.Mock)
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise);

      const { result } = renderHook(() => useOffline());

      act(() => {
        window.dispatchEvent(new Event('online'));
        window.dispatchEvent(new Event('online'));
      });

      await act(async () => {
        first.resolve(true);
        await flushMicrotasks();
      });
      expect(result.current.isOnline).toBe(false);

      await act(async () => {
        second.resolve(true);
        await flushMicrotasks();
      });
      expect(result.current.isOnline).toBe(true);
    });

    it('goes online -> offline normally with no pending verification', () => {
      (networkService.getIsOnline as jest.Mock).mockReturnValue(true);
      const { result } = renderHook(() => useOffline());

      act(() => {
        window.dispatchEvent(new Event('offline'));
      });

      expect(result.current.isOnline).toBe(false);
    });

    it('ignores a verification that resolves after unmount', async () => {
      (networkService.getIsOnline as jest.Mock).mockReturnValue(false);
      const check = deferred();
      (networkService.checkConnectivity as jest.Mock).mockReturnValueOnce(check.promise);
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const { result, unmount } = renderHook(() => useOffline());
      act(() => {
        window.dispatchEvent(new Event('online'));
      });
      unmount();

      await act(async () => {
        check.resolve(true);
        await flushMicrotasks();
      });

      expect(result.current.isOnline).toBe(false);
      expect(errorSpy).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it('stays offline when the verification itself rejects', async () => {
      (networkService.getIsOnline as jest.Mock).mockReturnValue(false);
      (networkService.checkConnectivity as jest.Mock).mockRejectedValueOnce(new Error('boom'));
      const { result } = renderHook(() => useOffline());

      await act(async () => {
        window.dispatchEvent(new Event('online'));
        await flushMicrotasks();
      });

      expect(result.current.isOnline).toBe(false);
      expect(result.current.showBackOnline).toBe(false);
    });
  });
});
