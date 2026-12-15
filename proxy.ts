import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

const isPublicRoute = createRouteMatcher([
  '/',
  '/verify(.*)',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/api/verify(.*)',
  '/api/usage(.*)',
  '/api/image(.*)',
  '/api/extract-text(.*)',
  '/api/webhook(.*)',
  '/.well-known(.*)',
]);

export default clerkMiddleware((auth, req) => {
  if (!isPublicRoute(req)) auth.protect();
});

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    '/__clerk/:path*',
  ],
};
