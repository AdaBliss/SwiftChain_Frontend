import { act, renderHook, waitFor } from '@testing-library/react';
import { useExportData } from '@/hooks/useExportData';
import { exportDataService } from '@/services/exportDataService';

jest.mock('@/services/exportDataService');

describe('useExportData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should export user data successfully', async () => {
    const mockData = {
      user: { id: '123', email: 'test@example.com' },
      deliveries: [],
      transactions: [],
      disputes: [],
    };

    (exportDataService.exportUserData as jest.Mock).mockResolvedValue({
      success: true,
      data: mockData,
    });

    (exportDataService.generateAndDownloadJSON as jest.Mock).mockImplementation(() => {});

    const { result } = renderHook(() => useExportData());

    await act(async () => {
      await result.current.exportAndDownload();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(exportDataService.exportUserData).toHaveBeenCalled();
    expect(exportDataService.generateAndDownloadJSON).toHaveBeenCalled();
    expect(result.current.error).toBeNull();
  });

  it('should handle export errors', async () => {
    (exportDataService.exportUserData as jest.Mock).mockResolvedValue({
      success: false,
      message: 'Failed to export data',
    });

    const { result } = renderHook(() => useExportData());

    await act(async () => {
      await result.current.exportAndDownload();
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.error).toBe('Failed to export data');
  });

  it('should clear error when clearError is called', async () => {
    (exportDataService.exportUserData as jest.Mock).mockResolvedValue({
      success: false,
      message: 'Export failed',
    });

    const { result } = renderHook(() => useExportData());

    await act(async () => {
      await result.current.exportAndDownload();
    });

    await waitFor(() => {
      expect(result.current.error).toBe('Export failed');
    });

    act(() => {
      result.current.clearError();
    });

    expect(result.current.error).toBeNull();
  });

  it('resolves true on success and false on failure', async () => {
    (exportDataService.exportUserData as jest.Mock).mockResolvedValueOnce({
      success: true,
      data: { user: {}, deliveries: [], transactions: [], disputes: [] },
    });
    (exportDataService.generateAndDownloadJSON as jest.Mock).mockImplementation(() => {});
    const { result } = renderHook(() => useExportData());

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.exportAndDownload();
    });
    expect(ok).toBe(true);

    (exportDataService.exportUserData as jest.Mock).mockResolvedValueOnce({
      success: false,
      message: 'nope',
    });
    await act(async () => {
      ok = await result.current.exportAndDownload();
    });
    expect(ok).toBe(false);
  });

  it('ignores a second request while one is in flight', async () => {
    let release: (_value: unknown) => void = () => {};
    (exportDataService.exportUserData as jest.Mock).mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    (exportDataService.generateAndDownloadJSON as jest.Mock).mockImplementation(() => {});
    const { result } = renderHook(() => useExportData());

    let first: Promise<boolean> = Promise.resolve(false);
    let second: boolean | undefined;
    await act(async () => {
      first = result.current.exportAndDownload();
      second = await result.current.exportAndDownload();
    });

    expect(second).toBe(false);
    expect(exportDataService.exportUserData).toHaveBeenCalledTimes(1);

    await act(async () => {
      release({ success: true, data: { user: {}, deliveries: [], transactions: [], disputes: [] } });
      await first;
    });
    expect(exportDataService.generateAndDownloadJSON).toHaveBeenCalledTimes(1);

    // Once finished, a new export is allowed again.
    (exportDataService.exportUserData as jest.Mock).mockResolvedValue({ success: false, message: 'x' });
    await act(async () => {
      await result.current.exportAndDownload();
    });
    expect(exportDataService.exportUserData).toHaveBeenCalledTimes(2);
  });
});
