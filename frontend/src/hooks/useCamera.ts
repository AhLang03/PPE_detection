// frontend/src/hooks/useCamera.ts
// High-level hook used by pages that need camera frames + detection.
// Receives frames via WebSocket (/ws/camera) pushed from the backend,
// so there's no polling overhead and latency is minimised.

import { useState, useCallback, useRef, useEffect } from 'react';
import { useWebSocket } from './useWebSocket';

const WS_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
    ? import.meta.env.VITE_API_URL.replace(/^http/, 'ws') + '/ws/camera'
    : 'ws://localhost:8000/ws/camera';

const API_BASE =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
    ? import.meta.env.VITE_API_URL
    : 'http://localhost:8000';

interface UseCameraOptions {
  /** Called with the raw base64 JPEG string (no data-URI prefix) */
  onFrame?: (base64: string) => void;
  /** Called whenever FPS changes */
  onFpsUpdate?: (fps: number) => void;
  /** Seconds between onFrame callbacks (rate-limit for detection). Default 5. */
  captureInterval?: number;
}

interface UseCameraReturn {
  /** Current base64 frame (with data-URI prefix, ready for <img src>) */
  frameSrc: string | null;
  isRunning: boolean;
  isStarting: boolean;
  fps: number;
  error: string | null;
  wsStatus: 'connecting' | 'connected' | 'disconnected' | 'error';
  startCamera: () => Promise<void>;
  stopCamera: () => Promise<void>;
}

export const useCamera = (options: UseCameraOptions = {}): UseCameraReturn => {
  const { onFrame, onFpsUpdate, captureInterval = 5 } = options;

  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [fps, setFps] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const lastCaptureRef = useRef<number>(0);
  const onFrameRef = useRef(onFrame);
  const onFpsRef = useRef(onFpsUpdate);
  useEffect(() => { onFrameRef.current = onFrame; }, [onFrame]);
  useEffect(() => { onFpsRef.current = onFpsUpdate; }, [onFpsUpdate]);

  // ── WebSocket (only active while camera is running) ──────────────────────
  const handleMessage = useCallback((data: any) => {
    if (!data || typeof data !== 'object') return;

    if (data.type === 'frame' && data.data) {
      const src = `data:image/jpeg;base64,${data.data}`;
      setFrameSrc(src);

      if (data.fps !== undefined) {
        setFps(data.fps);
        onFpsRef.current?.(data.fps);
      }

      // Rate-limited capture callback
      const now = Date.now();
      if (now - lastCaptureRef.current >= captureInterval * 1000) {
        lastCaptureRef.current = now;
        onFrameRef.current?.(data.data); // raw base64, no prefix
      }
    }

    if (data.type === 'status' && data.status === 'stopped') {
      setIsRunning(false);
    }
  }, [captureInterval]);

  const { status: wsStatus, connect: wsConnect, disconnect: wsDisconnect } = useWebSocket(
    WS_URL,
    {
      autoConnect: false, // we connect only after camera REST start succeeds
      onMessage: handleMessage,
      onError: () => setError('WebSocket error — check backend logs'),
    }
  );

  // ── REST start ────────────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    if (isStarting || isRunning) return;
    setIsStarting(true);
    setError(null);

    try {
      const res = await fetch(`${API_BASE}/api/camera/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') ?? ''}`,
        },
      });

      if (res.ok) {
        setIsRunning(true);
        // Small delay so backend capture thread has a first frame ready
        setTimeout(() => wsConnect(), 600);
      } else {
        const body = await res.json().catch(() => ({}));
        setError(body.detail ?? 'Failed to start camera');
      }
    } catch {
      setError('Cannot reach backend — is it running on port 8000?');
    } finally {
      setIsStarting(false);
    }
  }, [isStarting, isRunning, wsConnect]);

  // ── REST stop ─────────────────────────────────────────────────────────────
  const stopCamera = useCallback(async () => {
    wsDisconnect();
    setIsRunning(false);
    setFrameSrc(null);
    setFps(0);

    try {
      await fetch(`${API_BASE}/api/camera/stop`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token') ?? ''}` },
      });
    } catch {
      console.warn('Stop camera request failed (non-fatal)');
    }
  }, [wsDisconnect]);

  // Cleanup on unmount
  useEffect(() => () => { wsDisconnect(); }, [wsDisconnect]);

  return { frameSrc, isRunning, isStarting, fps, error, wsStatus, startCamera, stopCamera };
};
