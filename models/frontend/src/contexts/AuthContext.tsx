'use client';

/**
 * Authentication context for managing Azure AD user state across the application.
 */

import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { authApi, getStoredUser, isAuthenticated, type User } from '@/lib/api';
import toast from 'react-hot-toast';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isLoggedIn: boolean;
  login: () => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const isLoggedIn = isAuthenticated();

  useEffect(() => {
    // Check if user is already logged in
    if (isLoggedIn) {
      const storedUser = getStoredUser();
      if (storedUser) {
        setUser(storedUser);
        setLoading(false);
      } else {
        // Fetch fresh user data
        refreshUser();
      }
    } else {
      setLoading(false);
    }
  }, [isLoggedIn]);

  const login = async () => {
    try {
      // Get the authorization URL from backend
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/auth/azure/login`);
      const data = await response.json();
      
      if (data.auth_url) {
        // Redirect to Microsoft's authorization URL
        window.location.href = data.auth_url;
      } else {
        toast.error('Failed to get authorization URL');
      }
    } catch (error) {
      console.error('Login error:', error);
      toast.error('Login failed. Please try again.');
    }
  };

  const logout = () => {
    authApi.logout();
    setUser(null);
    toast.success('Logged out successfully');
  };

  const refreshUser = async () => {
    try {
      setLoading(true);
      const userData = await authApi.getCurrentUser();
      setUser(userData);
    } catch (error) {
      console.error('Failed to refresh user data:', error);
      logout();
    } finally {
      setLoading(false);
    }
  };

  const value: AuthContextType = {
    user,
    loading,
    isLoggedIn,
    login,
    logout,
    refreshUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
} 