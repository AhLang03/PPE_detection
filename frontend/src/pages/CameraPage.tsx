// frontend/src/pages/CameraPage.tsx
import React, { useState, useEffect, useRef } from 'react';
import { Power, AlertCircle, Loader2, Shield, Camera, Wifi } from 'lucide-react';
import Navbar from '../components/common/Navbar';
import DetectionResult from '../components/detection/DetectionResult';
import { Station, DetectionResponse } from '../types';
import { stationsApi } from '../api/stations';
import { detectionApi } from '../api/detection';

const cameraApi = {
  start: (cameraId: number) => fetch(`/api/camera/start/${cameraId}`, { method: 'POST' }).then(r => r.json()),
  stop: (cameraId: number) => fetch(`/api/camera/stop/${cameraId}`, { method: 'POST' }).then(r => r.json()),
};

interface CameraPanelProps {
  cameraId: number;
  station: Station | null;
  title?: string;
}

const CameraPanel: React.FC<CameraPanelProps> = ({ cameraId, station, title = `Camera ${cameraId}` }) => {
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [violation, setViolation] = useState(false);
  const [detectionResult, setDetectionResult] = useState<DetectionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);
  const violationTimerRef = useRef<NodeJS.Timeout | null>(null);
  const inspectionTimerRef = useRef<NodeJS.Timeout | null>(null);
  const sessionStartRef = useRef<Date | null>(null);
  const activeRef = useRef(false);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // WebSocket for real‑time violation indicator
  useEffect(() => {
    if (!active) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setViolation(false);
      setReconnectAttempt(0);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      return;
    }

    const connect = () => {
      const ws = new WebSocket(`ws://127.0.0.1:8000/api/camera/ws/stream/${cameraId}`);
      wsRef.current = ws;
      ws.onopen = () => {
        console.log(`Camera ${cameraId} WebSocket connected`);
        setReconnectAttempt(0);
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.violation === true) {
            setViolation(true);
            if (violationTimerRef.current) clearTimeout(violationTimerRef.current);
            violationTimerRef.current = setTimeout(() => setViolation(false), 3000);
          }
        } catch (e) {
          console.warn(`Camera ${cameraId} WS parse error`, e);
        }
      };
      ws.onclose = () => {
        if (activeRef.current) {
          const delay = Math.min(1000 * (reconnectAttempt + 1), 10000);
          reconnectTimeoutRef.current = setTimeout(connect, delay);
          setReconnectAttempt(prev => prev + 1);
        }
      };
      ws.onerror = () => ws.close();
    };
    connect();
    return () => {
      if (wsRef.current) wsRef.current.close();
      if (violationTimerRef.current) clearTimeout(violationTimerRef.current);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
  }, [active, cameraId, reconnectAttempt]);

  const stopPolling = () => {
    if (inspectionTimerRef.current) clearInterval(inspectionTimerRef.current);
  };
  const startPolling = () => {
    stopPolling();
    const fetchLatest = async () => {
      if (!activeRef.current || !station) return;
      try {
        const history = await detectionApi.getDetectionHistory(0, 1, station.id);
        if (history && history.length > 0) {
          const insp = history[0];
          if (sessionStartRef.current) {
            const detectionTime = new Date(insp.created_at.replace(' ', 'T') + 'Z');
            if (detectionTime <= sessionStartRef.current) {
              setDetectionResult(null);
              return;
            }
          }
          if (insp.people_count === 0 || !insp.detected_items?.length) {
            setDetectionResult(null);
            return;
          }
          setDetectionResult({
            success: true,
            inspection_id: insp.id,
            detected_items: insp.detected_items,
            missing_items: insp.missing_items,
            is_compliant: insp.is_compliant,
            people_count: insp.people_count,
            annotated_image: undefined,
            alert_sent: insp.alert_sent,
          });
        } else {
          setDetectionResult(null);
        }
      } catch {}
    };
    fetchLatest();
    inspectionTimerRef.current = setInterval(fetchLatest, 3000);
  };

  const startCamera = async () => {
    stopPolling();
    setDetectionResult(null);
    setError(null);
    setViolation(false);
    sessionStartRef.current = new Date();
    setStarting(true);
    try {
      await cameraApi.start(cameraId);
      setActive(true);
      startPolling();
    } catch (err) {
      setError(`Failed to start camera ${cameraId}`);
    } finally {
      setStarting(false);
    }
  };
  const stopCamera = async () => {
    setActive(false);
    stopPolling();
    setDetectionResult(null);
    setViolation(false);
    if (violationTimerRef.current) clearTimeout(violationTimerRef.current);
    try {
      await cameraApi.stop(cameraId);
    } catch (e) {
      console.error(e);
    }
  };
  useEffect(() => {
    return () => {
      stopPolling();
      if (wsRef.current) wsRef.current.close();
      if (violationTimerRef.current) clearTimeout(violationTimerRef.current);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    };
  }, []);

 return (
    <div className="bg-white rounded-2xl shadow-xl overflow-hidden transition-all duration-300 hover:shadow-2xl">
      {/* Header */}
      <div className="px-5 py-4 bg-gradient-to-r from-slate-800 to-slate-900 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-blue-400" />
          <h2 className="text-white font-semibold text-lg">{title}</h2>
          {active && <div className="flex items-center gap-1 ml-3"><Wifi className="w-3 h-3 text-green-400" /><span className="text-xs text-green-300">Live</span></div>}
        </div>
        <button onClick={active ? stopCamera : startCamera} disabled={starting} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${active ? 'bg-red-500/20 text-red-300 hover:bg-red-500/30 border border-red-500/30' : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30'} disabled:opacity-50`}>
          <Power className="w-4 h-4" />{starting ? 'Starting...' : active ? 'Stop' : 'Start'}
        </button>
      </div>

      {/* Circle indicator – outside video, above it */}
      <div className="p-4 flex justify-center">
        <div className="relative flex items-center justify-center w-28 h-28">
          <div className={`absolute inset-0 rounded-full transition-all duration-700 ${violation ? 'bg-red-500/20' : 'bg-[#39ff14]/20'}`} />
          <div className={`absolute inset-2 rounded-full transition-all duration-500 ${violation ? 'bg-red-500/30 animate-ping' : 'bg-[#39ff14]/30 animate-pulse'}`} style={{ animationDuration: violation ? '1s' : '2s' }} />
          <div className={`absolute inset-4 rounded-full transition-all duration-500 ${violation ? 'bg-red-500/60' : 'bg-[#39ff14]/60'}`} />
          <div className={`absolute inset-6 rounded-full flex items-center justify-center shadow-lg transition-all duration-500 ${violation ? 'bg-gradient-to-br from-red-500 to-red-600' : 'bg-gradient-to-br from-[#39ff14] to-[#2ecc00]'}`}>
            <span className="text-white font-bold text-sm tracking-widest uppercase">{violation ? 'ALERT' : 'SAFE'}</span>
          </div>
        </div>
      </div>

      {/* Video feed */}
      <div className="bg-black aspect-video flex items-center justify-center">
        {active ? (
          <img src={`http://127.0.0.1:8000/api/camera/stream/${cameraId}`} alt={`Camera ${cameraId}`} className="w-full h-full object-contain" />
        ) : (
          <div className="text-white/60 text-center"><Shield className="w-12 h-12 mx-auto mb-2 opacity-50" /><p className="text-sm">Camera stopped</p></div>
        )}
      </div>

      {/* Detection result */}
      {/* Detection result */}
      <div className="p-4 border-t border-gray-100">
        {error && <div className="mb-3 flex items-center gap-2 text-red-600 text-sm bg-red-50 p-2 rounded-lg"><AlertCircle className="w-4 h-4" /><span>{error}</span></div>}
        {detectionResult && <DetectionResult detection={detectionResult} station={station} onClear={() => setDetectionResult(null)} />}
      </div>
    </div>
  );
};

const CameraPage: React.FC = () => {
  const [station, setStation] = useState<Station | null>(null);
  const [loadingStation, setLoadingStation] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const allStations = await stationsApi.getStations();
        const ent = allStations.find(s => s.code === 'ENT');
        if (ent) setStation(ent);
        else console.error('ENT station not found');
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingStation(false);
      }
    })();
  }, []);

  if (loadingStation) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <Navbar />
        <div className="flex items-center justify-center h-96">
          <Loader2 className="w-12 h-12 animate-spin text-blue-600" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 py-8">  
        <div className="mb-8 text-center md:text-left">
          <h1 className="text-3xl font-bold text-slate-800">Live PPE Monitoring</h1>
          <p className="text-slate-500 mt-1">Real‑time detection for two independent entrances</p>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <CameraPanel cameraId={1} station={station} title="Main Gate Security Post 8" />
          <CameraPanel cameraId={2} station={station} title="Main Gate Security Post 9" />
        </div>
      </div>
    </div>
  );
};

export default CameraPage;