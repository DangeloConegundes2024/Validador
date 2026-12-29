import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { EvidenceItem } from '../types/domain';
import { EvidenceImage } from './EvidenceImage';

interface EvidenceLightboxProps {
  saNumber: string;
  evidences: EvidenceItem[];
  initialIndex: number;
  onClose: () => void;
}

const ZOOM_STEPS = [1, 1.75, 2.5];

export function EvidenceLightbox({
  saNumber,
  evidences,
  initialIndex,
  onClose,
}: EvidenceLightboxProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [zoomIndex, setZoomIndex] = useState(0);

  const active = evidences[currentIndex];
  const zoom = ZOOM_STEPS[zoomIndex];

  useEffect(() => {
    setZoomIndex(0);
  }, [currentIndex]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') {
        setCurrentIndex((prev) => (prev + 1) % evidences.length);
      }
      if (event.key === 'ArrowLeft') {
        setCurrentIndex((prev) => (prev - 1 + evidences.length) % evidences.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [evidences.length, onClose]);

  if (!active) return null;

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + evidences.length) % evidences.length);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % evidences.length);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Visualizador de evidências da SA ${saNumber}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#0F172A]/96 text-white"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-3 sm:gap-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-white sm:text-sm">
            {active.title}
          </p>
          <p className="text-[11px] text-slate-400 sm:text-xs">
            <span className="font-mono tabular-nums">SA {saNumber}</span>
            <span aria-hidden="true" className="mx-1.5">
              ·
            </span>
            <span>
              {currentIndex + 1}/{evidences.length}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
          <button
            type="button"
            onClick={() => setZoomIndex((prev) => Math.max(0, prev - 1))}
            disabled={zoomIndex === 0}
            aria-label="Reduzir zoom"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white transition-colors hover:bg-white/15 disabled:opacity-40"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="hidden w-12 text-center font-mono text-xs tabular-nums text-slate-200 sm:inline">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() =>
              setZoomIndex((prev) => Math.min(ZOOM_STEPS.length - 1, prev + 1))
            }
            disabled={zoomIndex === ZOOM_STEPS.length - 1}
            aria-label="Ampliar zoom"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white transition-colors hover:bg-white/15 disabled:opacity-40"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualizador"
            className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 sm:ml-2"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Image Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto p-3 sm:p-8">
        <div
          className="flex max-h-full max-w-full items-center justify-center transition-transform duration-150 ease-out"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
        >
          <EvidenceImage
            src={active.storage_path}
            alt={active.title}
            fallbackLabel={active.title}
            className="max-h-[66vh] max-w-[92vw] rounded-md object-contain shadow-2xl sm:max-h-[72vh] sm:max-w-[84vw]"
          />
        </div>

        {/* Desktop Side Navigation */}
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Evidência anterior"
          className="hidden sm:inline-flex fixed left-5 top-1/2 z-10 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0F172A]/85 text-white transition-colors hover:bg-slate-800"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Próxima evidência"
          className="hidden sm:inline-flex fixed right-5 top-1/2 z-10 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-[#0F172A]/85 text-white transition-colors hover:bg-slate-800"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Caption & Thumbnail Strip */}
      <div className="flex flex-col items-center justify-between gap-3 border-t border-white/10 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:px-6 sm:py-3.5">
        <p className="text-center text-xs text-slate-300 sm:text-left">
          {active.description}
        </p>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Evidência anterior"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/15 sm:hidden"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {evidences.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`h-11 w-14 overflow-hidden rounded border transition-all ${
                idx === currentIndex
                  ? 'border-blue-400 ring-2 ring-blue-400/60'
                  : 'border-white/20 opacity-60 hover:opacity-100'
              }`}
              aria-label={`Ver ${item.title}`}
            >
              <EvidenceImage
                src={item.storage_path}
                alt={item.title}
                className="h-full w-full object-cover"
              />
            </button>
          ))}

          <button
            type="button"
            onClick={handleNext}
            aria-label="Próxima evidência"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-white/5 text-white hover:bg-white/15 sm:hidden"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
