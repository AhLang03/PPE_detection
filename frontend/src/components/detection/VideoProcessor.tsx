// frontend/src/components/detection/VideoProcessor.tsx
import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Upload } from 'lucide-react';

interface VideoProcessorProps {
  onFrame?: (imageData: string) => void;
  onVideoSelect?: (file: File) => void;
  onDetection?: (detections: any) => void;
  className?: string;
}

const VideoProcessor: React.FC<VideoProcessorProps> = ({
  onFrame,
  onVideoSelect,
  onDetection: _onDetection,
  className = ''
}) => {
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>();

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.addEventListener('loadedmetadata', () => {
        setDuration(videoRef.current?.duration || 0);
      });
    }
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('video/')) {
      setVideoFile(file);
      if (onVideoSelect) {
        onVideoSelect(file);
      }
      if (videoRef.current) {
        videoRef.current.src = URL.createObjectURL(file);
      }
    }
  };

  const processFrame = () => {
    if (!videoRef.current || !canvasRef.current || !isPlaying) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (context && video.readyState === video.HAVE_ENOUGH_DATA) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      if (onFrame) {
        const imageData = canvas.toDataURL('image/jpeg', 0.8);
        onFrame(imageData);
      }
    }

    animationRef.current = requestAnimationFrame(processFrame);
  };

  const handlePlay = () => {
    setIsPlaying(true);
    videoRef.current?.play();
    processFrame();
  };

  const handlePause = () => {
    setIsPlaying(false);
    videoRef.current?.pause();
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`bg-white rounded-xl shadow-lg overflow-hidden ${className}`}>
      {!videoFile ? (
        <div className="p-8 text-center">
          <label className="cursor-pointer">
            <input
              type="file"
              accept="video/*"
              onChange={handleFileSelect}
              className="hidden"
            />
            <div className="border-3 border-dashed border-gray-300 rounded-xl p-8 hover:border-blue-400 hover:bg-gray-50 transition">
              <Upload className="w-12 h-12 mx-auto mb-3 text-gray-400" />
              <p className="text-gray-700">Click to select video file</p>
              <p className="text-sm text-gray-500">Supports MP4, WebM, MOV formats</p>
            </div>
          </label>
        </div>
      ) : (
        <div>
          <video
            ref={videoRef}
            onTimeUpdate={handleTimeUpdate}
            className="w-full h-auto"
            style={{ display: 'none' }}
          />
          <canvas ref={canvasRef} className="w-full h-auto" />
          
          <div className="p-4 bg-gray-50 border-t">
            <div className="flex items-center space-x-4">
              <button
                onClick={isPlaying ? handlePause : handlePlay}
                className="p-2 bg-blue-600 text-white rounded-full hover:bg-blue-700 transition"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              </button>
              
              <input
                type="range"
                min={0}
                max={duration}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                className="flex-1"
              />
              
              <span className="text-sm text-gray-600">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoProcessor;