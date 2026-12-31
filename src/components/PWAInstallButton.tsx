import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'light' | 'icon';
  className?: string;
}

export function PWAInstallButton({
  variant = 'sidebar',
  className = '',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showIOSGuide]);

  // Já instalado (aberto como app standalone)
  if (isInstalled) {
    return null;
  }

  // Apenas exibir quando o navegador suporta instalação nativa ou no iOS Safari
  if (!isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const buttonClasses =
    variant === 'icon'
      ? `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#172B45] transition-colors hover:bg-slate-100 ${className}`
      : variant === 'light'
        ? `inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-[#172B45] transition-colors hover:bg-slate-50 ${className}`
        : `flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/50 bg-[#12233A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#345578] whitespace-nowrap ${className}`;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Instalar aplicativo Validador"
        title="Instalar aplicativo"
        className={buttonClasses}
      >
        <Download className="h-4 w-4 shrink-0" strokeWidth={2} />
        {variant !== 'icon' && <span>Instalar app</span>}
      </button>

      {showIOSGuide &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0F172A]/65 p-4 pt-12 sm:items-center sm:pt-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl animate-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h2
                  id="ios-install-title"
                  className="text-base font-bold text-[#0F172A]"
                >
                  Instalar no iPhone ou iPad
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fechar instruções"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-3 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[#2563EB]">
                    <Share className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[#2563EB]">
                    <PlusSquare className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </li>
              </ol>

              <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                O ícone do <strong>Validador</strong> aparecerá na sua tela inicial para abrir em tela cheia como aplicativo.
              </p>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 h-10 w-full rounded-lg bg-[#2563EB] text-sm font-semibold text-white hover:bg-[#1D4ED8]"
              >
                Entendi
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
