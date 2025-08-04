'use client';

/**
 * Azure AD authentication callback page
 */

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { authApi } from '@/lib/api';
import toast from 'react-hot-toast';
import Cookies from 'js-cookie';

export default function AuthCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [processing, setProcessing] = useState(true);

  useEffect(() => {
    const handleCallback = async () => {
      try {
        const code = searchParams.get('code');
        const error = searchParams.get('error');
        
        if (error) {
          toast.error(`Authentication failed: ${error}`);
          router.push('/');
          return;
        }

        if (!code) {
          toast.error('No authorization code received');
          router.push('/');
          return;
        }

        // Call our backend to exchange the code for a token
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/auth/azure/callback?code=${code}`);
        
        if (!response.ok) {
          throw new Error('Failed to authenticate with backend');
        }

        const data = await response.json();
        
        // Store the JWT token
        Cookies.set('auth_token', data.access_token, { 
          expires: data.expires_in / (24 * 60 * 60), // Convert seconds to days
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        });

        // Get user info and store it
        const userResponse = await authApi.getCurrentUser();
        Cookies.set('user_data', JSON.stringify(userResponse), {
          expires: data.expires_in / (24 * 60 * 60),
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict'
        });

        toast.success('Authentication successful!');
        
        // Redirect to home page - let middleware handle admin/user routing
        router.push('/');
        
      } catch (error: any) {
        console.error('Authentication callback error:', error);
        toast.error('Authentication failed. Please try again.');
        router.push('/');
      } finally {
        setProcessing(false);
      }
    };

    handleCallback();
  }, [searchParams, router]);

  if (processing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto"></div>
            <h2 className="mt-6 text-2xl font-bold text-gray-900">
              Completing sign in...
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Please wait while we complete your authentication.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return null;
} 