// frontend/src/api/auth.ts
import apiClient from './client';

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface LoginResponse {
  access_token: string;
  refresh_token?: string;   // optional because may not be returned in all flows
  token_type: string;
}

export interface User {
  id: number;
  username: string;
  full_name?: string;
  is_active: boolean;
  created_at: string;
}

export const authApi = {
  login: async (credentials: LoginCredentials) => {
    const formData = new URLSearchParams();
    formData.append('username', credentials.username);
    formData.append('password', credentials.password);
    
    const response = await apiClient.post<LoginResponse>('/api/auth/login', formData, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      withCredentials: true,
    });
    
    if (response.data.access_token) {
      localStorage.setItem('token', response.data.access_token);
      if (response.data.refresh_token) {
        localStorage.setItem('refresh_token', response.data.refresh_token);
      }
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${response.data.access_token}`;
    }
    return response.data;
  },

  refreshToken: async (): Promise<LoginResponse | null> => {
    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) return null;
    try {
      const response = await apiClient.post<LoginResponse>('/api/auth/refresh', { refresh_token: refreshToken });
      if (response.data.access_token) {
        localStorage.setItem('token', response.data.access_token);
        apiClient.defaults.headers.common['Authorization'] = `Bearer ${response.data.access_token}`;
      }
      return response.data;
    } catch (error) {
      console.error('Refresh token failed:', error);
      localStorage.removeItem('token');
      localStorage.removeItem('refresh_token');
      delete apiClient.defaults.headers.common['Authorization'];
      return null;
    }
  },

  getCurrentUser: async () => {
    const response = await apiClient.get<User>('/api/auth/me');
    return response.data;
  },

  logout: async () => {
    try {
      await apiClient.post('/api/auth/logout', {});
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      localStorage.removeItem('refresh_token');
      delete apiClient.defaults.headers.common['Authorization'];
    }
  },

  isAuthenticated: () => {
    return !!localStorage.getItem('token');
  }
};

export default authApi;