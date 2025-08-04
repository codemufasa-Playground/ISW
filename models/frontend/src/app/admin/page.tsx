'use client';

/**
 * Admin Dashboard - Complete dashboard with admin functions and developer features
 */

import { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import { authApi, llmApi, adminApi } from '@/lib/api';
import { 
  Key, 
  FileText, 
  Cpu, 
  BarChart3,
  Plus,
  Trash2,
  Copy,
  Check,
  ChevronRight,
  Home,
  LogOut,
  X,
  Calendar,
  Info,
  ChevronDown,
  User,
  Settings,
  Users,
  Activity,
  Shield,
  RefreshCw
} from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/utils';

interface ApiKey {
  id: string;
  name: string;
  key?: string;
  prefix: string;
  is_active: boolean;
  created_at: string;
  last_used?: string;
  description?: string;
  expires_at?: string;
}

interface Model {
  id: string;
  object: string;
  owned_by: string;
  created?: number;
  parameters?: string;
  infrastructure?: string;
}

interface CreateKeyFormData {
  name: string;
  description: string;
  expires_at?: string;
}

export default function AdminDashboard() {
  const { user, loading: authLoading, isLoggedIn, logout } = useAuth();
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<'dashboard' | 'users' | 'analytics' | 'settings' | 'api-keys' | 'docs' | 'models' | 'usage'>('dashboard');
  const [globalStats, setGlobalStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const profileDropdownRef = useRef<HTMLDivElement>(null);

  // Developer features state
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createKeyForm, setCreateKeyForm] = useState<CreateKeyFormData>({
    name: '',
    description: '',
    expires_at: ''
  });
  const [statistics, setStatistics] = useState({
    totalRequests: 0,
    totalTokens: 0,
    apiKeysCount: 0
  });

  // User Management state
  const [users, setUsers] = useState<any[]>([]);
  const [selectedUser, setSelectedUser] = useState<any>(null);
  const [showRateLimitModal, setShowRateLimitModal] = useState(false);
  const [selectedUserForRateLimit, setSelectedUserForRateLimit] = useState<any>(null);
  const [newRateLimit, setNewRateLimit] = useState<number>(100);
  
  // User Analytics state
  const [userAnalytics, setUserAnalytics] = useState<any>(null);
  const [analyticsPeriod, setAnalyticsPeriod] = useState<'week' | 'month'>('week');

  // Get dynamic base URL
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080';

  // Get user initials for avatar
  const getUserInitials = () => {
    if (user?.name) {
      return user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
    }
    if (user?.email) {
      return user.email.slice(0, 2).toUpperCase();
    }
    return 'A';
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(event.target as Node)) {
        setShowProfileDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    if (!authLoading && !isLoggedIn) {
      router.push('/');
    } else if (!authLoading && user && !user.is_admin) {
      router.push('/dashboard');
    }
  }, [user, authLoading, isLoggedIn, router]);

  useEffect(() => {
    if (user?.is_admin) {
      fetchGlobalStats();
    }
  }, [user]);

  useEffect(() => {
    if (!user?.is_admin) return;

    switch (activeSection) {
      case 'dashboard':
        fetchGlobalStats();
        break;
      case 'users':
        fetchUsers();
        break;
      case 'analytics':
        fetchGlobalStats();
        fetchUserAnalytics();
        break;
      case 'api-keys':
        fetchApiKeys();
        break;
      case 'models':
        fetchModels();
        break;
      case 'usage':
        fetchStatistics();
        break;
    }
  }, [activeSection, user]);

  useEffect(() => {
    if (activeSection === 'analytics' && user?.is_admin) {
      fetchUserAnalytics();
    }
  }, [analyticsPeriod]);

  const fetchGlobalStats = async () => {
    try {
      setLoading(true);
      const stats = await adminApi.getGlobalStats(7);
      setGlobalStats(stats);
    } catch (error) {
      console.error('Failed to fetch global stats:', error);
      toast.error('Failed to load statistics');
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const userList = await adminApi.listUsers();
      setUsers(userList);
    } catch (error) {
      console.error('Failed to fetch users:', error);
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const fetchApiKeys = async () => {
    try {
      setLoading(true);
      const keys = await authApi.listApiKeys();
      setApiKeys(keys);
    } catch (error) {
      console.error('Failed to fetch API keys:', error);
      toast.error('Failed to load API keys');
    } finally {
      setLoading(false);
    }
  };

  const fetchModels = async () => {
    try {
      setLoading(true);
      const modelList = await llmApi.listModels();
      
      if (!modelList || !Array.isArray(modelList)) {
        console.warn('Invalid models response:', modelList);
        setModels([]);
        return;
      }
      
      const enhancedModels = modelList.map(model => ({
        ...model,
        infrastructure: model.owned_by === 'ollama' ? 'Ollama' : 'vLLM',
        parameters: model.id.includes('7b') ? '7B' : model.id.includes('13b') ? '13B' : 'Unknown'
      }));
      setModels(enhancedModels);
    } catch (error: any) {
      console.error('Failed to fetch models:', error);
      setModels([]);
      if (error?.response?.status === 401) {
        toast.error('Models unavailable: Authentication required');
      } else if (error?.response?.status === 404) {
        toast.error('Models endpoint not configured');
      } else if (error?.response?.status >= 500) {
        toast.error('Models service temporarily unavailable');
      } else {
        toast.error('Unable to fetch models. Service may be unavailable.');
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchStatistics = async () => {
    try {
      const keys = await authApi.listApiKeys();
      setStatistics({
        totalRequests: 0,
        totalTokens: 0,
        apiKeysCount: keys.length
      });
    } catch (error) {
      console.error('Failed to fetch statistics:', error);
    }
  };

  const fetchUserAnalytics = async () => {
    try {
      setLoading(true);
      const analytics = await adminApi.getUserUsageAnalytics(analyticsPeriod);
      setUserAnalytics(analytics);
    } catch (error) {
      console.error('Failed to fetch user analytics:', error);
      toast.error('Failed to load user analytics');
    } finally {
      setLoading(false);
    }
  };

  const createApiKey = async () => {
    try {
      if (apiKeys.length >= 2) {
        toast.error('Maximum of 2 API keys allowed per user');
        return;
      }

      if (!createKeyForm.name.trim()) {
        toast.error('Please enter a name for the API key');
        return;
      }

      const newKey = await authApi.createApiKey(createKeyForm.name);
      
      setApiKeys([...apiKeys, newKey]);
      setShowCreateDialog(false);
      setCreateKeyForm({ name: '', description: '', expires_at: '' });
      
      toast.success('API key created successfully!');
      
      await copyToClipboard(newKey.key!);
      toast.success('API key copied to clipboard. Save it securely!');
    } catch (error) {
      console.error('Failed to create API key:', error);
      toast.error('Failed to create API key');
    }
  };

  const deleteApiKey = async (keyId: string) => {
    try {
      await authApi.deleteApiKey(keyId);
      setApiKeys(apiKeys.filter(key => key.id !== keyId));
      toast.success('API key deleted successfully');
    } catch (error) {
      console.error('Failed to delete API key:', error);
      toast.error('Failed to delete API key');
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
      return false;
    }
  };

  const handleCopyKey = async (key: ApiKey) => {
    if (key.key) {
      const success = await copyToClipboard(key.key);
      if (success) {
        setCopiedKeyId(key.id);
        setTimeout(() => setCopiedKeyId(null), 2000);
        toast.success('API key copied to clipboard');
      }
    }
  };

  const handleUserUpdate = async (userId: string, updates: any) => {
    try {
      await adminApi.updateUser(userId, updates);
      toast.success('User updated successfully');
      fetchUsers();
    } catch (error) {
      console.error('Failed to update user:', error);
      toast.error('Failed to update user');
    }
  };

  const handleResetRateLimit = async (userId: string) => {
    try {
      await adminApi.resetUserRateLimit(userId);
      toast.success('Rate limit reset successfully');
    } catch (error) {
      console.error('Failed to reset rate limit:', error);
      toast.error('Failed to reset rate limit');
    }
  };

  const handleUpdateRateLimit = async () => {
    if (!selectedUserForRateLimit) return;
    
    try {
      await adminApi.updateUser(selectedUserForRateLimit.id, { hourly_rate_limit: newRateLimit });
      toast.success(`Rate limit updated to ${newRateLimit} requests/hour`);
      setShowRateLimitModal(false);
      fetchUsers(); // Refresh user list
    } catch (error) {
      console.error('Failed to update rate limit:', error);
      toast.error('Failed to update rate limit');
    }
  };

  const sidebarItems = [
    { id: 'dashboard', label: 'Dashboard', icon: Home, admin: true },
    { id: 'users', label: 'User Management', icon: Users, admin: true },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3, admin: true },
    { id: 'settings', label: 'System Settings', icon: Settings, admin: true },
    { id: 'api-keys', label: 'My API Keys', icon: Key, admin: false },
    { id: 'docs', label: 'API Documentation', icon: FileText, admin: false },
    { id: 'models', label: 'Available Models', icon: Cpu, admin: false },
    { id: 'usage', label: 'Usage Dashboard', icon: Activity, admin: false },
  ];

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!user || !user.is_admin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <div className="w-64 bg-white shadow-md">
        <div className="p-6">
          <h2 className="text-xl font-bold text-gray-900">Admin Portal</h2>
          <p className="text-sm text-gray-600 mt-1">Interswitch AI Stack</p>
        </div>
        
        <nav className="px-4 pb-6">
          <div className="mb-4">
            <h3 className="px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Administration
            </h3>
            {sidebarItems.filter(item => item.admin).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id as any)}
                  className={`w-full flex items-center px-4 py-3 mb-2 rounded-lg transition-colors ${
                    activeSection === item.id
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Icon className="h-5 w-5 mr-3" />
                  <span className="font-medium">{item.label}</span>
                  {activeSection === item.id && (
                    <ChevronRight className="h-4 w-4 ml-auto" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mb-4">
            <h3 className="px-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">
              Developer Features
            </h3>
            {sidebarItems.filter(item => !item.admin).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveSection(item.id as any)}
                  className={`w-full flex items-center px-4 py-3 mb-2 rounded-lg transition-colors ${
                    activeSection === item.id
                      ? 'bg-primary-50 text-primary-700'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Icon className="h-5 w-5 mr-3" />
                  <span className="font-medium">{item.label}</span>
                  {activeSection === item.id && (
                    <ChevronRight className="h-4 w-4 ml-auto" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Top Header with Profile */}
        <div className="bg-white border-b px-8 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-900">
            {activeSection === 'dashboard' && 'Admin Dashboard'}
            {activeSection === 'users' && 'User Management'}
            {activeSection === 'analytics' && 'Analytics & Reports'}
            {activeSection === 'settings' && 'System Settings'}
            {activeSection === 'api-keys' && 'API Key Management'}
            {activeSection === 'docs' && 'API Documentation'}
            {activeSection === 'models' && 'Available Models'}
            {activeSection === 'usage' && 'Usage Dashboard'}
          </h1>
          
          {/* Profile Section */}
          <div className="relative" ref={profileDropdownRef}>
            <button
              onClick={() => setShowProfileDropdown(!showProfileDropdown)}
              className="flex items-center space-x-2 p-2 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <div className="h-8 w-8 bg-primary-600 rounded-full flex items-center justify-center text-white font-medium text-sm">
                {getUserInitials()}
              </div>
              <ChevronDown className="h-4 w-4 text-gray-500" />
            </button>
            
            {/* Profile Dropdown */}
            {showProfileDropdown && (
              <div className="absolute right-0 mt-2 w-64 bg-white rounded-lg shadow-lg border border-gray-200 py-2 z-50">
                <div className="px-4 py-3 border-b border-gray-200">
                  <p className="font-medium text-gray-900">{user?.name || user?.email}</p>
                  <p className="text-sm text-gray-500">{user?.email}</p>
                  <span className="inline-block px-2 py-1 mt-1 text-xs bg-purple-100 text-purple-800 rounded-full">
                    Administrator
                  </span>
                </div>
                
                <div className="py-1">
                  <button
                    onClick={() => {
                      setShowProfileDropdown(false);
                      setShowProfileModal(true);
                    }}
                    className="w-full flex items-center px-4 py-3 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    <User className="h-4 w-4 mr-3" />
                    Your Profile
                  </button>
                  
                  <button
                    onClick={() => {
                      setShowProfileDropdown(false);
                      toast('Settings feature coming soon!');
                    }}
                    className="w-full flex items-center px-4 py-3 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    <Settings className="h-4 w-4 mr-3" />
                    Settings
                  </button>
                  
                  <div className="border-t border-gray-200 my-1"></div>
                  
                  <button
                    onClick={() => {
                      setShowProfileDropdown(false);
                      logout();
                    }}
                    className="w-full flex items-center px-4 py-3 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    <LogOut className="h-4 w-4 mr-3" />
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 p-8 overflow-y-auto">
          {/* Admin Dashboard */}
          {activeSection === 'dashboard' && (
            <div>
              {/* Quick Stats */}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
                <div className="bg-white overflow-hidden shadow rounded-lg">
                  <div className="p-5">
                    <div className="flex items-center">
                      <div className="flex-shrink-0">
                        <Users className="h-6 w-6 text-gray-400" />
                      </div>
                      <div className="ml-5 w-0 flex-1">
                        <dl>
                          <dt className="text-sm font-medium text-gray-500 truncate">Total Users</dt>
                          <dd className="text-lg font-medium text-gray-900">
                            {globalStats?.users?.total || 0}
                          </dd>
                          <dd className="text-xs text-gray-500">
                            {globalStats?.users?.active || 0} active
                          </dd>
                        </dl>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white overflow-hidden shadow rounded-lg">
                  <div className="p-5">
                    <div className="flex items-center">
                      <div className="flex-shrink-0">
                        <Key className="h-6 w-6 text-gray-400" />
                      </div>
                      <div className="ml-5 w-0 flex-1">
                        <dl>
                          <dt className="text-sm font-medium text-gray-500 truncate">API Keys</dt>
                          <dd className="text-lg font-medium text-gray-900">
                            {globalStats?.api_keys?.total || 0}
                          </dd>
                          <dd className="text-xs text-gray-500">
                            {globalStats?.api_keys?.active || 0} active
                          </dd>
                        </dl>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white overflow-hidden shadow rounded-lg">
                  <div className="p-5">
                    <div className="flex items-center">
                      <div className="flex-shrink-0">
                        <Activity className="h-6 w-6 text-gray-400" />
                      </div>
                      <div className="ml-5 w-0 flex-1">
                        <dl>
                          <dt className="text-sm font-medium text-gray-500 truncate">API Requests (7d)</dt>
                          <dd className="text-lg font-medium text-gray-900">
                            {globalStats?.requests?.total || 0}
                          </dd>
                          <dd className="text-xs text-gray-500">
                            {globalStats?.requests?.error_rate || 0}% error rate
                          </dd>
                        </dl>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white overflow-hidden shadow rounded-lg">
                  <div className="p-5">
                    <div className="flex items-center">
                      <div className="flex-shrink-0">
                        <Shield className="h-6 w-6 text-green-400" />
                      </div>
                      <div className="ml-5 w-0 flex-1">
                        <dl>
                          <dt className="text-sm font-medium text-gray-500 truncate">System Status</dt>
                          <dd className="text-lg font-medium text-green-600 capitalize">Healthy</dd>
                          <dd className="text-xs text-gray-500">All services operational</dd>
                        </dl>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Charts and Details */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="bg-white shadow rounded-lg p-6">
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Popular Models</h3>
                  {globalStats?.popular_models?.length > 0 ? (
                    <div className="space-y-3">
                      {globalStats.popular_models.slice(0, 5).map((model: any, index: number) => (
                        <div key={index} className="flex justify-between items-center">
                          <div>
                            <p className="text-sm font-medium text-gray-900">{model.model}</p>
                            <p className="text-xs text-gray-500">{model.provider}</p>
                          </div>
                          <span className="text-sm text-gray-600">{model.count} requests</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500">No model usage data available</p>
                  )}
                </div>

                <div className="bg-white shadow rounded-lg p-6">
                  <h3 className="text-lg font-medium text-gray-900 mb-4">Request Distribution</h3>
                  {globalStats?.requests?.by_provider && Object.keys(globalStats.requests.by_provider).length > 0 ? (
                    <div className="space-y-3">
                      {Object.entries(globalStats.requests.by_provider).map(([provider, count]: [string, any]) => (
                        <div key={provider} className="flex justify-between items-center">
                          <span className="text-sm font-medium text-gray-900 capitalize">{provider}</span>
                          <span className="text-sm text-gray-600">{count} requests</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500">No provider data available</p>
                  )}
                </div>
              </div>

              {/* Quick Actions */}
              <div className="mt-8 bg-white shadow rounded-lg p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Quick Actions</h3>
                <div className="flex flex-wrap gap-4">
                  <button
                    onClick={() => setActiveSection('users')}
                    className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
                  >
                    Manage Users
                  </button>
                  <button
                    onClick={() => fetchGlobalStats()}
                    className="inline-flex items-center px-4 py-2 border border-gray-300 shadow-sm text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Refresh Stats
                  </button>
                  <button
                    onClick={() => setActiveSection('api-keys')}
                    className="inline-flex items-center px-4 py-2 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-primary-600 hover:bg-primary-700"
                  >
                    Create API Key
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* User Management */}
          {activeSection === 'users' && (
            <div>
              <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-center">
                  <Info className="h-5 w-5 text-blue-600 mr-2" />
                  <p className="text-sm text-blue-800">
                    Manage user accounts, permissions, and rate limits
                  </p>
                </div>
              </div>

              {loading ? (
                <div className="text-center py-12">Loading users...</div>
              ) : users.length === 0 ? (
                <div className="bg-white rounded-lg shadow-sm p-12 text-center">
                  <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No users found</h3>
                  <p className="text-gray-600">Users will appear here once they register</p>
                </div>
              ) : (
                <div className="bg-white shadow overflow-hidden sm:rounded-md">
                  <ul className="divide-y divide-gray-200">
                    {users.map((user) => (
                      <li key={user.id}>
                        <div className="px-4 py-4 sm:px-6 hover:bg-gray-50">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center">
                              <div className="flex-shrink-0">
                                <div className="h-10 w-10 bg-gray-300 rounded-full flex items-center justify-center">
                                  <span className="text-sm font-medium text-gray-700">
                                    {user.email.slice(0, 2).toUpperCase()}
                                  </span>
                                </div>
                              </div>
                              <div className="ml-4">
                                <div className="text-sm font-medium text-gray-900">{user.email}</div>
                                <div className="text-sm text-gray-500">
                                  Rate limit: {user.hourly_rate_limit}/hr • 
                                  {user.is_active ? ' Active' : ' Inactive'} • 
                                  {user.is_admin ? ' Admin' : ' User'}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center space-x-2">
                              <button
                                onClick={() => handleUserUpdate(user.id, { is_active: !user.is_active })}
                                className={`px-3 py-1 text-xs rounded-full ${
                                  user.is_active
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {user.is_active ? 'Active' : 'Inactive'}
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedUserForRateLimit(user);
                                  setNewRateLimit(user.hourly_rate_limit);
                                  setShowRateLimitModal(true);
                                }}
                                className="px-3 py-1 text-xs bg-purple-100 text-purple-800 rounded-full hover:bg-purple-200"
                              >
                                Update Limit
                              </button>
                              <button
                                onClick={() => handleResetRateLimit(user.id)}
                                className="px-3 py-1 text-xs bg-blue-100 text-blue-800 rounded-full hover:bg-blue-200"
                              >
                                Reset Limit
                              </button>
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Analytics & Reports */}
          {activeSection === 'analytics' && (
            <div>
              <div className="mb-6">
                <div className="flex justify-between items-center mb-4">
                  <h2 className="text-xl font-semibold text-gray-900">Usage Analytics</h2>
                  <div className="flex items-center space-x-4">
                    <select
                      value={analyticsPeriod}
                      onChange={(e) => {
                        setAnalyticsPeriod(e.target.value as 'week' | 'month');
                        fetchUserAnalytics();
                      }}
                      className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900"
                    >
                      <option value="week">Last 7 Days</option>
                      <option value="month">Last 30 Days</option>
                    </select>
                    <button
                      onClick={fetchUserAnalytics}
                      className="px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {globalStats && (
                <div className="space-y-6">
                  <div className="bg-white shadow rounded-lg p-6">
                    <h3 className="text-lg font-medium text-gray-900 mb-4">Daily Request Volume</h3>
                    {globalStats.requests?.daily?.length > 0 ? (
                      <div className="space-y-2">
                        {globalStats.requests.daily.map((day: any) => (
                          <div key={day.date} className="flex justify-between items-center py-2 border-b">
                            <span className="text-sm text-gray-600">{day.date}</span>
                            <span className="text-sm font-medium text-gray-900">{day.count} requests</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-gray-500">No request data available</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white shadow rounded-lg p-6">
                      <h3 className="text-lg font-medium text-gray-900 mb-4">Model Performance</h3>
                      {globalStats.popular_models?.length > 0 ? (
                        <div className="space-y-3">
                          {globalStats.popular_models.map((model: any, index: number) => (
                            <div key={index}>
                              <div className="flex justify-between mb-1">
                                <span className="text-sm font-medium text-gray-900">{model.model}</span>
                                <span className="text-sm text-gray-600">{model.count}</span>
                              </div>
                              <div className="w-full bg-gray-200 rounded-full h-2">
                                <div
                                  className="bg-primary-600 h-2 rounded-full"
                                  style={{
                                    width: `${(model.count / globalStats.requests.total) * 100}%`
                                  }}
                                ></div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-gray-500">No model usage data</p>
                      )}
                    </div>

                    <div className="bg-white shadow rounded-lg p-6">
                      <h3 className="text-lg font-medium text-gray-900 mb-4">System Metrics</h3>
                      <dl className="space-y-4">
                        <div className="flex justify-between">
                          <dt className="text-sm text-gray-600">Total Requests</dt>
                          <dd className="text-sm font-medium text-gray-900">{globalStats.requests?.total || 0}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-sm text-gray-600">Error Rate</dt>
                          <dd className="text-sm font-medium text-gray-900">{globalStats.requests?.error_rate || 0}%</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-sm text-gray-600">Active Users</dt>
                          <dd className="text-sm font-medium text-gray-900">{globalStats.users?.active || 0}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-sm text-gray-600">Active API Keys</dt>
                          <dd className="text-sm font-medium text-gray-900">{globalStats.api_keys?.active || 0}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>
                  
                  {/* User Usage Analytics */}
                  {userAnalytics && (
                    <div className="mt-8">
                      <div className="bg-white shadow rounded-lg p-6">
                        <div className="mb-4">
                          <h3 className="text-lg font-medium text-gray-900">Top API Users - {userAnalytics.period}</h3>
                          <p className="text-sm text-gray-500">
                            {userAnalytics.unique_users} unique users made {userAnalytics.total_requests} requests
                          </p>
                        </div>
                        
                        {userAnalytics.top_users?.length > 0 ? (
                          <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                              <thead className="bg-gray-50">
                                <tr>
                                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    User
                                  </th>
                                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Total Requests
                                  </th>
                                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Daily Avg
                                  </th>
                                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Error Rate
                                  </th>
                                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Rate Limit
                                  </th>
                                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Models Used
                                  </th>
                                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Actions
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="bg-white divide-y divide-gray-200">
                                {userAnalytics.top_users.map((userStat: any) => (
                                  <tr key={userStat.user_id} className="hover:bg-gray-50">
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div>
                                        <div className="text-sm font-medium text-gray-900">
                                          {userStat.email}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                          {userStat.is_active ? 'Active' : 'Inactive'}
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className="text-sm text-gray-900">{userStat.total_requests}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className="text-sm text-gray-900">{userStat.daily_average}</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className={`text-sm ${userStat.error_rate > 5 ? 'text-red-600' : 'text-gray-900'}`}>
                                        {userStat.error_rate}%
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className="text-sm text-gray-900">{userStat.hourly_rate_limit}/hr</div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap">
                                      <div className="text-sm text-gray-900">{userStat.models_used_count}</div>
                                      <div className="text-xs text-gray-500">
                                        {userStat.models_used.slice(0, 2).join(', ')}
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                                      <button
                                        onClick={() => {
                                          setSelectedUserForRateLimit({
                                            id: userStat.user_id,
                                            email: userStat.email,
                                            hourly_rate_limit: userStat.hourly_rate_limit
                                          });
                                          setNewRateLimit(userStat.hourly_rate_limit);
                                          setShowRateLimitModal(true);
                                        }}
                                        className="text-primary-600 hover:text-primary-900"
                                      >
                                        Update Limit
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="text-gray-500">No usage data available for this period</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* System Settings */}
          {activeSection === 'settings' && (
            <div>
              <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div className="flex items-center">
                  <Info className="h-5 w-5 text-yellow-600 mr-2" />
                  <p className="text-sm text-yellow-800">
                    System configuration options are coming soon
                  </p>
                </div>
              </div>

              <div className="bg-white shadow rounded-lg p-6">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Current Configuration</h3>
                <dl className="space-y-4">
                  <div className="flex justify-between py-3 border-b">
                    <dt className="text-sm font-medium text-gray-600">Default Rate Limit</dt>
                    <dd className="text-sm text-gray-900">100 requests/hour</dd>
                  </div>
                  <div className="flex justify-between py-3 border-b">
                    <dt className="text-sm font-medium text-gray-600">API Base URL</dt>
                    <dd className="text-sm text-gray-900">{baseUrl}</dd>
                  </div>
                  <div className="flex justify-between py-3 border-b">
                    <dt className="text-sm font-medium text-gray-600">Authentication Provider</dt>
                    <dd className="text-sm text-gray-900">Azure AD</dd>
                  </div>
                  <div className="flex justify-between py-3 border-b">
                    <dt className="text-sm font-medium text-gray-600">Database</dt>
                    <dd className="text-sm text-gray-900">MongoDB</dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-sm font-medium text-gray-600">Cache</dt>
                    <dd className="text-sm text-gray-900">Redis</dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {/* API Keys Management - Same as Developer Dashboard */}
          {activeSection === 'api-keys' && (
            <div>
              <div className="flex justify-between items-center mb-8">
                <div>
                  <p className="text-gray-600">Manage your admin API keys for accessing the AI models</p>
                </div>
                <button
                  onClick={() => setShowCreateDialog(true)}
                  disabled={apiKeys.length >= 2}
                  className={`flex items-center px-4 py-2 rounded-md ${
                    apiKeys.length >= 2
                      ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                      : 'bg-primary-600 text-white hover:bg-primary-700'
                  }`}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Create API Key
                </button>
              </div>

              {apiKeys.length >= 2 && (
                <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-sm text-yellow-800">
                    You have reached the maximum limit of 2 API keys per user.
                  </p>
                </div>
              )}

              {loading ? (
                <div className="text-center py-12">Loading...</div>
              ) : apiKeys.length === 0 ? (
                <div className="bg-white rounded-lg shadow-sm p-12 text-center">
                  <Key className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No API keys yet</h3>
                  <p className="text-gray-600 mb-4">Create your first API key to start using the service</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {apiKeys.map((key) => (
                    <div key={key.id} className="bg-white rounded-lg shadow-sm p-6">
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <h3 className="text-lg font-medium text-gray-900">{key.name}</h3>
                          {key.description && (
                            <p className="text-sm text-gray-600 mt-1">{key.description}</p>
                          )}
                          <p className="text-sm text-gray-600 mt-1">
                            Created: {formatDate(key.created_at)}
                          </p>
                          {key.last_used && (
                            <p className="text-sm text-gray-600">
                              Last used: {formatDate(key.last_used)}
                            </p>
                          )}
                          {key.expires_at && (
                            <p className="text-sm text-gray-600">
                              Expires: {formatDate(key.expires_at)}
                            </p>
                          )}
                          <div className="mt-4">
                            <p className="text-sm text-gray-600 mb-1">API Key:</p>
                            {key.key ? (
                              <div className="flex items-center space-x-2">
                                <code className="bg-gray-100 px-3 py-1 rounded text-sm font-mono text-gray-900 border">
                                  {key.key}
                                </code>
                                <button
                                  onClick={() => handleCopyKey(key)}
                                  className="p-1 hover:bg-gray-100 rounded"
                                >
                                  {copiedKeyId === key.id ? (
                                    <Check className="h-4 w-4 text-green-600" />
                                  ) : (
                                    <Copy className="h-4 w-4 text-gray-600" />
                                  )}
                                </button>
                              </div>
                            ) : (
                              <code className="bg-gray-100 px-3 py-1 rounded text-sm font-mono text-gray-900 border">
                                {key.prefix}...
                              </code>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            if (confirm('Are you sure you want to delete this API key?')) {
                              deleteApiKey(key.id);
                            }
                          }}
                          className="ml-4 p-2 text-red-600 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* API Documentation - Same as Developer Dashboard */}
          {activeSection === 'docs' && (
            <div>
              <div className="bg-white rounded-lg shadow-sm p-8 space-y-8">
                <section>
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">Getting Started</h2>
                  <p className="text-gray-600 mb-4">
                    The Interswitch Developers AI Stack provides OpenAI-compatible endpoints for both Ollama and vLLM models.
                    Use your API key in the Authorization header for all requests.
                  </p>
                  <div className="bg-gray-900 text-gray-100 p-4 rounded-lg">
                    <pre className="text-sm"><code>Authorization: Bearer YOUR_API_KEY</code></pre>
                  </div>
                </section>

                <section>
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">Base URL</h2>
                  <div className="bg-gray-900 text-gray-100 p-4 rounded-lg">
                    <pre className="text-sm"><code>{baseUrl}</code></pre>
                  </div>
                </section>

                <section>
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">Available Endpoints</h2>
                  
                  <div className="space-y-8">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">List Models</h3>
                      <p className="text-gray-600 mb-4">Get a list of all available models:</p>
                      
                      <div className="bg-gray-900 text-gray-100 p-4 rounded-lg mb-4">
                        <pre className="text-sm"><code>GET /v1/models</code></pre>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg">
                        <p className="text-sm font-semibold mb-2">Python Example:</p>
                        <div className="bg-gray-900 text-gray-100 p-4 rounded-lg">
                          <pre className="text-sm"><code>{`import requests

url = "${baseUrl}/v1/models"
headers = {"Authorization": "Bearer YOUR_API_KEY"}

response = requests.get(url, headers=headers)
models = response.json()
print(models)`}</code></pre>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Chat Completions</h3>
                      <p className="text-gray-600 mb-4">Generate chat completions (supports streaming):</p>
                      
                      <div className="bg-gray-900 text-gray-100 p-4 rounded-lg mb-4">
                        <pre className="text-sm"><code>POST /v1/chat/completions</code></pre>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg">
                        <p className="text-sm font-semibold mb-2">Python Example:</p>
                        <div className="bg-gray-900 text-gray-100 p-4 rounded-lg">
                          <pre className="text-sm"><code>{`import requests

url = "${baseUrl}/v1/chat/completions"
headers = {"Authorization": "Bearer YOUR_API_KEY"}
data = {
    "model": "llama2:7b",
    "messages": [
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Hello, how are you?"}
    ],
    "stream": False,
    "temperature": 0.7,
    "max_tokens": 150
}

response = requests.post(url, json=data, headers=headers)
result = response.json()
print(result)`}</code></pre>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Text Completions</h3>
                      <p className="text-gray-600 mb-4">Generate text completions:</p>
                      
                      <div className="bg-gray-900 text-gray-100 p-4 rounded-lg mb-4">
                        <pre className="text-sm"><code>POST /v1/completions</code></pre>
                      </div>
                      
                      <div className="bg-gray-50 p-4 rounded-lg">
                        <p className="text-sm font-semibold mb-2">Python Example:</p>
                        <div className="bg-gray-900 text-gray-100 p-4 rounded-lg">
                          <pre className="text-sm"><code>{`import requests

url = "${baseUrl}/v1/completions"
headers = {"Authorization": "Bearer YOUR_API_KEY"}
data = {
    "model": "mistral:7b",
    "prompt": "Once upon a time",
    "max_tokens": 100,
    "temperature": 0.8,
    "stream": False
}

response = requests.post(url, json=data, headers=headers)
result = response.json()
print(result)`}</code></pre>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Streaming Responses</h3>
                      <p className="text-gray-600 mb-4">
                        To receive streaming responses, set <code className="bg-gray-200 px-1 rounded">stream: True</code> in your request.
                        The API will return Server-Sent Events (SSE) with incremental updates.
                      </p>
                      
                      <div className="bg-gray-50 p-4 rounded-lg">
                        <p className="text-sm font-semibold mb-2">Python Streaming Example:</p>
                        <div className="bg-gray-900 text-gray-100 p-4 rounded-lg">
                          <pre className="text-sm"><code>{`import requests
import json

url = "${baseUrl}/v1/chat/completions"
headers = {"Authorization": "Bearer YOUR_API_KEY"}
data = {
    "model": "llama2:7b",
    "messages": [{"role": "user", "content": "Tell me a story"}],
    "stream": True
}

response = requests.post(url, json=data, headers=headers, stream=True)

for line in response.iter_lines():
    if line:
        decoded_line = line.decode('utf-8')
        if decoded_line.startswith('data: '):
            json_data = decoded_line[6:]  # Remove 'data: ' prefix
            if json_data.strip() != '[DONE]':
                chunk = json.loads(json_data)
                content = chunk['choices'][0]['delta'].get('content', '')
                if content:
                    print(content, end='', flush=True)`}</code></pre>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section>
                  <h2 className="text-2xl font-bold text-gray-900 mb-4">Rate Limiting</h2>
                  <p className="text-gray-600">
                    Your API usage is subject to rate limiting based on your account settings. 
                    Current limit: <span className="font-semibold">{user?.hourly_rate_limit || 100} requests per hour</span>.
                  </p>
                </section>
              </div>
            </div>
          )}

          {/* Models List - Same as Developer Dashboard */}
          {activeSection === 'models' && (
            <div>
              <div className="mb-6">
                <p className="text-gray-600">Browse available AI models and their specifications</p>
              </div>
              
              {loading ? (
                <div className="text-center py-12">Loading models...</div>
              ) : models.length === 0 ? (
                <div className="bg-white rounded-lg shadow-sm p-12 text-center">
                  <Cpu className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No models available</h3>
                  <p className="text-gray-600">Model endpoints are currently unavailable or there are no models configured.</p>
                </div>
              ) : (
                <div>
                  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center">
                      <Info className="h-5 w-5 text-blue-600 mr-2" />
                      <p className="text-sm text-blue-800">
                        <span className="font-semibold">{models.length} models available</span> across Ollama and vLLM infrastructure
                      </p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {models.map((model) => (
                      <div key={model.id} className="bg-white rounded-lg shadow-sm p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <h3 className="text-lg font-medium text-gray-900">{model.id}</h3>
                            <div className="mt-2 space-y-1">
                              <div className="flex items-center text-sm text-gray-600">
                                <span className="font-medium mr-2">Infrastructure:</span>
                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                                  model.infrastructure === 'Ollama' 
                                    ? 'bg-green-100 text-green-800' 
                                    : 'bg-blue-100 text-blue-800'
                                }`}>
                                  {model.infrastructure}
                                </span>
                              </div>
                              <div className="flex items-center text-sm text-gray-600">
                                <span className="font-medium mr-2">Parameters:</span>
                                <span>{model.parameters}</span>
                              </div>
                              <div className="flex items-center text-sm text-gray-600">
                                <span className="font-medium mr-2">Provider:</span>
                                <span>{model.owned_by}</span>
                              </div>
                              {model.created && (
                                <div className="flex items-center text-sm text-gray-600">
                                  <span className="font-medium mr-2">Created:</span>
                                  <span>{new Date(model.created * 1000).toLocaleDateString()}</span>
                                </div>
                              )}
                            </div>
                          </div>
                          <Cpu className="h-8 w-8 text-gray-400" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Usage Dashboard - Same as Developer Dashboard */}
          {activeSection === 'usage' && (
            <div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div className="bg-white p-6 rounded-lg shadow-sm">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-12 w-12 bg-primary-100 rounded-lg flex items-center justify-center">
                      <Key className="h-6 w-6 text-primary-600" />
                    </div>
                    <div className="ml-4">
                      <h3 className="text-lg font-medium text-gray-900">API Keys</h3>
                      <p className="text-2xl font-bold text-gray-900">{statistics.apiKeysCount}/2</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow-sm">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-12 w-12 bg-green-100 rounded-lg flex items-center justify-center">
                      <BarChart3 className="h-6 w-6 text-green-600" />
                    </div>
                    <div className="ml-4">
                      <h3 className="text-lg font-medium text-gray-900">Total Requests</h3>
                      <p className="text-2xl font-bold text-gray-900">{statistics.totalRequests}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-lg shadow-sm">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-12 w-12 bg-blue-100 rounded-lg flex items-center justify-center">
                      <Cpu className="h-6 w-6 text-blue-600" />
                    </div>
                    <div className="ml-4">
                      <h3 className="text-lg font-medium text-gray-900">Models Available</h3>
                      <p className="text-2xl font-bold text-gray-900">{models.length}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-lg shadow-sm p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Your Usage Statistics</h2>
                <div className="space-y-4">
                  <p className="text-gray-600">
                    Detailed usage statistics and metrics for your personal API usage.
                  </p>
                  <div className="border-t pt-4">
                    <p className="text-sm text-gray-500">
                      Note: Detailed usage tracking is being implemented and will be available soon.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Profile Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50">
          <div 
            className="fixed inset-0 bg-black bg-opacity-50" 
            onClick={() => setShowProfileModal(false)}
          ></div>
          <div className="absolute top-16 right-4 md:right-8 bg-white rounded-lg w-80 md:w-96 max-h-[80vh] overflow-y-auto shadow-xl border border-gray-200">
            <div className="p-6">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Admin Profile</h3>
                <button
                  onClick={() => setShowProfileModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
              
              <div className="text-center mb-6">
                <div className="h-20 w-20 bg-primary-600 rounded-full flex items-center justify-center text-white font-medium text-xl mx-auto mb-4">
                  {getUserInitials()}
                </div>
                <h4 className="text-xl font-medium text-gray-900">{user?.name || user?.email}</h4>
                <p className="text-gray-600">{user?.email}</p>
                <div className="flex justify-center space-x-2 mt-2">
                  <span className="px-2 py-1 bg-purple-100 text-purple-800 text-xs rounded-full">
                    Administrator
                  </span>
                  <span className="px-2 py-1 bg-green-100 text-green-800 text-xs rounded-full">
                    Active
                  </span>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <h5 className="text-sm font-medium text-gray-900 mb-3">Contact Information</h5>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">Email</span>
                      <span className="text-sm text-gray-900">{user?.email}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">Phone</span>
                      <span className="text-sm text-gray-900">N/A</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h5 className="text-sm font-medium text-gray-900 mb-3">Activity Information (This Month)</h5>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-xs text-gray-600">Logins This Month</p>
                      <p className="text-lg font-semibold text-gray-900">0</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600">Admin Actions</p>
                      <p className="text-lg font-semibold text-gray-900">0</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600">Users Managed</p>
                      <p className="text-lg font-semibold text-gray-900">{globalStats?.users?.total || 0}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600">System Health</p>
                      <p className="text-lg font-semibold text-green-600">Good</p>
                    </div>
                  </div>
                </div>

                <div>
                  <h5 className="text-sm font-medium text-gray-900 mb-3">Account Settings</h5>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">Rate Limit</span>
                      <span className="text-sm text-gray-900">{user?.hourly_rate_limit || 100}/hour</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">Account Type</span>
                      <span className="text-sm text-gray-900">Administrator</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">Member Since</span>
                      <span className="text-sm text-gray-900">{user?.created_at ? formatDate(user.created_at) : 'N/A'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rate Limit Update Modal */}
      {showRateLimitModal && selectedUserForRateLimit && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Update Rate Limit</h3>
              <button
                onClick={() => setShowRateLimitModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            
            <div className="mb-4">
              <p className="text-sm text-gray-600">
                Updating rate limit for: <span className="font-medium">{selectedUserForRateLimit.email}</span>
              </p>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Hourly Rate Limit
                </label>
                <input
                  type="number"
                  value={newRateLimit}
                  onChange={(e) => setNewRateLimit(parseInt(e.target.value) || 0)}
                  min="0"
                  max="10000"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900"
                  placeholder="e.g., 1000"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Number of requests allowed per hour (0 = unlimited)
                </p>
              </div>
              
              <div className="bg-gray-50 p-3 rounded">
                <p className="text-sm text-gray-600">
                  Current limit: <span className="font-medium">{selectedUserForRateLimit.hourly_rate_limit} requests/hour</span>
                </p>
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowRateLimitModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateRateLimit}
                className="px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 rounded-md"
              >
                Update Rate Limit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create API Key Dialog */}
      {showCreateDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Create New API Key</h3>
              <button
                onClick={() => setShowCreateDialog(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Name *
                </label>
                <input
                  type="text"
                  value={createKeyForm.name}
                  onChange={(e) => setCreateKeyForm({ ...createKeyForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900 placeholder-gray-500"
                  placeholder="e.g., Production API Key"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  value={createKeyForm.description}
                  onChange={(e) => setCreateKeyForm({ ...createKeyForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900 placeholder-gray-500"
                  placeholder="Optional description for this API key"
                  rows={3}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Expiration Date (Optional)
                </label>
                <div className="relative">
                  <input
                    type="date"
                    value={createKeyForm.expires_at}
                    onChange={(e) => setCreateKeyForm({ ...createKeyForm, expires_at: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 text-gray-900"
                    min={new Date().toISOString().split('T')[0]}
                  />
                  <Calendar className="h-4 w-4 text-gray-400 absolute right-3 top-3 pointer-events-none" />
                </div>
                <p className="text-xs text-gray-500 mt-1">Leave empty for no expiration</p>
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 mt-6">
              <button
                onClick={() => setShowCreateDialog(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md"
              >
                Cancel
              </button>
              <button
                onClick={createApiKey}
                disabled={!createKeyForm.name.trim()}
                className="px-4 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 disabled:bg-gray-300 rounded-md"
              >
                Create API Key
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
} 