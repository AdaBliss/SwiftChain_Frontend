import { io } from 'socket.io-client';
import {
  deliverySocketService,
  DeliverySocketCallbacks,
} from '@/services/deliverySocketService';

jest.mock('socket.io-client', () => ({ io: jest.fn() }));

const mockIo = io as unknown as jest.Mock;

/** Stands in for a socket.io client socket and lets tests emit server events. */
class MockSocket {
  connected = false;
  private handlers = new Map<string, (payload?: unknown) => void>();

  on = jest.fn((event: string, handler: (payload?: unknown) => void) => {
    this.handlers.set(event, handler);
  });
  off = jest.fn((event: string) => {
    this.handlers.delete(event);
  });
  disconnect = jest.fn();

  simulateOpen() {
    this.connected = true;
    this.handlers.get('connect')?.();
  }

  simulateMessage(payload: unknown) {
    this.handlers.get('delivery:status')?.(payload);
  }

  simulateError(error: Error) {
    this.handlers.get('connect_error')?.(error);
  }

  simulateClose() {
    this.connected = false;
    this.handlers.get('disconnect')?.('transport close');
  }
}

/** The socket opened by the most recent connection attempt. */
let mockSocket: MockSocket;

beforeEach(() => {
  deliverySocketService.disconnect();
  jest.clearAllMocks();
  jest.useFakeTimers();

  mockIo.mockImplementation(() => {
    mockSocket = new MockSocket();
    return mockSocket;
  });

  jest.spyOn(console, 'log').mockImplementation();
  jest.spyOn(console, 'error').mockImplementation();
});

afterEach(() => {
  deliverySocketService.disconnect();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('DeliverySocketService', () => {
  const DELIVERY_ID = 'del-123';

  describe('connection lifecycle', () => {
    it('opens a socket connection for the delivery ID', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onConnected: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks);

      expect(mockIo).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ query: { deliveryId: DELIVERY_ID } }),
      );
      expect(deliverySocketService.isConnected).toBe(false);

      mockSocket.simulateOpen();

      expect(callbacks.onConnected).toHaveBeenCalledTimes(1);
      expect(deliverySocketService.isConnected).toBe(true);
    });

    it('receives status update messages and dispatches to callback', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks);
      mockSocket.simulateOpen();

      mockSocket.simulateMessage(JSON.stringify({ status: 'IN_TRANSIT' }));

      expect(callbacks.onStatusUpdate).toHaveBeenCalledWith('IN_TRANSIT');
    });

    it('handles malformed JSON messages gracefully without throwing', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks);
      mockSocket.simulateOpen();

      mockSocket.simulateMessage('invalid-json{{{');

      expect(callbacks.onStatusUpdate).not.toHaveBeenCalled();
    });

    it('calls onError callback when the socket fails to connect', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onError: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks);
      const errorEvent = new Error('connection refused');
      mockSocket.simulateError(errorEvent);

      expect(callbacks.onError).toHaveBeenCalledWith(errorEvent);
    });
  });

  describe('reconnection and exponential backoff', () => {
    it('schedules reconnection with backoff on unexpected disconnect', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onConnected: jest.fn(),
        onReconnecting: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks, {
        initialDelayMs: 1000,
        backoffMultiplier: 2,
        jitter: false,
      });
      mockSocket.simulateOpen();

      // Unexpected disconnect
      mockSocket.simulateClose();

      expect(callbacks.onReconnecting).toHaveBeenCalledWith(1, 1000);
      expect(deliverySocketService.isReconnecting).toBe(true);
      expect(deliverySocketService.reconnectAttempts).toBe(1);

      // Fast forward by 1000ms to trigger reconnect
      mockIo.mockClear();
      jest.advanceTimersByTime(1000);

      expect(mockIo).toHaveBeenCalledTimes(1);
    });

    it('multiplies backoff delay for subsequent reconnection attempts', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onReconnecting: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks, {
        initialDelayMs: 1000,
        backoffMultiplier: 2,
        jitter: false,
      });
      mockSocket.simulateOpen();

      // Disconnect 1 -> delay 1000ms
      mockSocket.simulateClose();
      expect(callbacks.onReconnecting).toHaveBeenLastCalledWith(1, 1000);
      jest.advanceTimersByTime(1000);

      // Disconnect 2 -> delay 2000ms
      mockSocket.simulateClose();
      expect(callbacks.onReconnecting).toHaveBeenLastCalledWith(2, 2000);
      jest.advanceTimersByTime(2000);

      // Disconnect 3 -> delay 4000ms
      mockSocket.simulateClose();
      expect(callbacks.onReconnecting).toHaveBeenLastCalledWith(3, 4000);
    });

    it('stops reconnecting and calls onMaxRetriesReached after exceeding maxRetries', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onMaxRetriesReached: jest.fn(),
        onDisconnected: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks, {
        maxRetries: 2,
        initialDelayMs: 100,
        jitter: false,
      });
      mockSocket.simulateOpen();

      // Attempt 1
      mockSocket.simulateClose();
      jest.advanceTimersByTime(100);

      // Attempt 2
      mockSocket.simulateClose();
      jest.advanceTimersByTime(200);

      // Attempt 3 (exceeds maxRetries=2)
      mockSocket.simulateClose();

      expect(callbacks.onMaxRetriesReached).toHaveBeenCalledTimes(1);
      expect(callbacks.onDisconnected).toHaveBeenCalled();
      expect(deliverySocketService.isReconnecting).toBe(false);
    });

    it('resets reconnect attempts upon successful connection', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onReconnecting: jest.fn(),
        onConnected: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks, {
        initialDelayMs: 1000,
        jitter: false,
      });
      mockSocket.simulateOpen();

      // Disconnect once
      mockSocket.simulateClose();
      expect(deliverySocketService.reconnectAttempts).toBe(1);
      jest.advanceTimersByTime(1000);

      // Reconnection succeeds
      mockSocket.simulateOpen();
      expect(deliverySocketService.reconnectAttempts).toBe(0);

      // Next disconnect starts from attempt 1 again
      mockSocket.simulateClose();
      expect(callbacks.onReconnecting).toHaveBeenLastCalledWith(1, 1000);
    });

    it('does not attempt reconnect if intentionally disconnected', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onDisconnected: jest.fn(),
        onReconnecting: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks);
      mockSocket.simulateOpen();

      // Clean intentional disconnect
      deliverySocketService.disconnect();

      expect(callbacks.onReconnecting).not.toHaveBeenCalled();
      expect(deliverySocketService.isReconnecting).toBe(false);
      expect(mockSocket.disconnect).toHaveBeenCalled();
    });

    it('supports manual error recovery via reconnect()', () => {
      const callbacks: DeliverySocketCallbacks = {
        onStatusUpdate: jest.fn(),
        onConnected: jest.fn(),
      };

      deliverySocketService.connect(DELIVERY_ID, callbacks, { maxRetries: 1 });
      mockSocket.simulateOpen();

      // Exceed max retries
      mockSocket.simulateClose();
      jest.advanceTimersByTime(1000);
      mockSocket.simulateClose();

      mockIo.mockClear();

      // Manual error recovery
      deliverySocketService.reconnect();
      expect(mockIo).toHaveBeenCalledTimes(1);
      mockSocket.simulateOpen();
      expect(deliverySocketService.isConnected).toBe(true);
    });
  });
});
