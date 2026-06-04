// frontend/src/pages/UploadPage.tsx
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  Video,
  X,
  Play,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Download,
  Square  // ← Add stop icon
} from 'lucide-react';
import Navbar from '../components/common/Navbar';
import { stationsApi } from '../api/stations';
import { Station, VideoFrameResult, VideoDetectionSummary } from '../types';

const UploadPage: React.FC = () => {
  const [stations, setStations] = useState<Station[]>([]);
  const [selectedStation, setSelectedStation] = useState<Station | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [videoFrame, setVideoFrame] = useState<string | null>(null);
  const [videoProgress, setVideoProgress] = useState(0);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);
  const [videoSummary, setVideoSummary] = useState<VideoDetectionSummary | null>(null);
  const [currentDetection, setCurrentDetection] = useState<VideoFrameResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stopRequested, setStopRequested] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const frameQueueRef = useRef<VideoFrameResult[]>([]);
  const isPlayingRef = useRef(false);

  useEffect(() => {
    loadStations();
  }, []);

  const loadStations = async () => {
    try {
      const data = await stationsApi.getStations();
      const videoStations = data.filter(s => ['CUT', 'CLN', 'HGT'].includes(s.code));
      setStations(videoStations);
      if (videoStations.length > 0) setSelectedStation(videoStations[0]);
    } catch (error) {
      console.error('Failed to load stations:', error);
    }
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    setFiles(prev => [...prev, ...acceptedFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'video/*': ['.mp4', '.avi', '.mov'] },
    maxSize: 100 * 1024 * 1024,
    maxFiles: 1
  });

  const clearAll = () => {
    setFiles([]);
    setVideoFrame(null);
    setVideoProgress(0);
    setVideoSummary(null);
    setCurrentDetection(null);
    setError(null);
    setStopRequested(false);
    if (wsRef.current) wsRef.current.close();
    stopFramePlayer();
  };

  const startFramePlayer = (fps: number) => {
    if (isPlayingRef.current) return;
    isPlayingRef.current = true;
    const frameDelay = 1000 / fps;
    const playNext = () => {
      if (!isPlayingRef.current) return;
      if (frameQueueRef.current.length > 0) {
        const frame = frameQueueRef.current.shift()!;
        setVideoFrame(`data:image/jpeg;base64,${frame.annotated_frame}`);
        setVideoProgress(frame.progress ?? 0);
        setCurrentDetection(frame);
      }
      setTimeout(playNext, frameDelay);
    };
    playNext();
  };

  const stopFramePlayer = () => {
    isPlayingRef.current = false;
    frameQueueRef.current = [];
  };

  const processVideoWithWebSocket = (file: File, stationCode: string) => {
    return new Promise<void>((resolve, reject) => {
      if (stopRequested) {
        reject(new Error('Processing stopped by user'));
        return;
      }
      const WS_BASE = import.meta.env.VITE_WS_URL || 'ws://localhost:8000';
      const ws = new WebSocket(`${WS_BASE}/ws/video-detection/${stationCode}`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ filename: file.name, filesize: file.size }));
        const CHUNK_SIZE = 64 * 1024;
        const reader = new FileReader();
        let offset = 0;
        const sendNextChunk = () => {
          if (stopRequested) {
            ws.close();
            return;
          }
          if (offset >= file.size) return;
          const slice = file.slice(offset, offset + CHUNK_SIZE);
          reader.readAsArrayBuffer(slice);
          offset += CHUNK_SIZE;
        };
        reader.onload = (e) => {
          if (stopRequested) {
            ws.close();
            return;
          }
          if (e.target?.result) {
            ws.send(e.target.result as ArrayBuffer);
            sendNextChunk();
          }
        };
        sendNextChunk();
      };

      ws.onmessage = (event) => {
        if (stopRequested) {
          ws.close();
          return;
        }
        const data: VideoFrameResult = JSON.parse(event.data);
        if (data.type === 'frame') {
          frameQueueRef.current.push(data);
          if (frameQueueRef.current.length === 1) {
            startFramePlayer(data.fps ?? 25);
          }
        } else if (data.type === 'complete') {
          const checkQueueEmpty = setInterval(() => {
            if (frameQueueRef.current.length === 0) {
              clearInterval(checkQueueEmpty);
              stopFramePlayer();
              setVideoSummary({
                total_inspections: data.total_inspections ?? 0,
                violations: data.violations ?? 0,
                compliant: data.compliant ?? 0,
              });
              setIsProcessingVideo(false);
              setVideoProgress(100);
              ws.close();
              resolve();
            }
          }, 100);
        } else if (data.type === 'error') {
          stopFramePlayer();
          setIsProcessingVideo(false);
          reject(new Error(data.message));
          ws.close();
        }
      };
    });
  };

  const stopProcessing = () => {
    setStopRequested(true);
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    stopFramePlayer();
    setIsProcessingVideo(false);
    setUploading(false);
    setError('Processing stopped by user');
  };

  const processFiles = async () => {
    if (!selectedStation || files.length === 0) return;
    setStopRequested(false);
    setUploading(true);
    setVideoFrame(null);
    setVideoSummary(null);
    setCurrentDetection(null);
    setError(null);
    try {
      setIsProcessingVideo(true);
      await processVideoWithWebSocket(files[0], selectedStation.code);
    } catch (error: any) {
      if (error.message !== 'Processing stopped by user') {
        setError('Video processing failed. Please try again.');
      }
    } finally {
      setUploading(false);
      setIsProcessingVideo(false);
    }
  };

  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
      stopFramePlayer();
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        {/* Station Selector – unchanged */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <h2 className="font-semibold text-gray-800 mb-4">Select Station</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stations.map(s => (
              <button
                key={s.id}
                onClick={() => setSelectedStation(s)}
                className={`p-3 rounded-lg border text-sm font-medium transition
                  ${selectedStation?.id === s.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-blue-400'}`}
              >
                {s.name}
              </button>
            ))}
          </div>
          {selectedStation && (
            <p className="mt-3 text-xs text-gray-500">
              Required: {selectedStation.requirements.join(', ')}
            </p>
          )}
        </div>

        {/* Upload / Processing / Summary sections */}
        {!isProcessingVideo && !videoSummary && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div {...getRootProps()} className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition ${isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'}`}>
              <input {...getInputProps()} />
              <Upload className="w-10 h-10 text-gray-400 mx-auto mb-3" />
              <p className="text-gray-600 font-medium">{isDragActive ? 'Drop video here' : 'Drop video or click to select'}</p>
              <p className="text-xs text-gray-400 mt-1">MP4, MOV, AVI — max 100MB</p>
            </div>
            {files.length > 0 && (
              <div className="mt-4 flex items-center justify-between bg-gray-50 rounded-lg px-4 py-3">
                <div className="flex items-center gap-3">
                  <Video className="w-5 h-5 text-blue-500" />
                  <div>
                    <p className="text-sm font-medium text-gray-800">{files[0].name}</p>
                    <p className="text-xs text-gray-500">{(files[0].size / (1024 * 1024)).toFixed(1)} MB</p>
                  </div>
                </div>
                <button onClick={clearAll} className="text-gray-400 hover:text-red-500"><X className="w-4 h-4" /></button>
              </div>
            )}
            {error && <div className="mt-3 flex items-center gap-2 text-red-600 text-sm"><AlertTriangle className="w-4 h-4" />{error}</div>}
            <button onClick={processFiles} disabled={uploading || files.length === 0 || !selectedStation} className="mt-4 w-full flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
              {uploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</> : <><Play className="w-4 h-4" /> Start Detection</>}
            </button>
          </div>
        )}

        {isProcessingVideo && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
            <div className="flex justify-between items-center">
              <div className="flex-1 mr-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Processing video...</span>
                    <span>{videoProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div className="h-2 rounded-full transition-all duration-300" style={{ width: `${videoProgress}%`, backgroundColor: videoProgress === 100 ? '#16a34a' : '#2563eb' }} />
                  </div>
                </div>
              </div>
              {/* ✅ Stop Button */}
              <button onClick={stopProcessing} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition flex items-center gap-2">
                <Square className="w-4 h-4" /> Stop
              </button>
            </div>

            {videoFrame && (
              <div className="relative rounded-lg overflow-hidden bg-black">
                <img src={videoFrame} alt="Live detection frame" className="w-full object-contain" />
                {currentDetection && !currentDetection.is_compliant && (
                  <div className="absolute top-3 left-3 right-3">
                    <div className="bg-red-600 text-white px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                      <span>Missing: {currentDetection.missing_items?.join(', ')}</span>
                    </div>
                  </div>
                )}
                {currentDetection?.is_compliant && (
                  <div className="absolute top-3 left-3">
                    <div className="bg-green-600 text-white px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
                      <CheckCircle className="w-4 h-4" />
                      <span>PPE Compliant</span>
                    </div>
                  </div>
                )}
                <div className="absolute bottom-3 right-3 bg-black bg-opacity-60 text-white px-2 py-1 rounded text-xs">{currentDetection?.timestamp?.toFixed(1)}s</div>
                <div className="absolute bottom-3 left-3 bg-black bg-opacity-60 text-white px-2 py-1 rounded text-xs">{selectedStation?.code} — {selectedStation?.name}</div>
              </div>
            )}

            {currentDetection && (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-500 mb-1">Detected</p>
                  <p className="text-gray-800 font-medium">{currentDetection.detected_items?.filter(i => i !== 'person').join(', ') || '—'}</p>
                </div>
                <div className={`rounded-lg p-3 ${currentDetection.is_compliant ? 'bg-green-50' : 'bg-red-50'}`}>
                  <p className="text-xs text-gray-500 mb-1">Missing</p>
                  <p className={`font-medium ${currentDetection.is_compliant ? 'text-green-700' : 'text-red-700'}`}>{currentDetection.missing_items?.join(', ') || 'None'}</p>
                </div>
              </div>
            )}
          </div>
        )}

        {videoSummary && !isProcessingVideo && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
            <h3 className="font-semibold text-gray-800">Detection Complete</h3>
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-blue-50 rounded-lg p-4 text-center"><p className="text-2xl font-bold text-blue-700">{videoSummary.total_inspections}</p><p className="text-xs text-blue-600 mt-1">Total Inspections</p></div>
              <div className="bg-red-50 rounded-lg p-4 text-center"><p className="text-2xl font-bold text-red-700">{videoSummary.violations}</p><p className="text-xs text-red-600 mt-1">Violations</p></div>
              <div className="bg-green-50 rounded-lg p-4 text-center"><p className="text-2xl font-bold text-green-700">{videoSummary.compliant}</p><p className="text-xs text-green-600 mt-1">Compliant</p></div>
            </div>
            {videoFrame && (
              <div className="relative rounded-lg overflow-hidden bg-black">
                <img src={videoFrame} alt="Final frame" className="w-full object-contain" />
                <div className="absolute bottom-3 right-3 bg-black bg-opacity-60 text-white px-2 py-1 rounded text-xs">Final frame</div>
              </div>
            )}
            <div className="flex gap-3">
              <button onClick={() => {
                const dataStr = JSON.stringify({ summary: videoSummary, timestamp: new Date().toISOString(), station: selectedStation?.name }, null, 2);
                const link = document.createElement('a');
                link.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr));
                link.setAttribute('download', `detection_${selectedStation?.code}_${new Date().toISOString()}.json`);
                link.click();
              }} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 transition"><Download className="w-4 h-4" /> Download Report</button>
              <button onClick={clearAll} className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-gray-50 transition"><X className="w-4 h-4" /> Process Another Video</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default UploadPage;