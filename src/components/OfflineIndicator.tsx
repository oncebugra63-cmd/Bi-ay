import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 inline-flex items-center gap-1.5 rounded-lg bg-[#2a1f16]/95 border border-[#e09f3e]/50 px-3 py-1.5 text-xs font-medium text-[#f7e2b5] shadow-lg whitespace-nowrap"
      style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
    >
      <WifiOff className="w-3.5 h-3.5 text-[#f0b756]" />
      Çevrimdışı mod — Oyun kayıtlı verilerle çalışıyor
    </div>
  );
};
