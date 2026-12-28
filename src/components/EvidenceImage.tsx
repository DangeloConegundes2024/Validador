import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface EvidenceImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function EvidenceImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  fallbackLabel = 'Imagem indisponível',
}: EvidenceImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-100 p-4 text-center text-slate-500">
        <ImageOff className="h-6 w-6 text-slate-400" strokeWidth={1.75} />
        <span className="text-xs font-medium">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
