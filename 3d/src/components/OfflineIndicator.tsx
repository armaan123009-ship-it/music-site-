import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 z-[65] bottom-[calc(132px+env(safe-area-inset-bottom))] md:bottom-[98px] flex items-center gap-2 rounded-full bg-[#1f1f1f] border border-[#ffa42b]/40 px-4 py-2 text-xs font-semibold text-white velt-shadow-heavy whitespace-nowrap"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#ffa42b]" />
      <span>Offline — local playback &amp; cached studio ready</span>
    </div>
  );
}
