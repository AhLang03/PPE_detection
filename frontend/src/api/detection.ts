// frontend/src/api/detection.ts
import apiClient from './client';
import { DetectionResponse, CameraCaptureRequest, Inspection } from '../types';
export interface PaginatedInspections {
  items: Inspection[];
  total: number;
  skip: number;
  limit: number;
}
export const detectionApi = {
  // Upload image for detection
  uploadImage: async (file: File, stationCode: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('station_code', stationCode);
    
    const response = await apiClient.post<DetectionResponse>(
      '/api/detection/upload-image',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      }
    );
    return response.data;
  },
  uploadVideo: async (file: File, stationId: number, stationCode: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('station_id', String(stationId));
    formData.append('station_code', stationCode);  // ✅ pass station code for compliance rules

    const response = await fetch('/api/detection/detect-from-video', {
      method: 'POST',
      body: formData,
      // ✅ No Content-Type header — browser sets it with boundary automatically
    });

    if (!response.ok) throw new Error('Video upload failed');
    return response.json();
  },
  // Capture from camera
  cameraCapture: async (data: CameraCaptureRequest) => {
    const response = await apiClient.post<DetectionResponse>(
      '/api/detection/camera-capture',
      data
    );
    return response.data;
  },
  getDetectionHistory: async (skip: number=0, limit: number =50, station_id?: number) => {
    const response = await apiClient.get('/api/detection/history', {
      params: { skip, limit, station_id}
    });
    return response.data;
  },
  // Get inspection history
  getInspections: async (params?: any): Promise<Inspection[] | PaginatedInspections> => {
  const response = await apiClient.get('/api/detection/history', { params });
  // If the response contains 'items', it's the paginated format; else fallback
  if (response.data.items) {
    return response.data;
  }
  return response.data; // old format
},

  // Get recent detections
  getRecentDetections: async (limit: number = 10) => {
    const response = await apiClient.get(`/api/detection/recent?limit=${limit}`);
    return response.data;
  },

  // Get single inspection
  getInspection: async (id: number) => {
    const response = await apiClient.get<Inspection>(`/api/detection/${id}`);
    return response.data;
  }
};