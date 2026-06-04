// frontend/src/components/detection/CameraFeed.tsx
import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Camera, CameraOff, Play, Square } from 'lucide-react';

const API_BASE = typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
  ? import.meta.env.VITE_API_URL
  : 'http://localhost:8000';

const WS_BASE = API_BASE.replace('http://', 'ws://').replace('https://', 'wss://');

interface CameraFeedProps {
  onFrame?: (imageData: string) => void;
  onFpsUpdate?: (fps: number) => void;
  isActive?: boolean;
  className?: string;
  captureInterval?: number;
}

const CameraFeed: React.FC<CameraFeedProps> = ({
  onFrame,
  onFpsUpdate,
  isActive = false,
  className = '',
  captureInterval = 5,
}) => {
  // ✅ Canvas instead of img — no buffering
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const isStreamingRef = useRef(false);
  const frameCountRef = useRef(0);
  const lastFpsTimeRef = useRef(Date.now());
  const lastCaptureRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentFps, setCurrentFps] = useState(0);

  // ─── Clear canvas ─────────────────────────────────────────────────────────
  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  // ─── Connect WebSocket stream ─────────────────────────────────────────────
  const connectStream = useCallback(() => {
    if (!isStreamingRef.current) return;

    const ws = new WebSocket(`${WS_BASE}/api/camera/ws/stream`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('📡 WebSocket stream connected');
      setError(null);
    };

    ws.onmessage = (event) => {
      if (!isStreamingRef.current) return;

      try {
        const data = JSON.parse(event.data);
        if (!data.frame) return;

        // ✅ Draw frame on canvas immediately — no buffering
        const img = new Image();
        img.onload = () => {
          const canvas = canvasRef.current;
          if (!canvas || !isStreamingRef.current) return;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          // Resize canvas to match frame if needed
          if (canvas.width !== img.width || canvas.height !== img.height) {
            canvas.width = img.width;
            canvas.height = img.height;
          }
          ctx.drawImage(img, 0, 0);

          // ── FPS counter
          frameCountRef.current++;
          const now = Date.now();
          const elapsed = now - lastFpsTimeRef.current;
          if (elapsed >= 1000) {
            const fps = Math.round((frameCountRef.current * 1000) / elapsed);
            setCurrentFps(fps);
            onFpsUpdate?.(fps);
            frameCountRef.current = 0;
            lastFpsTimeRef.current = now;
          }

          // ── Capture callback
          if (onFrame && now - lastCaptureRef.current >= captureInterval * 1000) {
            lastCaptureRef.current = now;
            onFrame(`data:image/jpeg;base64,${data.frame}`);
          }
        };
        img.src = `data:image/jpeg;base64,${data.frame}`;

      } catch (e) {
        console.warn('Frame parse error:', e);
      }
    };

    ws.onerror = () => {
      console.warn('WebSocket error');
    };

    ws.onclose = () => {
      console.log('WebSocket closed');
      // ✅ Auto-reconnect if still streaming
      if (isStreamingRef.current) {
        reconnectTimerRef.current = setTimeout(() => {
          console.log('🔄 Reconnecting WebSocket...');
          connectStream();
        }, 1000);
      }
    };
  }, [captureInterval, onFrame, onFpsUpdate]);

  // ─── Start camera ─────────────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    if (isStarting || isStreamingRef.current) return;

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
        // Reset counters
        frameCountRef.current = 0;
        lastFpsTimeRef.current = Date.now();
        lastCaptureRef.current = 0;

        isStreamingRef.current = true;
        setIsStreaming(true);

        // ✅ Small delay then connect WebSocket
        setTimeout(() => connectStream(), 600);
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.detail || 'Failed to start camera');
      }
    } catch (err) {
      console.error('Start camera error:', err);
      setError('Cannot reach backend. Is it running on port 8000?');
    } finally {
      setIsStarting(false);
    }
  }, [isStarting, connectStream]);

  // ─── Stop camera ──────────────────────────────────────────────────────────
  const stopCamera = useCallback(async () => {
    isStreamingRef.current = false;

    // ✅ Close WebSocket
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    // ✅ Cancel reconnect timer
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

    setIsStreaming(false);
    setCurrentFps(0);
    clearCanvas();  // ✅ clear last frame

    try {
      await fetch(`${API_BASE}/api/camera/stop`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token') ?? ''}` },
      });
    } catch (err) {
      console.warn('Stop camera error (non-fatal):', err);
    }
  }, []);

  // ─── Auto-start when isActive prop changes ────────────────────────────────
  useEffect(() => {
    if (isActive) {
      startCamera();
    } else {
      isStreamingRef.current = false;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      setIsStreaming(false);
      setCurrentFps(0);
      clearCanvas();
    }
    return () => {
      isStreamingRef.current = false;
      if (wsRef.current) wsRef.current.close();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, [isActive]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`relative bg-black rounded-lg overflow-hidden ${className}`}>

      {/* ✅ Canvas instead of img — no buffering, no pausing */}
      <canvas
        ref={canvasRef}
        className="w-full h-full object-contain"
        style={{ backgroundColor: 'black', minHeight: '400px' }}
      />

      {/* Offline overlay */}
      {!isStreaming && !error && !isStarting && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900 bg-opacity-80 z-10">
          <Camera className="w-16 h-16 text-gray-400 mb-4" />
          <p className="text-white text-lg mb-4">Camera is offline</p>
          <button
            onClick={startCamera}
            className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            <Play className="w-4 h-4" />
            Start Camera
          </button>
        </div>
      )}

      {/* Starting overlay */}
      {isStarting && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900 bg-opacity-80 z-10">
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-white">Connecting to camera…</p>
        </div>
      )}

      {/* Error overlay */}
      {error && !isStarting && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-900 bg-opacity-80 z-10">
          <CameraOff className="w-16 h-16 text-red-400 mb-4" />
          <p className="text-red-400 text-center px-6 mb-4">{error}</p>
          <button
            onClick={startCamera}
            className="flex items-center gap-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            <Play className="w-4 h-4" />
            Retry
          </button>
        </div>
      )}

      {/* HUD */}
      {isStreaming && (
        <>
          <div className="absolute bottom-4 left-4 bg-black bg-opacity-60 text-white px-3 py-1.5 rounded-lg text-sm flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              <span>LIVE</span>
            </div>
            <span>|</span>
            <span>{currentFps} FPS</span>
            <span>|</span>
            <span>Detect every {captureInterval}s</span>
          </div>
          <button
            onClick={stopCamera}
            className="absolute top-4 right-4 bg-red-600 text-white p-2 rounded-lg hover:bg-red-700 transition"
            title="Stop Camera"
          >
            <Square className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
};

export default CameraFeed;