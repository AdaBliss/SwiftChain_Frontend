import axios from '@/lib/httpClient';
import { socketService } from '@/lib/websocket';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

export const IOT_DEVICE_STATUSES = ['online', 'offline', 'degraded'] as const;
export type IoTDeviceStatus = (typeof IOT_DEVICE_STATUSES)[number];

export interface IoTDevice {
  id: string;
  name: string;
  status: IoTDeviceStatus;
  /** Epoch milliseconds of the last status change, when the backend reports it. */
  updatedAt: number | null;
}

export interface IoTDeviceStatusMessage {
  deviceId: string;
  name: string | null;
  status: IoTDeviceStatus;
  updatedAt: number | null;
}

/** Socket event carrying a single device health update. */
export const IOT_DEVICE_STATUS_EVENT = 'iot:device_status';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseStatus(value: unknown): IoTDeviceStatus | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return (IOT_DEVICE_STATUSES as readonly string[]).includes(normalized)
    ? (normalized as IoTDeviceStatus)
    : null;
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

function parseName(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Validates a device status socket message. Returns null for malformed or
 * incomplete payloads so callers can ignore them safely.
 */
export function parseDeviceStatusMessage(
  raw: unknown
): IoTDeviceStatusMessage | null {
  if (!isRecord(raw)) return null;
  const deviceId = typeof raw.deviceId === 'string' ? raw.deviceId.trim() : '';
  const status = parseStatus(raw.status);
  if (!deviceId || !status) return null;

  return {
    deviceId,
    name: parseName(raw.name),
    status,
    updatedAt: parseTimestamp(raw.updatedAt),
  };
}

/**
 * Validates one device returned by the REST API. Returns null for malformed
 * entries.
 */
export function parseDevice(raw: unknown): IoTDevice | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const status = parseStatus(raw.status);
  if (!id || !status) return null;

  return {
    id,
    name: parseName(raw.name) ?? id,
    status,
    updatedAt: parseTimestamp(raw.updatedAt),
  };
}

function extractDeviceList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (isRecord(payload)) {
    if (Array.isArray(payload.data)) return payload.data;
    if (Array.isArray(payload.devices)) return payload.devices;
  }
  throw new Error('Unexpected response while loading IoT devices');
}

/**
 * iotDeviceService — IoT device health API and WebSocket access.
 *
 * Strict Layered Architecture: Component -> Hook -> Service.
 * Live updates reuse the application's single authenticated socket
 * (`socketService`), so no additional connection is opened.
 */
export const iotDeviceService = {
  async getDevices(signal?: AbortSignal): Promise<IoTDevice[]> {
    const { data } = await axios.get<unknown>(
      `${API_BASE_URL}/api/iot/devices`,
      { signal }
    );
    return extractDeviceList(data)
      .map(parseDevice)
      .filter((device): device is IoTDevice => device !== null);
  },

  /**
   * Subscribes to live device status messages on the shared socket.
   * Malformed messages are reported through `onInvalid` and otherwise ignored.
   *
   * @returns an unsubscribe function, or null when no socket is available
   */
  subscribeToStatus(
    onStatus: (message: IoTDeviceStatusMessage) => void,
    onInvalid?: (raw: unknown) => void
  ): (() => void) | null {
    const socket = socketService.socket;
    if (!socket) return null;

    const handler = (raw: unknown) => {
      const message = parseDeviceStatusMessage(raw);
      if (message) onStatus(message);
      else onInvalid?.(raw);
    };

    socket.on(IOT_DEVICE_STATUS_EVENT, handler);
    return () => {
      socket.off(IOT_DEVICE_STATUS_EVENT, handler);
    };
  },
};
