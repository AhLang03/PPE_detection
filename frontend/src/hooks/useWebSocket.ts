// frontend/src/hooks/useWebSocket.ts
import { useState, useEffect, useCallback, useRef } from 'react';

export type WebSocketStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface UseWebSocketOptions {
  /** Called with the parsed JSON payload (or raw string if not JSON) */
  onMessage?: (data: any) => void;
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: Event) => void;
  /** How many times to retry after an unexpected close. Default: 5 */
  reconnectAttempts?: number;
  /** ms between retries. Default: 3000 */
  reconnectInterval?: number;
  /** If false, the hook will not auto-connect on mount. Default: true */
  autoConnect?: boolean;
}

interface UseWebSocketReturn {
  status: WebSocketStatus;
  lastMessage: any | null;
  sendMessage: (data: string | object) => void;
  connect: () => void;
  disconnect: () => void;
  reconnectCount: number;
}

export const useWebSocket = (
  url: string,
  options: UseWebSocketOptions = {}
): UseWebSocketReturn => {
  const {
    onMessage,
    onOpen,
    onClose,
    onError,
    reconnectAttempts = 5,
    reconnectInterval = 3000,
    autoConnect = true,
  } = options;

  const [status, setStatus] = useState<WebSocketStatus>('disconnected');
  const [lastMessage, setLastMessage] = useState<any | null>(null);
  const [reconnectCount, setReconnectCount] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep latest option callbacks in refs so connect() never needs to re-create
  const onMessageRef = useRef(onMessage);
  const onOpenRef    = useRef(onOpen);
  const onCloseRef   = useRef(onClose);
  const onErrorRef   = useRef(onError);
  useEffect(() => { onMessageRef.current = onMessage; }, [onMessage]);
  useEffect(() => { onOpenRef.current    = onOpen;    }, [onOpen]);
  useEffect(() => { onCloseRef.current   = onClose;   }, [onClose]);
  useEffect(() => { onErrorRef.current   = onError;   }, [onError]);

  // Track reconnect count in a ref too so the stable `connect` can read it
  const reconnectCountRef = useRef(0);
  const updateReconnectCount = (n: number) => {
    reconnectCountRef.current = n;
    setReconnectCount(n);
  };

  // ── connect ───────────────────────────────────────────────────────────────
  // Stable reference: created once, reads mutable refs internally.
  const connect = useCallback(() => {
    // Already open → no-op
    if (wsRef.current?.readyState === WebSocket.OPEN) return;
    // Clear any pending retry timer
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);

    setStatus('connecting');

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setStatus('connected');
        updateReconnectCount(0);
        onOpenRef.current?.();
      };

      ws.onmessage = (event) => {
        let parsed: any = event.data;
        try { parsed = JSON.parse(event.data); } catch { /* keep raw string */ }
        setLastMessage(parsed);
        onMessageRef.current?.(parsed);
      };

      ws.onclose = (event) => {
        setStatus('disconnected');
        wsRef.current = null;
        onCloseRef.current?.();

        // Only auto-reconnect on unexpected close (not a clean 1000)
        const shouldRetry =
          event.code !== 1000 &&
          reconnectCountRef.current < reconnectAttempts;

        if (shouldRetry) {
          reconnectTimerRef.current = setTimeout(() => {
            updateReconnectCount(reconnectCountRef.current + 1);
            connect();
          }, reconnectInterval);
        }
      };

      ws.onerror = (error) => {
        setStatus('error');
        onErrorRef.current?.(error);
        // onerror is always followed by onclose, which handles retry
      };
    } catch (error) {
      setStatus('error');
      console.error('WebSocket construction error:', error);
    }
  }, [url, reconnectAttempts, reconnectInterval]);
  // url is the only real dependency — options are read via refs

  // ── disconnect ────────────────────────────────────────────────────────────
  const disconnect = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close(1000, 'Client disconnected');
      wsRef.current = null;
    }
    setStatus('disconnected');
    updateReconnectCount(0);
  }, []);

  // ── sendMessage ───────────────────────────────────────────────────────────
  const sendMessage = useCallback((data: string | object) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(typeof data === 'string' ? data : JSON.stringify(data));
    } else {
      console.warn('WebSocket: cannot send — not connected');
    }
  }, []);

  // ── auto-connect on mount ─────────────────────────────────────────────────
  useEffect(() => {
    if (autoConnect) connect();
    return () => disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Intentionally empty deps: mount/unmount only.
  // `connect` and `disconnect` are stable refs.

  return { status, lastMessage, sendMessage, connect, disconnect, reconnectCount };
};
