// frontend/src/api/dashboard.ts
import apiClient from './client';

export interface DashboardStats {
  total_inspections: number;
  compliant_count: number;
  violation_count: number;
  compliance_rate: number;
  alerts_sent: number;
  active_stations: number;
  people_detected?: number;
}

export interface StationStat {
  station_id: number;
  station_name: string;
  inspections: number;
  violations: number;
  compliance_rate: number;
}

export interface ActivityItem {
  id: number;
  station_name: string;
  result: string;
  missing_items: string[];
  timestamp: string;
  image_thumbnail?: string;
}

export const dashboardApi = {
  /**
   * Get dashboard statistics
   */
  getStats: async (timeRange: string = 'week'): Promise<DashboardStats> => {
    try {
      const response = await apiClient.get('/api/dashboard/stats', {
        params: { time_range: timeRange }
      });
      return response.data;
    } catch (error) {
      console.error('Failed to fetch dashboard stats:', error);
      // Return mock data if API fails
      return {
        total_inspections: 0,
        compliant_count: 0,
        violation_count: 0,
        compliance_rate: 0,
        alerts_sent: 0,
        active_stations: 0
      };
    }
  },

  /**
   * Get station statistics
   */
  getStationStats: async (): Promise<StationStat[]> => {
    try {
      const response = await apiClient.get('/api/dashboard/stations');
      return response.data;
    } catch (error) {
      console.error('Failed to fetch station stats:', error);
      return [];
    }
  },

  /**
   * Get recent activity
   */
  getRecentActivity: async (limit: number = 10): Promise<ActivityItem[]> => {
    try {
      const response = await apiClient.get('/api/dashboard/recent', {
        params: { limit }
      });
      return response.data;
    } catch (error) {
      console.error('Failed to fetch recent activity:', error);
      return [];
    }
  },

  /**
   * Get chart data for trends
   */
  getTrendData: async (days: number = 7): Promise<Array<{ date: string; compliance_rate: number; violations: number }>> => {
    try {
      const response = await apiClient.get('/api/dashboard/trend', {
        params: { days }
      });
      return response.data;
    } catch (error) {
      console.error('Failed to fetch trend data:', error);
      return [];
    }
  }
};
export const getComplianceStats = async (period: string) => {
  const response = await fetch(`/api/dashboard/compliance-stats?period=${period}`);
  if (!response.ok) throw new Error('Failed to fetch compliance stats');
  return response.json();
};

export default dashboardApi;