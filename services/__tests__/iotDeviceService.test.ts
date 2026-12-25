import axios from '@/lib/httpClient';
import { socketService } from '@/lib/websocket';
import {
  iotDeviceService,
  parseDevice,
  parseDeviceStatusMessage,
  IOT_DEVICE_STATUS_EVENT,
} from '@/services/iotDeviceService';

jest.mock('@/lib/httpClient', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('@/lib/websocket', () => ({
  socketService: { socket: null },
}));

const mockedGet = jest.mocked(axios.get);
const service = socketService as unknown as { socket: unknown };

describe('parseDeviceStatusMessage', () => {
  it('accepts valid messages and normalizes status case and timestamps', () => {
    expect(
      parseDeviceStatusMessage({
        deviceId: ' d1 ',
        status: 'DEGRADED',
        name: 'Sensor A',
        updatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).toEqual({
      deviceId: 'd1',
      status: 'degraded',
      name: 'Sensor A',
      updatedAt: Date.parse('2026-01-01T00:00:00.000Z'),
    });
  });

  it.each([
    null,
    'text',
    [],
    {},
    { deviceId: 'd1' },
    { status: 'online' },
    { deviceId: '', status: 'online' },
    { deviceId: 'd1', status: 'broken' },
    { deviceId: 5, status: 'online' },
  ])('rejects malformed message %p', (raw) => {
    expect(parseDeviceStatusMessage(raw)).toBeNull();
  });

  it('treats an unparsable timestamp as unknown', () => {
    expect(
      parseDeviceStatusMessage({ deviceId: 'd1', status: 'online', updatedAt: 'nope' })
        ?.updatedAt,
    ).toBeNull();
  });
});

describe('parseDevice', () => {
  it('falls back to the id for a missing name', () => {
    expect(parseDevice({ id: 'd1', status: 'offline' })).toMatchObject({
      id: 'd1',
      name: 'd1',
      status: 'offline',
    });
  });

  it('rejects incomplete entries', () => {
    expect(parseDevice({ id: 'd1' })).toBeNull();
    expect(parseDevice({ status: 'online' })).toBeNull();
  });
});

describe('iotDeviceService.getDevices', () => {
  beforeEach(() => jest.clearAllMocks());

  it('loads devices from the API and skips malformed entries', async () => {
    mockedGet.mockResolvedValue({
      data: {
        data: [
          { id: 'd1', name: 'A', status: 'online' },
          { id: 'd2' },
          { id: 'd3', name: 'C', status: 'degraded' },
        ],
      },
    });
    const signal = new AbortController().signal;

    const devices = await iotDeviceService.getDevices(signal);

    expect(mockedGet).toHaveBeenCalledWith(
      expect.stringContaining('/api/iot/devices'),
      { signal },
    );
    expect(devices.map((d) => d.id)).toEqual(['d1', 'd3']);
  });

  it('accepts a bare array or a devices property', async () => {
    mockedGet.mockResolvedValueOnce({ data: [{ id: 'd1', status: 'online' }] });
    mockedGet.mockResolvedValueOnce({ data: { devices: [{ id: 'd2', status: 'offline' }] } });

    expect(await iotDeviceService.getDevices()).toHaveLength(1);
    expect((await iotDeviceService.getDevices())[0].id).toBe('d2');
  });

  it('throws on an unexpected response shape', async () => {
    mockedGet.mockResolvedValue({ data: { nothing: true } });
    await expect(iotDeviceService.getDevices()).rejects.toThrow(
      'Unexpected response while loading IoT devices',
    );
  });
});

describe('iotDeviceService.subscribeToStatus', () => {
  afterEach(() => {
    service.socket = null;
  });

  it('returns null when no socket exists', () => {
    expect(iotDeviceService.subscribeToStatus(jest.fn())).toBeNull();
  });

  it('forwards valid messages, reports invalid ones, and unsubscribes cleanly', () => {
    const socket = { on: jest.fn(), off: jest.fn() };
    service.socket = socket;
    const onStatus = jest.fn();
    const onInvalid = jest.fn();

    const unsubscribe = iotDeviceService.subscribeToStatus(onStatus, onInvalid);
    const handler = socket.on.mock.calls[0][1];
    expect(socket.on.mock.calls[0][0]).toBe(IOT_DEVICE_STATUS_EVENT);

    handler({ deviceId: 'd1', status: 'online' });
    handler({ deviceId: 'd1' });

    expect(onStatus).toHaveBeenCalledTimes(1);
    expect(onInvalid).toHaveBeenCalledWith({ deviceId: 'd1' });

    unsubscribe?.();
    expect(socket.off).toHaveBeenCalledWith(IOT_DEVICE_STATUS_EVENT, handler);
  });
});
