import React, { useEffect, useRef, useState } from 'react';
import { Flame, Volume2, VolumeX, X } from 'lucide-react';
import { useI18n } from '../hooks/useI18n.ts';

interface DoomEasterEggModalProps {
  initialMuted?: boolean;
  onClose: () => void;
}

export const DoomEasterEggModal: React.FC<DoomEasterEggModalProps> = ({
  initialMuted = false,
  onClose,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(initialMuted);
  const [escapeArmed, setEscapeArmed] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastEscAtRef = useRef(0);

  useEffect(() => {
    if (!ready) return;
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'thantra-doom-audio', muted },
      window.location.origin
    );
  }, [muted, ready]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin && event.origin !== window.location.origin) return;
      const payload = event.data as { type?: string } | null;
      if (!payload) return;
      if (payload.type === 'thantra-doom-ready') {
        setReady(true);
        iframeRef.current?.contentWindow?.postMessage(
          { type: 'thantra-doom-audio', muted },
          window.location.origin
        );
        iframeRef.current?.contentWindow?.postMessage(
          { type: 'thantra-doom-focus' },
          window.location.origin
        );
      } else if (payload.type === 'thantra-doom-escape-arm') {
        setEscapeArmed(true);
      } else if (payload.type === 'thantra-doom-exit') {
        onClose();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [muted, onClose]);

  useEffect(() => {
    if (!escapeArmed) return;
    const timer = window.setTimeout(() => setEscapeArmed(false), 1600);
    return () => window.clearTimeout(timer);
  }, [escapeArmed]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      const now = Date.now();
      if (now - lastEscAtRef.current <= 1500) {
        onClose();
        return;
      }
      lastEscAtRef.current = now;
      setEscapeArmed(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={
        isSi
          ? 'පර්යේෂණාත්මක ස්විචයේ රහස් මැද කොටස'
          : 'Freedoom Phase 1'
      }
    >
      <div className="flex h-[min(88vh,740px)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0f0f10] text-[#ededed] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#19191b] px-4 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-amber-400">
              <Flame className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-sm font-medium tracking-tight text-[#ededed]">
                {isSi
                  ? 'පර්යේෂණාත්මක ස්විචයේ රහස් මැද ස්ථානය'
                  : 'Secret middle notch · Freedoom Phase 1'}
              </h2>
              <p className="truncate text-[11px] text-[#a1a1a6]">
                {escapeArmed
                  ? isSi
                    ? 'පිටවීමට නැවත Esc ඔබන්න'
                    : 'Press Esc again to close and lock'
                  : ready
                    ? isSi
                      ? 'නොබැඳි Freedoom Phase 1 · මවුසය සඳහා තිරය ක්ලික් කරන්න · WASD / ඊතල · Ctrl හෝ Click වෙඩි · Space දොරවල් · Esc×2 පිටවීම'
                      : 'Offline Freedoom Phase 1 · Click stage for mouse look · WASD / Arrows · Ctrl or Click fire · Space open · Esc twice to exit'
                    : isSi
                      ? 'නොබැඳි Freedoom Phase 1 ආරම්භ වෙමින් පවතී'
                      : 'Loading offline Freedoom Phase 1'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMuted((prev) => !prev);
                iframeRef.current?.contentWindow?.postMessage(
                  { type: 'thantra-doom-focus' },
                  window.location.origin
                );
              }}
              aria-pressed={!muted}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-[#ededed] transition-colors hover:bg-white/10 whitespace-nowrap"
            >
              {muted ? (
                <VolumeX className="h-3.5 w-3.5 text-[#85858b]" strokeWidth={1.5} />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-amber-400" strokeWidth={1.5} />
              )}
              <span>{muted ? (isSi ? 'නිහඬයි' : 'Muted') : isSi ? 'ශබ්දය' : 'Audio'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#e5484d] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#dc2626] whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{isSi ? 'වසන්න' : 'Close'}</span>
            </button>
          </div>
        </div>

        <div className="relative flex-1 bg-black">
          <iframe
            ref={iframeRef}
            src="/doom/doom-player.html"
            title="Freedoom Phase 1"
            className="h-full w-full border-0"
            allow="autoplay"
          />
        </div>
      </div>
    </div>
  );
};
