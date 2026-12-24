import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PushNotificationButton } from '@/components/layout/PushNotificationButton';
import { pushNotificationService } from '@/services/pushNotificationService';

jest.mock('@/services/pushNotificationService', () => ({
  pushNotificationService: {
    isSupported: jest.fn(),
    getPermission: jest.fn(),
    readPromptChoice: jest.fn(),
    writePromptChoice: jest.fn(),
    getExistingSubscription: jest.fn(),
    registerServiceWorker: jest.fn(),
    requestPermission: jest.fn(),
    subscribe: jest.fn(),
    saveSubscription: jest.fn(),
  },
}));

const mockedService = jest.mocked(pushNotificationService);

const registration = {} as ServiceWorkerRegistration;
const subscription = {} as PushSubscription;

const ENABLE_PROMPT = 'Enable notifications';

async function renderReady() {
  render(<PushNotificationButton />);
  await waitFor(() =>
    expect(mockedService.registerServiceWorker).toHaveBeenCalled(),
  );
}

describe('push notification permission prompt', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedService.isSupported.mockReturnValue(true);
    mockedService.getPermission.mockReturnValue('default');
    mockedService.readPromptChoice.mockReturnValue(null);
    mockedService.getExistingSubscription.mockResolvedValue(null);
    mockedService.registerServiceWorker.mockResolvedValue(registration);
    mockedService.requestPermission.mockResolvedValue('granted');
    mockedService.subscribe.mockResolvedValue(subscription);
    mockedService.saveSubscription.mockResolvedValue();
  });

  it('shows the prompt on first visit without requesting permission', async () => {
    await renderReady();

    expect(
      await screen.findByRole('dialog', {
        name: 'Stay updated on your shipments',
      }),
    ).toBeInTheDocument();
    expect(mockedService.requestPermission).not.toHaveBeenCalled();
  });

  it('requests permission only after the user clicks enable, then persists the choice', async () => {
    const user = userEvent.setup();
    await renderReady();

    await user.click(await screen.findByRole('button', { name: ENABLE_PROMPT }));

    expect(mockedService.requestPermission).toHaveBeenCalledTimes(1);
    expect(mockedService.writePromptChoice).toHaveBeenCalledWith('enabled');
    expect(mockedService.subscribe).toHaveBeenCalledWith(registration);
    expect(mockedService.saveSubscription).toHaveBeenCalledWith(subscription);
    expect(
      await screen.findByRole('button', {
        name: 'Shipment notifications enabled',
      }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('persists a decline and does not request permission', async () => {
    const user = userEvent.setup();
    await renderReady();

    await user.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(mockedService.writePromptChoice).toHaveBeenCalledWith('declined');
    expect(mockedService.requestPermission).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show the prompt again after a choice was saved', async () => {
    mockedService.readPromptChoice.mockReturnValue('declined');
    await renderReady();

    await screen.findByRole('button', { name: 'Enable shipment notifications' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show the prompt when permission is already granted and reuses the subscription', async () => {
    mockedService.getPermission.mockReturnValue('granted');
    mockedService.getExistingSubscription.mockResolvedValue(subscription);
    await renderReady();

    expect(
      await screen.findByRole('button', {
        name: 'Shipment notifications enabled',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockedService.requestPermission).not.toHaveBeenCalled();
    expect(mockedService.subscribe).not.toHaveBeenCalled();
  });

  it('establishes a subscription when permission is granted but none exists', async () => {
    mockedService.getPermission.mockReturnValue('granted');
    await renderReady();

    await waitFor(() =>
      expect(mockedService.saveSubscription).toHaveBeenCalledWith(subscription),
    );
    expect(mockedService.requestPermission).not.toHaveBeenCalled();
  });

  it('explains how to unblock when permission is denied and never requests it', async () => {
    mockedService.getPermission.mockReturnValue('denied');
    await renderReady();

    const button = await screen.findByRole('button', {
      name: 'Shipment notifications blocked in browser settings',
    });
    expect(button).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(
      /change the site permission in your browser settings/i,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockedService.requestPermission).not.toHaveBeenCalled();
  });

  it('renders nothing in an unsupported browser', async () => {
    mockedService.isSupported.mockReturnValue(false);
    const { container } = render(<PushNotificationButton />);

    await act(async () => {
      await Promise.resolve();
    });
    expect(container).toBeEmptyDOMElement();
    expect(mockedService.registerServiceWorker).not.toHaveBeenCalled();
  });

  it('persists a decline and does not subscribe when the browser denies permission', async () => {
    mockedService.requestPermission.mockResolvedValue('denied');
    const user = userEvent.setup();
    await renderReady();

    await user.click(await screen.findByRole('button', { name: ENABLE_PROMPT }));

    await waitFor(() =>
      expect(mockedService.writePromptChoice).toHaveBeenCalledWith('declined'),
    );
    expect(mockedService.subscribe).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', {
        name: 'Shipment notifications blocked in browser settings',
      }),
    ).toHaveAttribute('title', expect.stringContaining('browser settings'));
  });

  it('surfaces a permission request error', async () => {
    mockedService.requestPermission.mockRejectedValue(
      new Error('Notifications are not supported in this browser'),
    );
    const user = userEvent.setup();
    await renderReady();

    await user.click(await screen.findByRole('button', { name: ENABLE_PROMPT }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Notifications are not supported in this browser',
    );
    expect(mockedService.subscribe).not.toHaveBeenCalled();
  });

  it('surfaces a subscription save failure and allows retry', async () => {
    mockedService.saveSubscription.mockRejectedValueOnce(
      new Error('Subscription could not be saved'),
    );
    const user = userEvent.setup();
    await renderReady();

    await user.click(await screen.findByRole('button', { name: ENABLE_PROMPT }));

    expect(
      await screen.findByTitle('Subscription could not be saved'),
    ).toBeEnabled();
    expect(mockedService.writePromptChoice).toHaveBeenCalledWith('enabled');
  });

  it('shows registration errors when the service worker cannot register', async () => {
    mockedService.registerServiceWorker.mockRejectedValue(
      new Error('Service workers are unavailable'),
    );
    render(<PushNotificationButton />);

    expect(
      await screen.findByTitle('Service workers are unavailable'),
    ).toBeInTheDocument();
  });

  it('does not update state after unmount', async () => {
    let resolveRegistration: (value: ServiceWorkerRegistration) => void = () =>
      undefined;
    mockedService.registerServiceWorker.mockReturnValue(
      new Promise((resolve) => {
        resolveRegistration = resolve;
      }),
    );
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const { unmount } = render(<PushNotificationButton />);

    unmount();
    await act(async () => {
      resolveRegistration(registration);
    });

    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
