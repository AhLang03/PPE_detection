// frontend/src/hooks/useDetection.ts
import { useState, useCallback, useRef, useEffect } from 'react';
import { detectionApi } from '../api/detection';
import { DetectionResponse, Station } from '../types';

interface UseDetectionOptions {
  onSuccess?: (result: DetectionResponse) => void;
  onError?: (error: string) => void;
}

interface UseDetectionReturn {
  detecting: boolean;
  result: DetectionResponse | null;
  error: string | null;
  detectImage: (file: File, station: Station) => Promise<void>;
  detectFrame: (imageData: string, station: Station) => Promise<void>;
  reset: () => void;
}

export const useDetection = (options: UseDetectionOptions = {}): UseDetectionReturn => {
  const [detecting, setDetecting] = useState(false);
  const [result, setResult] = useState<DetectionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Store callbacks in refs so useCallback deps stay stable
  const onSuccessRef = useRef(options.onSuccess);
  const onErrorRef   = useRef(options.onError);
  useEffect(() => { onSuccessRef.current = options.onSuccess; }, [options.onSuccess]);
  useEffect(() => { onErrorRef.current   = options.onError;   }, [options.onError]);

  const detectImage = useCallback(async (file: File, station: Station) => {
    try {
      setDetecting(true);
      setError(null);
      const response = await detectionApi.uploadImage(file, station.code);
      setResult(response);
      onSuccessRef.current?.(response);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Detection failed';
      setError(msg);
      onErrorRef.current?.(msg);
    } finally {
      setDetecting(false);
    }
  }, []); // stable — reads callbacks via refs

  const detectFrame = useCallback(async (imageData: string, station: Station) => {
    try {
      setDetecting(true);
      setError(null);
      const response = await detectionApi.cameraCapture({
        image: imageData,
        station_code: station.code,
      });
      setResult(response);
      onSuccessRef.current?.(response);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Detection failed';
      setError(msg);
      onErrorRef.current?.(msg);
    } finally {
      setDetecting(false);
    }
  }, []); // stable — reads callbacks via refs

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setDetecting(false);
  }, []);

  return { detecting, result, error, detectImage, detectFrame, reset };
};
