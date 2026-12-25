import { act, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { IoTDashboard } from '@/components/product/IoTDashboard';
import { iotDeviceService } from '@/services/iotDeviceService';
import { useIoTDashboard } from '@/hooks/useIoTDashboard';
import { useWebSocketContext } from '@/lib/WebSocketProvider';
import { socketService } from '@/lib/websocket';

jest.mock('recharts', () => {
  const Passthrough = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    Area: Passthrough,
    AreaChart: Passthrough,
    Bar: Passthrough,
    BarChart: Passthrough,
    CartesianGrid: Passthrough,
    Legend: Passthrough,
    Line: Passthrough,
    ResponsiveContainer: Passthrough,
    Tooltip: Passthrough,
    XAxis: Passthrough,
    YAxis: Passthrough,
  };
});
jest.mock('@/hooks/useIoTDashboard', () => ({ useIoTDashboard: jest.fn() }));
jest.mock('@/lib/WebSocketProvider', () => ({ useWebSocketContext: jest.fn() }));
jest.mock('@/lib/websocket', () => ({ socketService: { socket: null } }));
jest.mock('@/services/iotDeviceService', () => ({
  ...jest.requireActual('@/services/iotDeviceService'),
  iotDeviceService: {
    ...jest.requireActual('@/services/iotDeviceService').iotDeviceService,
    getDevices: jest.fn(),
  },
}));

const mockedDashboard = jest.mocked(useIoTDashboard);
const mockedContext = jest.mocked(useWebSocketContext);
const mockedGetDevices = jest.mocked(iotDeviceService.getDevices);
const sockets = socketService as unknown as { socket: unknown };

type Handler = (payload: unknown) => void;

function createFakeSocket() {
  const handlers = new Map<string, Set<Handler>>();
  return {
    on: jest.fn((event: string, handler: Handler) => {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler);
    }),
    off: jest.fn((event: string, handler: Handler) => {
      handlers.get(event)?.delete(handler);
    }),
    emit(event: string, payload: unknown) {
      handlers.get(event)?.forEach((handler) => handler(payload));
    },
    count(event: string) {
      return handlers.get(event)?.size ?? 0;
    },
  };
}

const dashboardData = {
  coldChain: { currentTempC: 4, minSafeTempC: 2, maxSafeTempC: 8, complianceRate: 99 },
  shockMonitoring: { currentForceG: 0.2, impactThresholdG: 2, events: [] },
  telemetry: [],
  summary: { temperatureC: 4, humidityPct: 50, gpsSignalPct: 90, batteryPct: 80 },
};

function setConnection(isConnected: boolean, status = isConnected ? 'connected' : 'disconnected') {
  mockedContext.mockReturnValue({
    isConnected,
    status: status as 'connected',
    error: null,
    reconnectAttempts: 0,
    reconnect: jest.fn(),
  });
}

function renderDashboard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <IoTDashboard />
    </QueryClientProvider>,
  );
}

const panel = () => screen.getByRole('region', { name: 'Device health' });

describe('IoTDashboard device health', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sockets.socket = null;
    mockedDashboard.mockReturnValue({
      data: dashboardData,
      isLoading: false,
      isError: false,
      error: null,
    });
    mockedGetDevices.mockResolvedValue([
      { id: 'd1', name: 'Reefer 1', status: 'online', updatedAt: 1000 },
      { id: 'd2', name: 'Reefer 2', status: 'offline', updatedAt: 1000 },
    ]);
    setConnection(false);
  });

  it('shows a loading state, then devices with text status badges', async () => {
    renderDashboard();

    expect(screen.getByRole('status', { name: 'Loading devices' })).toBeInTheDocument();

    const first = await screen.findByTestId('iot-device-d1');
    expect(within(first).getByText('Online')).toBeInTheDocument();
    expect(within(screen.getByTestId('iot-device-d2')).getByText('Offline')).toBeInTheDocument();
  });

  it('shows an empty state when there are no devices', async () => {
    mockedGetDevices.mockResolvedValue([]);
    renderDashboard();

    expect(await screen.findByText('No IoT devices are connected yet.')).toBeInTheDocument();
  });

  it('shows an error when devices fail to load', async () => {
    mockedGetDevices.mockRejectedValue(new Error('Server down'));
    renderDashboard();

    expect(await within(panel()).findByRole('alert')).toHaveTextContent(
      'Failed to load IoT devices: Server down',
    );
  });

  it('reports unavailable live updates when the socket is not connected', async () => {
    renderDashboard();
    await screen.findByTestId('iot-device-d1');

    expect(screen.getByText(/live updates unavailable/i)).toBeInTheDocument();
  });

  it('reports the connecting state', async () => {
    setConnection(false, 'connecting');
    renderDashboard();
    await screen.findByTestId('iot-device-d1');

    expect(screen.getByText(/connecting to live updates/i)).toBeInTheDocument();
  });

  describe('with a live socket', () => {
    let socket: ReturnType<typeof createFakeSocket>;

    beforeEach(() => {
      socket = createFakeSocket();
      sockets.socket = socket;
      setConnection(true);
    });

    it('subscribes once connected and shows the live state', async () => {
      renderDashboard();
      await screen.findByTestId('iot-device-d1');

      expect(socket.count('iot:device_status')).toBe(1);
      expect(screen.getByText('Live updates connected')).toBeInTheDocument();
    });

    it.each([
      ['online', 'Online'],
      ['offline', 'Offline'],
      ['degraded', 'Degraded'],
    ])('updates a badge in real time to %s', async (status, label) => {
      mockedGetDevices.mockResolvedValue([
        { id: 'd1', name: 'Reefer 1', status: status === 'online' ? 'offline' : 'online', updatedAt: 1000 },
      ]);
      renderDashboard();
      await screen.findByTestId('iot-device-d1');

      act(() => socket.emit('iot:device_status', { deviceId: 'd1', status, updatedAt: 2000 }));

      expect(within(screen.getByTestId('iot-device-d1')).getByText(label)).toBeInTheDocument();
    });

    it('updates multiple devices independently', async () => {
      renderDashboard();
      await screen.findByTestId('iot-device-d1');

      act(() => {
        socket.emit('iot:device_status', { deviceId: 'd1', status: 'degraded', updatedAt: 2000 });
        socket.emit('iot:device_status', { deviceId: 'd2', status: 'online', updatedAt: 2000 });
      });

      expect(within(screen.getByTestId('iot-device-d1')).getByText('Degraded')).toBeInTheDocument();
      expect(within(screen.getByTestId('iot-device-d2')).getByText('Online')).toBeInTheDocument();
    });

    it('adds a device first seen in a live message', async () => {
      renderDashboard();
      await screen.findByTestId('iot-device-d1');

      act(() =>
        socket.emit('iot:device_status', { deviceId: 'd9', name: 'New unit', status: 'online' }),
      );

      expect(within(screen.getByTestId('iot-device-d9')).getByText('New unit')).toBeInTheDocument();
    });

    it('ignores malformed messages and keeps current statuses', async () => {
      renderDashboard();
      await screen.findByTestId('iot-device-d1');

      act(() => {
        socket.emit('iot:device_status', null);
        socket.emit('iot:device_status', { deviceId: 'd1' });
        socket.emit('iot:device_status', { deviceId: 'd1', status: 'exploded' });
      });

      expect(within(screen.getByTestId('iot-device-d1')).getByText('Online')).toBeInTheDocument();
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    it('ignores messages older than the loaded snapshot or a newer message', async () => {
      renderDashboard();
      await screen.findByTestId('iot-device-d1');

      act(() => socket.emit('iot:device_status', { deviceId: 'd1', status: 'offline', updatedAt: 500 }));
      expect(within(screen.getByTestId('iot-device-d1')).getByText('Online')).toBeInTheDocument();

      act(() => {
        socket.emit('iot:device_status', { deviceId: 'd1', status: 'degraded', updatedAt: 3000 });
        socket.emit('iot:device_status', { deviceId: 'd1', status: 'online', updatedAt: 2000 });
      });
      expect(within(screen.getByTestId('iot-device-d1')).getByText('Degraded')).toBeInTheDocument();
    });

    it('removes its listener on unmount', async () => {
      const { unmount } = renderDashboard();
      await screen.findByTestId('iot-device-d1');
      expect(socket.count('iot:device_status')).toBe(1);

      unmount();

      expect(socket.count('iot:device_status')).toBe(0);
    });
  });

  it('keeps the existing dashboard sections', async () => {
    renderDashboard();
    await waitFor(() => expect(screen.getByTestId('iot-device-d1')).toBeInTheDocument());

    expect(screen.getByText('Live Fleet Stream')).toBeInTheDocument();
    expect(screen.getByText('Cold Chain Integrity')).toBeInTheDocument();
  });
});
