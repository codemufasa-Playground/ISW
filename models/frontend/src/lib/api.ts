/**
 * API utilities for the LLM Wrapper frontend.
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import Cookies from 'js-cookie';
import toast from 'react-hot-toast';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = Cookies.get('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // Clear auth token and redirect to home for Azure AD re-auth
      Cookies.remove('auth_token');
      Cookies.remove('user_data');
      window.location.href = '/';
    } else if (error.response && error.response.status >= 500) {
      toast.error('Server error occurred. Please try again.');
    }
    return Promise.reject(error);
  }
);

// Types
export interface User {
  id: string;
  email: string;
  azure_id?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  is_active: boolean;
  is_admin: boolean;
  hourly_rate_limit: number;
  created_at: string;
}

export interface ApiKey {
  id: string;
  name: string;
  key?: string; // Only present when first created
  prefix: string;
  is_active: boolean;
  created_at: string;
  last_used?: string;
}

export interface UsageStats {
  user_id: string;
  total_requests: number;
  requests_today: number;
  requests_this_hour: number;
  last_request?: string;
  popular_models: Array<{ model: string; provider: string; count: number }>;
  hourly_usage: Array<{ hour: string; count: number }>;
}

export interface Model {
  id: string;
  object: string;
  created: number;
  owned_by: string;
  provider: string;
}

// Auth API
export const authApi = {
  register: async (email: string, password: string) => {
    const response = await api.post('/auth/register', { email, password });
    return response.data;
  },

  login: async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password });
    const { access_token, expires_in } = response.data;
    
    // Store token in cookie
    Cookies.set('auth_token', access_token, { expires: expires_in / 86400 }); // Convert seconds to days
    
    return response.data;
  },

  logout: () => {
    Cookies.remove('auth_token');
    Cookies.remove('user_data');
  },

  getCurrentUser: async (): Promise<User> => {
    const response = await api.get('/auth/me');
    const userData = response.data;
    
    // Store user data in cookie
    Cookies.set('user_data', JSON.stringify(userData));
    
    return userData;
  },

  createApiKey: async (name: string): Promise<ApiKey> => {
    const response = await api.post('/auth/api-keys', { name });
    return response.data;
  },

  listApiKeys: async (): Promise<ApiKey[]> => {
    const response = await api.get('/auth/api-keys');
    return response.data;
  },

  deleteApiKey: async (keyId: string) => {
    await api.delete(`/auth/api-keys/${keyId}`);
  },

  toggleApiKey: async (keyId: string) => {
    const response = await api.patch(`/auth/api-keys/${keyId}/toggle`);
    return response.data;
  },
};

// Create a separate axios instance for models API to avoid redirects
const modelsApi: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token but no redirect interceptor for models
modelsApi.interceptors.request.use(
  (config) => {
    const token = Cookies.get('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// LLM API
export const llmApi = {
  listModels: async (): Promise<Model[]> => {
    try {
      const response = await modelsApi.get('/v1/models');
      return response.data.data || [];
    } catch (error: any) {
      // Handle errors without triggering redirects
      console.warn('Models API error:', error?.response?.status || error.message);
      return [];
    }
  },

  chatCompletion: async (model: string, messages: any[], options: any = {}) => {
    const response = await api.post('/v1/chat/completions', {
      model,
      messages,
      ...options,
    });
    return response.data;
  },

  completion: async (model: string, prompt: string, options: any = {}) => {
    const response = await api.post('/v1/completions', {
      model,
      prompt,
      ...options,
    });
    return response.data;
  },
};

// Admin API
export const adminApi = {
  listUsers: async (skip = 0, limit = 100) => {
    const response = await api.get(`/admin/users?skip=${skip}&limit=${limit}`);
    return response.data;
  },

  getUserDetails: async (userId: string) => {
    const response = await api.get(`/admin/users/${userId}`);
    return response.data;
  },

  updateUser: async (userId: string, updates: Partial<User>) => {
    const response = await api.patch(`/admin/users/${userId}`, updates);
    return response.data;
  },

  resetUserRateLimit: async (userId: string) => {
    const response = await api.post(`/admin/users/${userId}/reset-rate-limit`);
    return response.data;
  },

  getGlobalStats: async (days = 7) => {
    const response = await api.get(`/admin/usage-statistics?days=${days}`);
    return response.data;
  },

  getUserUsageAnalytics: async (period: 'week' | 'month' = 'week', limit = 20) => {
    const response = await api.get(`/admin/user-usage-analytics?period=${period}&limit=${limit}`);
    return response.data;
  },
};

// Utility functions
export const getStoredUser = (): User | null => {
  const userData = Cookies.get('user_data');
  return userData ? JSON.parse(userData) : null;
};

export const isAuthenticated = (): boolean => {
  return !!Cookies.get('auth_token');
};

export const isAdmin = (): boolean => {
  const user = getStoredUser();
  return user?.is_admin || false;
};

export default api; 