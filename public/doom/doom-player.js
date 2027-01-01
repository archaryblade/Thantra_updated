(() => {
  const canvas = document.getElementById('canvas');
  const overlayEl = document.getElementById('doom-overlay');

  let audioMuted = true;
  const masterGains = [];
  const audioContexts = [];

  // Install mute-locked WebAudio proxy before websockets-doom.js initializes SDL2 audio.
  const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
  if (NativeAudioContext && !window.__thantraAudioPatched) {
    window.__thantraAudioPatched = true;
    const WrappedAudioContext = function (...args) {
      const ctx = new NativeAudioContext(...args);
      audioContexts.push(ctx);
      try {
        const gain = ctx.createGain();
        gain.gain.value = audioMuted ? 0 : 0.75;
        gain.connect(ctx.destination);
        masterGains.push({ ctx, gain });
        Object.defineProperty(ctx, 'destination', {
          configurable: true,
          get() {
            return gain;
          },
        });
      } catch {
        // Fallback: control context suspend/resume directly
      }
      if (audioMuted && typeof ctx.suspend === 'function') {
        void ctx.suspend().catch(() => {});
      }
      return ctx;
    };
    WrappedAudioContext.prototype = NativeAudioContext.prototype;
    if (window.AudioContext) window.AudioContext = WrappedAudioContext;
    if (window.webkitAudioContext) window.webkitAudioContext = WrappedAudioContext;
  }

  function applyAudioMuteState(nextMuted) {
    audioMuted = Boolean(nextMuted);
    for (const entry of masterGains) {
      try {
        entry.gain.gain.setValueAtTime(audioMuted ? 0 : 0.75, entry.ctx.currentTime);
      } catch {
        entry.gain.gain.value = audioMuted ? 0 : 0.75;
      }
    }
    for (const ctx of audioContexts) {
      try {
        if (audioMuted) {
          if (ctx.state === 'running') void ctx.suspend().catch(() => {});
        } else if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
      } catch {
        // Ignore AudioContext state errors
      }
    }
  }

  function setStatus(text) {
    if (overlayEl && !overlayEl.hidden) {
      overlayEl.textContent = text;
    }
  }

  async function decompressIfGzip(buf) {
    const u8 = new Uint8Array(buf);
    if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
      if (typeof DecompressionStream !== 'function') {
        throw new Error('DecompressionStream("gzip") is unavailable in this browser');
      }
      const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
      const rawBuf = await new Response(stream).arrayBuffer();
      return new Uint8Array(rawBuf);
    }
    return u8;
  }

  // Reliable two-Escape exit with pointerlockchange tracking (prevents 3-Esc quirk).
  let lastEscAt = 0;
  let wasPointerLocked = false;
  let lastPointerUnlockAt = 0;

  function armEscape() {
    lastEscAt = Date.now();
    window.parent?.postMessage({ type: 'thantra-doom-escape-arm' }, '*');
  }

  document.addEventListener('pointerlockchange', () => {
    const lockedNow = document.pointerLockElement === canvas;
    if (wasPointerLocked && !lockedNow) {
      lastPointerUnlockAt = Date.now();
      armEscape();
    }
    wasPointerLocked = lockedNow;
  });

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock?.();
        } catch {
          // Ignore pointer lock exit errors
        }
        armEscape();
        return;
      }
      // Ignore same-gesture echo right after browser released pointer lock
      if (now - lastPointerUnlockAt < 180) {
        return;
      }
      if (now - lastEscAt <= 1500) {
        window.parent?.postMessage({ type: 'thantra-doom-exit' }, '*');
        return;
      }
      armEscape();
    },
    { capture: true }
  );

  window.addEventListener('message', (event) => {
    if (event.origin && event.origin !== window.location.origin) return;
    const payload = event.data;
    if (!payload || typeof payload !== 'object') return;
    if (payload.type === 'thantra-doom-audio') {
      applyAudioMuteState(Boolean(payload.muted));
      canvas?.focus();
    } else if (payload.type === 'thantra-doom-focus') {
      canvas?.focus();
    }
  });

  if (canvas) {
    canvas.addEventListener('click', () => {
      canvas.focus();
      if (document.pointerLockElement !== canvas && typeof canvas.requestPointerLock === 'function') {
        try {
          const maybePromise = canvas.requestPointerLock();
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Ignore pointer lock rejection in sandboxed iframes
        }
      }
    });
  }

  async function bootFreedoom() {
    try {
      setStatus('Loading Freedoom Phase 1');
      const [wadResp, cfgResp] = await Promise.all([
        fetch('./freedoom1.wad.gz'),
        fetch('./default.cfg'),
      ]);
      if (!wadResp.ok) throw new Error(`Missing freedoom1.wad.gz (HTTP ${wadResp.status})`);
      if (!cfgResp.ok) throw new Error(`Missing default.cfg (HTTP ${cfgResp.status})`);

      const [wadCompressedBuf, cfgBuf] = await Promise.all([
        wadResp.arrayBuffer(),
        cfgResp.arrayBuffer(),
      ]);

      setStatus('Unpacking WAD');
      const wadBytes = await decompressIfGzip(wadCompressedBuf);
      const cfgBytes = new Uint8Array(cfgBuf);

      setStatus('Starting Chocolate Doom');
      window.Module = {
        arguments: [
          '-iwad',
          'freedoom1.wad',
          '-window',
          '-nogui',
          '-nomusic',
          '-config',
          'default.cfg',
        ],
        canvas,
        locateFile: (path) => `./${path}`,
        preRun: [
          () => {
            const createDataFile = window.Module.FS?.createDataFile
              ? window.Module.FS.createDataFile.bind(window.Module.FS)
              : window.Module.FS_createDataFile;
            if (typeof createDataFile !== 'function') {
              throw new Error('WASM filesystem is unavailable');
            }
            createDataFile('/', 'freedoom1.wad', wadBytes, true, true, true);
            createDataFile('/', 'default.cfg', cfgBytes, true, true, true);
          },
        ],
        onRuntimeInitialized: () => {
          if (overlayEl) overlayEl.hidden = true;
          canvas?.focus();
          window.parent?.postMessage({ type: 'thantra-doom-ready' }, '*');
        },
        onAbort: (reason) => {
          if (overlayEl) overlayEl.hidden = false;
          setStatus(`Engine stopped: ${reason ? String(reason) : 'unexpected error'}`);
        },
        print: (text) => {
          if (typeof text === 'string' && text.includes('I_InitGraphics')) {
            if (overlayEl) overlayEl.hidden = true;
            canvas?.focus();
          }
        },
        printErr: (text) => {
          if (typeof text === 'string' && text.toLowerCase().includes('error')) {
            console.warn('[freedoom]', text);
          }
        },
      };

      const script = document.createElement('script');
      script.src = './websockets-doom.js';
      script.async = true;
      script.onerror = () => {
        setStatus('Failed to load websockets-doom.js');
      };
      document.body.appendChild(script);
    } catch (err) {
      setStatus(`Failed to launch Freedoom: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  void bootFreedoom();
})();
