// frontend/src/components/common/CameraConfig.tsx
import React, { useState, useEffect } from 'react';
import {
  Camera, Save, Eye, EyeOff,
  CheckCircle, AlertCircle, Wifi, WifiOff, Video,
} from 'lucide-react';

const API_BASE = typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL
  ? import.meta.env.VITE_API_URL
  : 'http://localhost:8000';

interface CameraConfig {
  streamType: 'rtsp' | 'http';
  url: string;
}

interface CameraConfigProps {
  onConfigChange: (config: CameraConfig) => void;
}

const DEFAULT_RTSP = 'rtsp://admin:a12345678@192.168.202.135/cam/realmonitor?channel=1&subtype=0';
const DEFAULT_HTTP = 'rtsp://admin:a12345678@192.168.202.135/cgi-bin/mjpg/video.cgi?subtype=0';

const CameraConfig: React.FC<CameraConfigProps> = ({ onConfigChange }) => {
  const [streamType, setStreamType] = useState<'rtsp' | 'http'>('rtsp');
  const [rtspUrl, setRtspUrl] = useState(DEFAULT_RTSP);
  const [httpUrl, setHttpUrl] = useState(DEFAULT_HTTP);
  const [showPassword, setShowPassword] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false); // collapsed by default
  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<'unknown' | 'connected' | 'disconnected'>('unknown');

  const currentUrl = streamType === 'rtsp' ? rtspUrl : httpUrl;

  // ─── Load saved config ────────────────────────────────────────────────
  useEffect(() => {
    const saved = localStorage.getItem('cameraConfig');
    if (saved) {
      try {
        const config: CameraConfig = JSON.parse(saved);
        setStreamType(config.streamType ?? 'rtsp');
        if (config.streamType === 'rtsp') setRtspUrl(config.url ?? DEFAULT_RTSP);
        else setHttpUrl(config.url ?? DEFAULT_HTTP);
        onConfigChange(config);
      } catch {
        console.warn('Could not parse saved camera config');
      }
    } else {
      onConfigChange({ streamType: 'rtsp', url: DEFAULT_RTSP });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Test connection ──────────────────────────────────────────────────
  // Starts the camera, waits for a frame, then checks status (does NOT stop it
  // so the feed keeps running if the user has already started it).
  const testConnection = async () => {
    setTestStatus('testing');
    setTestMessage('Connecting…');

    try {
      // Start (no-op if already running)
      const startRes = await fetch(`${API_BASE}/api/camera/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') ?? ''}`,
        },
        body: JSON.stringify({ url: currentUrl }),
      });

      if (!startRes.ok) {
        const err = await startRes.json().catch(() => ({}));
        throw new Error(err.detail ?? 'Camera start failed');
      }

      // Give the backend a moment to capture the first frame
      await new Promise(r => setTimeout(r, 2500));

      const frameRes = await fetch(`${API_BASE}/api/camera/frame`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token') ?? ''}` },
      });
      const frameData = await frameRes.json();

      if (frameData.frame) {
        setTestStatus('success');
        setConnectionStatus('connected');
        setTestMessage(`Connected! Backend FPS: ${frameData.fps ?? '—'}`);
        saveConfig(); // auto-save on success
      } else {
        throw new Error('Stream opened but no frames received');
      }
    } catch (err: any) {
      setTestStatus('error');
      setConnectionStatus('disconnected');
      setTestMessage(err.message ?? 'Connection failed');
    } finally {
      setTimeout(() => setTestStatus('idle'), 6000);
    }
  };

  // ─── Save config ──────────────────────────────────────────────────────
  const saveConfig = () => {
    const config: CameraConfig = { streamType, url: currentUrl };
    localStorage.setItem('cameraConfig', JSON.stringify(config));
    onConfigChange(config);
    setTestMessage('Configuration saved.');
    setTimeout(() => setTestMessage(''), 2500);
  };

  // ─── Helpers ──────────────────────────────────────────────────────────
  const statusColor = {
    unknown: 'bg-yellow-100',
    connected: 'bg-green-100',
    disconnected: 'bg-red-100',
  }[connectionStatus];

  const StatusIcon =
    connectionStatus === 'connected' ? Wifi :
    connectionStatus === 'disconnected' ? WifiOff : Camera;

  const statusIconColor =
    connectionStatus === 'connected' ? 'text-green-600' :
    connectionStatus === 'disconnected' ? 'text-red-600' : 'text-yellow-600';

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-5 mb-6">

      {/* Header row */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${statusColor}`}>
            <StatusIcon className={`w-5 h-5 ${statusIconColor}`} />
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Camera Settings</h3>
            <p className="text-xs text-gray-500">
              {connectionStatus === 'connected' ? 'Stream connected'
               : connectionStatus === 'disconnected' ? 'Not connected'
               : 'Configure camera stream URL'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setIsExpanded(v => !v)}
          className="text-blue-600 text-sm hover:text-blue-700 font-medium"
        >
          {isExpanded ? 'Hide' : 'Configure'}
        </button>
      </div>

      {isExpanded && (
        <div className="space-y-4 mt-4 pt-4 border-t border-gray-200">

          {/* Stream type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Stream Type</label>
            <div className="flex gap-6">
              {(['rtsp', 'http'] as const).map(type => (
                <label key={type} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    checked={streamType === type}
                    onChange={() => setStreamType(type)}
                    className="w-4 h-4 text-blue-600"
                  />
                  <span className="text-sm flex items-center gap-1">
                    {type === 'rtsp'
                      ? <><Video className="w-4 h-4" /> RTSP (Recommended)</>
                      : <><Camera className="w-4 h-4" /> HTTP MJPEG</>}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* URL input */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {streamType === 'rtsp' ? 'RTSP URL' : 'HTTP MJPEG URL'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={streamType === 'rtsp' ? rtspUrl : httpUrl}
                onChange={e =>
                  streamType === 'rtsp'
                    ? setRtspUrl(e.target.value)
                    : setHttpUrl(e.target.value)
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm pr-10"
                placeholder={streamType === 'rtsp' ? DEFAULT_RTSP : DEFAULT_HTTP}
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              {streamType === 'rtsp'
                ? 'rtsp://admin:a12345678@ip[:port]/path?channel=1&subtype=0'
                : 'http://admin:a12345678@ip/cgi-bin/mjpg/video.cgi?subtype=0'}
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex gap-3 pt-1">
            <button
              onClick={testConnection}
              disabled={testStatus === 'testing'}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60 transition"
            >
              {testStatus === 'testing'
                ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : <Camera className="w-4 h-4" />}
              Test Connection
            </button>
            <button
              onClick={saveConfig}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
            >
              <Save className="w-4 h-4" />
              Save
            </button>
          </div>

          {/* Feedback message */}
          {testMessage && (
            <div className={`p-3 rounded-lg flex items-center gap-2 text-sm ${
              testStatus === 'success' ? 'bg-green-50 text-green-700' :
              testStatus === 'error'   ? 'bg-red-50 text-red-700'     :
                                         'bg-blue-50 text-blue-700'
            }`}>
              {testStatus === 'success' && <CheckCircle className="w-4 h-4 shrink-0" />}
              {testStatus === 'error'   && <AlertCircle className="w-4 h-4 shrink-0" />}
              {testMessage}
            </div>
          )}

          {/* Help box */}
          <div className="bg-gray-50 rounded-lg p-3 text-xs text-gray-600 space-y-1">
            <p className="font-medium">💡 Tips</p>
            <p>• Make sure the camera and this computer are on the same network.</p>
            <p>• Use <strong>subtype=1</strong> for sub-stream (lower bandwidth).</p>
            <p>• If RTSP fails, try enabling RTSP in the camera's web interface.</p>
            <p>• Default Dahua RTSP port is <strong>554</strong> (often omitted in URL).</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default CameraConfig;
