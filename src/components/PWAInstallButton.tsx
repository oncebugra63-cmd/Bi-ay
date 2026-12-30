import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface Props {
  variant?: 'hero' | 'compact';
}

export const PWAInstallButton: React.FC<Props> = ({ variant = 'hero' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        onClick={() => {
          void install();
        }}
        className={
          variant === 'hero'
            ? 'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2a1f17]/90 hover:bg-[#3a2a1e] border border-[#e0a458]/45 text-[#f7e7c8] text-sm font-medium shadow-[0_6px_20px_rgba(0,0,0,0.4)] transition-colors cursor-pointer whitespace-nowrap'
            : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2d2118] hover:bg-[#3d2d21] border border-[#e0a458]/40 text-[#f5dfb3] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        <Download className={variant === 'hero' ? 'w-4 h-4' : 'w-3 h-3'} />
        Telefona Kur
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'hero'
              ? 'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2a1f17]/90 hover:bg-[#3a2a1e] border border-white/20 text-[#f2e4cd] text-sm font-medium shadow-md transition-colors cursor-pointer whitespace-nowrap'
              : 'inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/14 border border-white/14 text-[#e7d9c4] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap'
          }
        >
          <Smartphone className={variant === 'hero' ? 'w-4 h-4' : 'w-3 h-3'} />
          Ana Ekrana Ekle
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
            <div className="w-full max-w-sm bg-[#1e1611] border border-white/15 rounded-2xl p-6 text-left shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <h3
                  className="text-xl font-bold text-[#f8ead0]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  iPhone / iPad Kurulumu
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-[#d8cab6] cursor-pointer"
                  aria-label="Kapat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-3 text-sm text-[#d8cab6] leading-relaxed">
                1. Safari araç çubuğundaki <strong>Paylaş</strong> simgesine dokun.<br />
                2. Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğini seç.<br />
                3. Sağ üstten <strong>Ekle</strong> diyerek tam ekran oyunu başlat.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full py-2.5 rounded-xl bg-[#a92c21] hover:bg-[#bf3427] text-white text-sm font-semibold cursor-pointer"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
