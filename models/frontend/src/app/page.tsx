'use client';

/**
 * Landing page with minimalist Interswitch branding
 */

import { useAuth } from '@/contexts/AuthContext';
import { ArrowRight, Book, Key, BarChart3, Cpu } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function HomePage() {
  const { login } = useAuth();
  const router = useRouter();

  const handleGetStarted = () => {
    router.push('/dashboard');
  };

  const currentYear = new Date().getFullYear();

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <h1 className="text-2xl font-bold text-gray-900">
              Interswitch Developers AI Stack
            </h1>
            <button
              onClick={login}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              Login with Azure AD
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section - Minimalist */}
      <section className="relative bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
          <p className="text-lg text-gray-600 mb-8 max-w-2xl mx-auto">
            Your unified access point for AI models. Access powerful Ollama and vLLM
            models through a single, secure, enterprise-grade API gateway with
            comprehensive monitoring and management capabilities.
          </p>
          <button
            onClick={handleGetStarted}
            className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
          >
            Get Started
            <ArrowRight className="ml-2 h-5 w-5" />
          </button>
        </div>
      </section>

      {/* Features Section - Minimalist */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-sm font-semibold text-primary-600 uppercase tracking-wide">
              FEATURES
            </h2>
            <h3 className="mt-2 text-3xl font-bold text-gray-900">
              Everything you need for AI development
            </h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-lg shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center">
                <div className="flex-shrink-0 h-12 w-12 bg-primary-100 rounded-lg flex items-center justify-center">
                  <Cpu className="h-6 w-6 text-primary-600" />
                </div>
                <h4 className="ml-4 text-lg font-medium text-gray-900">
                  Access to Ollama & vLLM Models
                </h4>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center">
                <div className="flex-shrink-0 h-12 w-12 bg-primary-100 rounded-lg flex items-center justify-center">
                  <Book className="h-6 w-6 text-primary-600" />
                </div>
                <h4 className="ml-4 text-lg font-medium text-gray-900">
                  API Documentation
                </h4>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center">
                <div className="flex-shrink-0 h-12 w-12 bg-primary-100 rounded-lg flex items-center justify-center">
                  <Key className="h-6 w-6 text-primary-600" />
                </div>
                <h4 className="ml-4 text-lg font-medium text-gray-900">
                  API Key Management
                </h4>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-center">
                <div className="flex-shrink-0 h-12 w-12 bg-primary-100 rounded-lg flex items-center justify-center">
                  <BarChart3 className="h-6 w-6 text-primary-600" />
                </div>
                <h4 className="ml-4 text-lg font-medium text-gray-900">
                  Admin Statistics
                </h4>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <p className="text-center text-sm text-gray-500">
            &copy; {currentYear} Interswitch Developers AI Stack. Empowering innovation through AI.
          </p>
        </div>
      </footer>
    </div>
  );
} 