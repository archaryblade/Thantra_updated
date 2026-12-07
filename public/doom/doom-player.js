(() => {
  const DOOM_WIDTH = 640;
  const DOOM_HEIGHT = 400;
  const KEY_FIRE = 0x9d;
  const KEY_LEFT = 0xac;
  const KEY_RIGHT = 0xae;
  const KEY_ESCAPE = 27;

  const canvas = document.getElementById('doom-canvas');
  const overlayEl = document.getElementById('doom-overlay');
  const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;

  let memory = new WebAssembly.Memory({ initial: 108 });
  let exportsRef = null;
  let rafId = 0;
  let stopped = false;
  let lastStepAt = 0;
  let lastEscAt = 0;
  let turnReleaseTimer = 0;
  let activeTurnKey = 0;
  let imageData = ctx ? ctx.createImageData(DOOM_WIDTH, DOOM_HEIGHT) : null;
  const pressedDoomKeys = new Set();

  function setStatus(text) {
    if (overlayEl && !overlayEl.hidden) {
      overlayEl.textContent = text;
    }
  }

  function decodeString(ptr, len) {
    if (!memory || !len) return '';
    try {
      const bytes = new Uint8Array(memory.buffer, ptr, len);
      return new TextDecoder('utf-8').decode(bytes);
    } catch {
      return '';
    }
  }

  function doomKeyCodeFromEvent(e) {
    const k = e.key;
    switch (k) {
      case 'ArrowLeft':
        return KEY_LEFT;
      case 'ArrowUp':
        return 0xad;
      case 'ArrowRight':
        return KEY_RIGHT;
      case 'ArrowDown':
        return 0xaf;
      case 'w':
      case 'W':
        return 0xad;
      case 's':
      case 'S':
        return 0xaf;
      case 'a':
      case 'A':
        return KEY_LEFT;
      case 'd':
      case 'D':
        return KEY_RIGHT;
      case 'Enter':
        return 13;
      case 'Escape':
        return KEY_ESCAPE;
      case ' ':
      case 'Spacebar':
        return 32;
      case 'Control':
        return KEY_FIRE;
      case 'Shift':
        return 0xb6;
      case 'Alt':
        return 0xb8;
      case 'Tab':
        return 9;
      case 'Backspace':
        return 127;
      default: {
        if (k && k.length === 1) {
          return k.toLowerCase().charCodeAt(0);
        }
        return 0;
      }
    }
  }

  function sendKey(type, doomKey) {
    if (!exportsRef || typeof exportsRef.add_browser_event !== 'function' || !doomKey) return;
    try {
      exportsRef.add_browser_event(type, doomKey);
    } catch {
      // Ignore input event errors if engine halted
    }
  }

  function releaseAllKeys() {
    for (const code of pressedDoomKeys) {
      sendKey(1, code);
    }
    pressedDoomKeys.clear();
    if (activeTurnKey) {
      sendKey(1, activeTurnKey);
      activeTurnKey = 0;
    }
    if (turnReleaseTimer) {
      window.clearTimeout(turnReleaseTimer);
      turnReleaseTimer = 0;
    }
  }

  function frameLoop(now) {
    if (stopped) return;
    rafId = window.requestAnimationFrame(frameLoop);
    if (!exportsRef || typeof exportsRef.doom_loop_step !== 'function') return;
    if (now - lastStepAt < 26) return; // Cap around ~35Hz Doom tic cadence
    lastStepAt = now;
    try {
      exportsRef.doom_loop_step();
    } catch (err) {
      if (overlayEl) {
        overlayEl.hidden = false;
        overlayEl.textContent = `Halted: ${err instanceof Error ? err.message : String(err)}`;
      }
      stopped = true;
    }
  }

  async function bootDoom() {
    if (!canvas || !ctx) return;
    stopped = false;
    releaseAllKeys();
    if (overlayEl) {
      overlayEl.hidden = false;
      overlayEl.textContent = 'Loading doom.wasm...';
    }

    memory = new WebAssembly.Memory({ initial: 108 });
    imageData = ctx.createImageData(DOOM_WIDTH, DOOM_HEIGHT);
    const startTime = performance.now();

    const importObject = {
      js: {
        js_console_log(ptr, len) {
          const msg = decodeString(ptr, len).trim();
          if (msg && msg.length < 160) {
            setStatus(msg);
          }
        },
        js_stdout(ptr, len) {
          void decodeString(ptr, len);
        },
        js_stderr(ptr, len) {
          const msg = decodeString(ptr, len).trim();
          if (msg) console.warn('[wasm-doom]', msg);
        },
        js_milliseconds_since_start() {
          return Math.floor(performance.now() - startTime);
        },
        js_draw_screen(ptr) {
          if (!memory || !ctx || !imageData) return;
          const byteLen = DOOM_WIDTH * DOOM_HEIGHT * 4;
          const src = new Uint8ClampedArray(memory.buffer, ptr, byteLen);
          imageData.data.set(src);
          ctx.putImageData(imageData, 0, 0);
        },
      },
      env: {
        memory,
      },
    };

    try {
      let instanceResult;
      if (typeof WebAssembly.instantiateStreaming === 'function') {
        try {
          instanceResult = await WebAssembly.instantiateStreaming(
            fetch('./doom.wasm', { cache: 'force-cache' }),
            importObject
          );
        } catch {
          const resp = await fetch('./doom.wasm', { cache: 'force-cache' });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const bytes = await resp.arrayBuffer();
          instanceResult = await WebAssembly.instantiate(bytes, importObject);
        }
      } else {
        const resp = await fetch('./doom.wasm', { cache: 'force-cache' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const bytes = await resp.arrayBuffer();
        instanceResult = await WebAssembly.instantiate(bytes, importObject);
      }

      exportsRef = instanceResult.instance.exports;
      if (exportsRef.memory instanceof WebAssembly.Memory) {
        memory = exportsRef.memory;
      }
      if (typeof exportsRef.main === 'function') {
        exportsRef.main();
      }
      if (overlayEl) overlayEl.hidden = true;
      canvas.focus();
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(frameLoop);
      window.parent?.postMessage({ type: 'thantra-doom-ready' }, '*');
    } catch (err) {
      setStatus(`Failed to boot Doom: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  function exitChamber() {
    window.cancelAnimationFrame(rafId);
    stopped = true;
    releaseAllKeys();
    try {
      if (document.pointerLockElement === canvas) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore pointer lock exit errors
    }
    window.parent?.postMessage({ type: 'thantra-doom-exit' }, '*');
  }

  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        const now = Date.now();
        if (document.pointerLockElement === canvas) {
          try {
            document.exitPointerLock?.();
          } catch {
            // Ignore pointer lock errors
          }
          lastEscAt = now;
          window.parent?.postMessage({ type: 'thantra-doom-escape-arm' }, '*');
        } else if (now - lastEscAt <= 1500) {
          exitChamber();
          return;
        } else {
          lastEscAt = now;
          window.parent?.postMessage({ type: 'thantra-doom-escape-arm' }, '*');
        }
      }

      const code = doomKeyCodeFromEvent(e);
      if (!code) return;
      if (
        e.key.startsWith('Arrow') ||
        e.key === ' ' ||
        e.key === 'Tab' ||
        e.key === 'Control'
      ) {
        e.preventDefault();
      }
      if (!pressedDoomKeys.has(code)) {
        pressedDoomKeys.add(code);
        sendKey(0, code);
      }
    },
    { passive: false }
  );

  window.addEventListener('keyup', (e) => {
    const code = doomKeyCodeFromEvent(e);
    if (!code) return;
    pressedDoomKeys.delete(code);
    sendKey(1, code);
  });

  window.addEventListener('blur', () => {
    releaseAllKeys();
  });

  window.addEventListener('message', (event) => {
    if (event.origin && event.origin !== window.location.origin) return;
    const payload = event.data;
    if (payload && payload.type === 'thantra-doom-audio') {
      // Reserved for WebAudio mute state sync
      void payload.muted;
    }
  });

  if (canvas) {
    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      if (document.pointerLockElement !== canvas) {
        try {
          const lockResult = canvas.requestPointerLock?.();
          if (lockResult && typeof lockResult.catch === 'function') {
            lockResult.catch(() => {});
          }
        } catch {
          // Ignore pointer lock errors in restricted iframes
        }
      }
      if (e.button === 0 && !pressedDoomKeys.has(KEY_FIRE)) {
        pressedDoomKeys.add(KEY_FIRE);
        sendKey(0, KEY_FIRE);
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (e.button === 0 && pressedDoomKeys.has(KEY_FIRE)) {
        pressedDoomKeys.delete(KEY_FIRE);
        sendKey(1, KEY_FIRE);
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      const dx = e.movementX || 0;
      if (Math.abs(dx) < 2) return;
      const turnKey = dx < 0 ? KEY_LEFT : KEY_RIGHT;
      if (activeTurnKey && activeTurnKey !== turnKey) {
        sendKey(1, activeTurnKey);
      }
      if (activeTurnKey !== turnKey) {
        activeTurnKey = turnKey;
        sendKey(0, turnKey);
      }
      if (turnReleaseTimer) window.clearTimeout(turnReleaseTimer);
      turnReleaseTimer = window.setTimeout(() => {
        if (activeTurnKey) {
          sendKey(1, activeTurnKey);
          activeTurnKey = 0;
        }
        turnReleaseTimer = 0;
      }, Math.min(95, Math.max(28, Math.abs(dx) * 3)));
    });
  }

  void bootDoom();
})();
