// frontend/src/api/stations.ts
import apiClient from './client';
import { Station, StationCreate, StationUpdate } from '../types';

export const stationsApi = {
  // Get all active stations
  getStations: async () => {
    const response = await apiClient.get<Station[]>('/api/stations');
    return response.data;
  },

  // Get all stations (including inactive)
  getAllStations: async (includeInactive: boolean = false) => {
    const response = await apiClient.get<Station[]>('/api/stations/all', {
      params: { include_inactive: includeInactive }
    });
    return response.data;
  },

  // Get single station by ID
  getStation: async (id: number) => {
    const response = await apiClient.get<Station>(`/api/stations/${id}`);
    return response.data;
  },

  // Get station by code
  getStationByCode: async (code: string) => {
    const response = await apiClient.get<Station>(`/api/stations/code/${code}`);
    return response.data;
  },

  // Create new station
  createStation: async (data: StationCreate) => {
    const response = await apiClient.post<Station>('/api/stations', data);
    return response.data;
  },

  // Update station
  updateStation: async (id: number, data: StationUpdate) => {
    const response = await apiClient.put<Station>(`/api/stations/${id}`, data);
    return response.data;
  },

  // Delete station
  deleteStation: async (id: number) => {
    const response = await apiClient.delete(`/api/stations/${id}`);
    return response.data;
  },

  // Get station requirements
  getStationRequirements: async (id: number) => {
    const response = await apiClient.get(`/api/stations/${id}/requirements`);
    return response.data;
  },

  // Get all requirements
  getAllRequirements: async () => {
    const response = await apiClient.get('/api/stations/requirements/all');
    return response.data;
  }
};