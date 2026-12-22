import DOMPurify from 'dompurify';
import { Disc3 } from 'lucide-react';
import { useMemo, useState } from 'react';

interface ArtworkProps {
  src?: string;
  svgMarkup?: string;
  alt: string;
  accentHex?: string;
  className?: string;
  rounded?: string;
}

export function ArtworkFrame({
  src,
  svgMarkup,
  alt,
  accentHex = '#1ed760',
  className = 'w-full aspect-square',
  rounded = 'rounded-md',
}: ArtworkProps) {
  const [failed, setFailed] = useState(false);

  const cleanSvg = useMemo(() => {
    if (!svgMarkup) return '';
    return DOMPurify.sanitize(svgMarkup, { USE_PROFILES: { svg: true } });
  }, [svgMarkup]);

  if (cleanSvg) {
    return (
      <div
        className={`relative overflow-hidden bg-[#181818] ${rounded} ${className}`}
        aria-label={alt}
        dangerouslySetInnerHTML={{ __html: cleanSvg }}
      />
    );
  }

  if (!src || failed) {
    return (
      <div
        className={`relative overflow-hidden flex items-center justify-center ${rounded} ${className}`}
        style={{
          background: `radial-gradient(circle at 30% 25%, ${accentHex}44 0%, #1f1f1f 58%, #121212 100%)`,
        }}
        role="img"
        aria-label={alt}
      >
        <Disc3 className="w-1/3 h-1/3 text-white/35" strokeWidth={1.25} />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#1f1f1f] ${rounded} ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-300 ease-out"
        loading="lazy"
      />
    </div>
  );
}
