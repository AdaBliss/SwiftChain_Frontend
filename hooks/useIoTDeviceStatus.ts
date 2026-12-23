'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useWebSocketContext } from '@/lib/WebSocketProvider';
import {
  iotDeviceService,
  type IoTDevice,
  type IoTDeviceStatusMessage,
} from '@/services/iotDeviceService';

export const IOT_DEVICES_QUERY_KEY = ['iot-devices'] as const;

export type IoTConnectionState = 'live' | 'connecting' | 'unavailable';

export interface UseIoTDeviceStatusReturn {
  devices: IoTDevice[];
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  connectionState: IoTConnectionState;
}

/**
 * useIoTDeviceStatus — loads IoT devices from the API and keeps each device's
 * latest health status current from live socket messages.
 *
 * Component -> Hook (this) -> Service (iotDeviceService).
 */
export function useIoTDeviceStatus(): UseIoTDeviceStatusReturn {
  const { isConnected, status } = useWebSocketContext();
  const { data, isLoading, isError, error } = useQuery<IoTDevice[], Error>({
    queryKey: IOT_DEVICES_QUERY_KEY,
    queryFn: ({ signal }) => iotDeviceService.getDevices(signal),
  });

  // Latest live message per device. Kept separate from the fetched list so a
  // refetch never discards newer live data (and vice versa, see merge below).
  const [liveUpdates, setLiveUpdates] = useState<
    Record<string, IoTDeviceStatusMessage>
  >({});

  useEffect(() => {
    if (!isConnected) return;

    const unsubscribe = iotDeviceService.subscribeToStatus((message) => {
      setLiveUpdates((previous) => {
        const current = previous[message.deviceId];
        // Ignore out-of-order messages older than the one already applied.
        if (
          current?.updatedAt != null &&
          message.updatedAt != null &&
          message.updatedAt < current.updatedAt
        ) {
          return previous;
        }
        return { ...previous, [message.deviceId]: message };
      });
    });

    return () => {
      unsubscribe?.();
    };
  }, [isConnected]);

  const devices = useMemo(() => {
    const merged = new Map<string, IoTDevice>();
    for (const device of data ?? []) merged.set(device.id, device);

    for (const message of Object.values(liveUpdates)) {
      const base = merged.get(message.deviceId);
      // A live message older than the fetched snapshot is stale.
      if (
        base?.updatedAt != null &&
        message.updatedAt != null &&
        message.updatedAt < base.updatedAt
      ) {
        continue;
      }
      merged.set(message.deviceId, {
        id: message.deviceId,
        name: message.name ?? base?.name ?? message.deviceId,
        status: message.status,
        updatedAt: message.updatedAt ?? base?.updatedAt ?? null,
      });
    }
    return Array.from(merged.values());
  }, [data, liveUpdates]);

  const connectionState: IoTConnectionState = isConnected
    ? 'live'
    : status === 'connecting' || status === 'reconnecting'
      ? 'connecting'
      : 'unavailable';

  return {
    devices,
    isLoading,
    isError,
    error: error ?? null,
    connectionState,
  };
}
