import React, { useEffect, useState } from 'react';
import { Flame, ShieldAlert, X } from 'lucide-react';
import { useI18n } from '../hooks/useI18n.ts';

interface DoomEasterEggModalProps {
  onClose: () => void;
}

export const DoomEasterEggModal: React.FC<DoomEasterEggModalProps> = ({ onClose }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin && event.origin !== window.location.origin) return;
      const payload = event.data as { type?: string } | null;
      if (!payload) return;
      if (payload.type === 'thantra-doom-ready') {
        setReady(true);
      } else if (payload.type === 'thantra-doom-exit') {
        onClose();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={isSi ? 'රහස් DOOM කුටිය' : 'Secret One-Time DOOM Chamber'}
    >
      <div className="flex h-[min(86vh,720px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-rose-500/40 bg-[#0b0c10] text-slate-100 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#12141c] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-rose-500/40 bg-rose-500/15 text-rose-400">
              <Flame className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold tracking-tight text-white">
                  {isSi ? 'රහස් DOOM කුටිය (එක් වරක් පමණි)' : 'Secret DOOM Chamber (One-Time Unlock)'}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                  <ShieldAlert className="h-3 w-3" />
                  {isSi ? 'වසා දැමූ පසු ස්ථිරවම අගුළු වැටේ' : 'Locks Permanently on Exit'}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">
                {ready
                  ? isSi
                    ? 'යතුරුපුවරුව සක්‍රීයයි · Arrow/WASD, Ctrl (වෙඩි), Space (දොරවල්)'
                    : 'Engine active · Arrow/WASD to move, Ctrl to fire, Space to open doors'
                  : isSi
                    ? 'WebAssembly Doom පූරණය වෙමින් පවතී...'
                    : 'Booting standalone WebAssembly Doom...'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 whitespace-nowrap"
          >
            <X className="h-3.5 w-3.5" />
            {isSi ? 'පිටවී අගුළු දමන්න' : 'Exit & Seal Forever'}
          </button>
        </div>

        <div className="relative flex-1 bg-black">
          <iframe
            src="./doom/doom-player.html"
            title="WebAssembly Doom"
            className="h-full w-full border-0"
            allow="autoplay"
          />
        </div>
      </div>
    </div>
  );
};
