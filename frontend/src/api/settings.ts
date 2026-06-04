// frontend/src/api/settings.ts
import apiClient from './client';

interface Settings {
  telegram_enabled: boolean;
  telegram_bot_token: string;
  telegram_chat_id: string;
  confidence_threshold: number;
  model_path: string;
  auto_alert: boolean;
  alert_frequency: 'immediate' | 'hourly' | 'daily';
  notification_email?: string;
}

export const settingsApi = {
  getSettings: async (): Promise<Settings> => {
    const response = await apiClient.get('/api/settings');
    return response.data;
  },

  updateSettings: async (settings: Settings): Promise<{ message: string }> => {
    const response = await apiClient.put('/api/settings', settings);
    return response.data;
  },

  resetSettings: async (): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/settings/reset');
    return response.data;
  }
};

export default settingsApi;