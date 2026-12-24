import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { ExportData } from '@/components/settings/ExportData';
import { exportDataService } from '@/services/exportDataService';

jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock('@/services/exportDataService');

const service = exportDataService as jest.Mocked<typeof exportDataService>;
const payload = { user: { id: 'u1' }, deliveries: [], transactions: [], disputes: [] };

describe('ExportData', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    service.generateAndDownloadJSON.mockImplementation(() => {});
  });

  it('renders the export button', () => {
    render(<ExportData />);
    expect(screen.getByRole('button', { name: /download my data/i })).toBeEnabled();
  });

  it('requests the export, downloads the file and shows a success toast', async () => {
    service.exportUserData.mockResolvedValue({ success: true, data: payload });
    render(<ExportData />);

    await userEvent.click(screen.getByRole('button', { name: /download my data/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(service.exportUserData).toHaveBeenCalledTimes(1);
    expect(service.generateAndDownloadJSON).toHaveBeenCalledWith(
      expect.objectContaining({ user: { id: 'u1' } }),
      expect.stringMatching(/^swiftchain-data-\d{4}-\d{2}-\d{2}\.json$/),
    );
    expect(screen.getByText(/downloaded successfully/i)).toBeInTheDocument();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('shows a loading state and blocks repeated requests while processing', async () => {
    let release: (_value: unknown) => void = () => {};
    service.exportUserData.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    render(<ExportData />);

    await userEvent.click(screen.getByRole('button', { name: /download my data/i }));

    const busy = await screen.findByRole('button', { name: /generating export/i });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(busy);
    expect(service.exportUserData).toHaveBeenCalledTimes(1);

    release({ success: true, data: payload });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /download my data/i })).toBeEnabled(),
    );
    expect(service.exportUserData).toHaveBeenCalledTimes(1);
  });

  it('shows an error alert and toast, with no success state, when the backend fails', async () => {
    service.exportUserData.mockResolvedValue({ success: false, message: 'Export unavailable' });
    render(<ExportData />);

    await userEvent.click(screen.getByRole('button', { name: /download my data/i }));

    expect(await screen.findByText('Export unavailable')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('Data export failed', {
      description: 'Export unavailable',
    });
    expect(toast.success).not.toHaveBeenCalled();
    expect(service.generateAndDownloadJSON).not.toHaveBeenCalled();
    expect(screen.queryByText(/downloaded successfully/i)).not.toBeInTheDocument();
  });

  it('reports an unauthorized (401) failure and allows a retry', async () => {
    service.exportUserData.mockResolvedValueOnce({
      success: false,
      message: 'Request failed with status code 401',
    });
    render(<ExportData />);

    await userEvent.click(screen.getByRole('button', { name: /download my data/i }));
    expect(await screen.findByText(/status code 401/i)).toBeInTheDocument();

    service.exportUserData.mockResolvedValueOnce({ success: true, data: payload });
    await userEvent.click(screen.getByRole('button', { name: /download my data/i }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    expect(service.exportUserData).toHaveBeenCalledTimes(2);
  });

  it('shows an error when generating the download throws', async () => {
    service.exportUserData.mockResolvedValue({ success: true, data: payload });
    service.generateAndDownloadJSON.mockImplementation(() => {
      throw new Error('Failed to generate download');
    });
    render(<ExportData />);

    await userEvent.click(screen.getByRole('button', { name: /download my data/i }));

    expect(await screen.findByText('Failed to generate download')).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
