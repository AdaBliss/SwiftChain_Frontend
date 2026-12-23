'use client';

import { useState, useCallback, useRef } from 'react';
import { exportDataService } from '@/services/exportDataService';

export interface UseExportDataResult {
  /** True while generating export file */
  isLoading: boolean;
  /** Error message if export failed */
  error: string | null;
  /** Trigger the export and download. Resolves true when the file was downloaded. */
  exportAndDownload: () => Promise<boolean>;
  /** Clear the error state */
  clearError: () => void;
}

/**
 * useExportData — manages GDPR-compliant data export.
 *
 * Follows the Component → Hook → Service pattern:
 *   ExportData (component) → useExportData (hook) → exportDataService (service)
 */
export function useExportData(): UseExportDataResult {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // State updates are asynchronous, so a ref is what actually blocks a second
  // request fired before the loading flag has re-rendered.
  const inFlight = useRef(false);

  const exportAndDownload = useCallback(async (): Promise<boolean> => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setIsLoading(true);
    setError(null);

    try {
      const response = await exportDataService.exportUserData();

      if (response.success && response.data) {
        // Prepare export data with timestamp
        const exportData = {
          exportDate: new Date().toISOString(),
          ...response.data,
        };

        // Generate and download JSON file
        const timestamp = new Date().toISOString().split('T')[0];
        const filename = `swiftchain-data-${timestamp}.json`;
        exportDataService.generateAndDownloadJSON(exportData, filename);
        return true;
      }
      setError(response.message ?? 'Failed to export data');
      return false;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred during export');
      return false;
    } finally {
      inFlight.current = false;
      setIsLoading(false);
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    isLoading,
    error,
    exportAndDownload,
    clearError,
  };
}
