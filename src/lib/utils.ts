import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function isRoute(target: string): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '') || '/';
  if (target === '/' || target === '/index.html' || target === '') {
    return cleanPath === '/';
  }
  const cleanTarget = target.replace(/\/index\.html$/, '').replace(/\/$/, '');
  return cleanPath === cleanTarget || cleanPath.startsWith(cleanTarget + '/');
}

export function getAppHref(targetPath: string): string {
  if (typeof window === 'undefined') return targetPath;
  const isCapacitor = Boolean(
    (window as any).Capacitor || 
    (window.location.protocol === 'https:' && window.location.hostname === 'localhost' && !window.location.port) ||
    window.location.pathname.includes('/index.html')
  );
  if (!isCapacitor) return targetPath;

  const [pathPart, queryPart] = targetPath.split('?');
  const query = queryPart ? `?${queryPart}` : '';
  const clean = pathPart.replace(/^\//, '').replace(/\/$/, '').replace(/index\.html$/, '').replace(/\/$/, '');
  if (!clean) return `/index.html${query}`;
  return `/${clean}/index.html${query}`;
}
