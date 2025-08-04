import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('auth_token')?.value;
  const userData = request.cookies.get('user_data')?.value;

  // Public routes that don't require authentication
  const publicRoutes = ['/', '/auth/callback'];
  const isPublicRoute = publicRoutes.includes(pathname);

  // Admin routes that require admin privileges
  const adminRoutes = ['/admin'];
  const isAdminRoute = adminRoutes.some(route => pathname.startsWith(route));

  // If user is not authenticated and trying to access protected route
  if (!token && !isPublicRoute) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // If user is authenticated and trying to access home page
  if (token && pathname === '/') {
    // Check if user is admin and redirect accordingly
    if (userData) {
      try {
        const user = JSON.parse(userData);
        if (user.is_admin) {
          return NextResponse.redirect(new URL('/admin', request.url));
        } else {
          return NextResponse.redirect(new URL('/dashboard', request.url));
        }
      } catch (error) {
        return NextResponse.redirect(new URL('/dashboard', request.url));
      }
    }
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  // Check admin access
  if (isAdminRoute && userData) {
    try {
      const user = JSON.parse(userData);
      if (!user.is_admin) {
        return NextResponse.redirect(new URL('/dashboard', request.url));
      }
    } catch (error) {
      // Invalid user data, redirect to home
      return NextResponse.redirect(new URL('/', request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}; 