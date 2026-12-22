import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export function PWAInstallButton({ compact = false, className = '' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const handleClick = async () => {
    if (isIOS && !isInstallable) {
      setShowIOSGuide(true);
      return;
    }
    await promptInstall();
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-full bg-[#1f1f1f] text-white font-semibold border border-white/10 hover:bg-[#252525] active:scale-[0.98] transition-all cursor-pointer ${
          compact ? 'px-3 h-9 text-xs' : 'px-4 h-10 text-xs sm:text-sm'
        } ${className}`}
        aria-label="Install Velt App"
      >
        {isIOS ? <Smartphone className="h-4 w-4 text-[#1ed760]" /> : <Download className="h-4 w-4 text-[#1ed760]" />}
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/75 p-4"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install Velt on iOS"
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#181818] border border-white/10 p-5 velt-shadow-heavy"
            style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-bold text-white">Install Velt</h3>
                <p className="text-xs text-[#b3b3b3] mt-0.5">
                  Add Velt to your home screen for a full-screen mobile app experience.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-[#b3b3b3] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close install guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-[#cbcbcb]">
              <div className="flex items-center gap-3 rounded-xl bg-[#1f1f1f] px-3.5 py-3">
                <span className="h-8 w-8 shrink-0 rounded-lg bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center">
                  <Share className="h-4 w-4" />
                </span>
                <p className="text-xs leading-relaxed">
                  Tap the <strong className="text-white">Share</strong> button in Safari&apos;s toolbar.
                </p>
              </div>
              <div className="flex items-center gap-3 rounded-xl bg-[#1f1f1f] px-3.5 py-3">
                <span className="h-8 w-8 shrink-0 rounded-lg bg-[#1ed760]/15 text-[#1ed760] flex items-center justify-center">
                  <PlusSquare className="h-4 w-4" />
                </span>
                <p className="text-xs leading-relaxed">
                  Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full h-11 rounded-full bg-[#1ed760] hover:bg-[#3be477] text-[#121212] text-sm font-bold cursor-pointer transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
