// frontend/src/api/telegram.ts
import apiClient from './client';

export const telegramApi = {
  testConnection: async (): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.get('/api/telegram/test');
    return response.data;
  },

  sendTestMessage: async (): Promise<{ success: boolean; message: string }> => {
    const response = await apiClient.post('/api/telegram/test-message');
    return response.data;
  },

  getBotInfo: async (): Promise<{ username: string; first_name: string }> => {
    const response = await apiClient.get('/api/telegram/bot-info');
    return response.data;
  },

  setWebhook: async (url: string): Promise<{ message: string }> => {
    const response = await apiClient.post('/api/telegram/set-webhook', { url });
    return response.data;
  }
};

export default telegramApi;