(() => {
  const DOOM_WIDTH = 640;
  const DOOM_HEIGHT = 400;

  const canvas = document.getElementById('doom-canvas');
  const statusEl = document.getElementById('doom-status');
  const overlayEl = document.getElementById('doom-overlay');
  const btnPause = document.getElementById('btn-pause');
  const btnRestart = document.getElementById('btn-restart');
  const btnExit = document.getElementById('btn-exit');
  const ctx = canvas ? canvas.getContext('2d', { alpha: false }) : null;

  let memory = new WebAssembly.Memory({ initial: 108 });
  let exportsRef = null;
  let rafId = 0;
  let paused = false;
  let stopped = false;
  let lastStepAt = 0;
  let imageData = ctx ? ctx.createImageData(DOOM_WIDTH, DOOM_HEIGHT) : null;
  const pressedDoomKeys = new Set();

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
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
        return 0xac;
      case 'ArrowUp':
        return 0xad;
      case 'ArrowRight':
        return 0xae;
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
        return 0xac;
      case 'd':
      case 'D':
        return 0xae;
      case 'Enter':
        return 13;
      case 'Escape':
        return 27;
      case ' ':
      case 'Spacebar':
        return 32;
      case 'Control':
        return 0x9d;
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
  }

  function frameLoop(now) {
    if (stopped) return;
    rafId = window.requestAnimationFrame(frameLoop);
    if (paused || !exportsRef || typeof exportsRef.doom_loop_step !== 'function') return;
    if (now - lastStepAt < 26) return; // Cap around ~35Hz Doom tic cadence
    lastStepAt = now;
    try {
      exportsRef.doom_loop_step();
    } catch (err) {
      setStatus(`Halted: ${err instanceof Error ? err.message : String(err)}`);
      stopped = true;
    }
  }

  async function bootDoom() {
    if (!canvas || !ctx) return;
    stopped = false;
    paused = false;
    if (btnPause) btnPause.textContent = 'Pause';
    releaseAllKeys();
    setStatus('Loading doom.wasm...');
    if (overlayEl) overlayEl.hidden = false;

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
      setStatus('Running · Click canvas to focus keyboard');
      canvas.focus();
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(frameLoop);
      window.parent?.postMessage({ type: 'thantra-doom-ready' }, '*');
    } catch (err) {
      setStatus(`Failed to boot Doom: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  window.addEventListener(
    'keydown',
    (e) => {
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

  if (canvas) {
    canvas.addEventListener('pointerdown', () => {
      canvas.focus();
    });
  }

  if (btnPause) {
    btnPause.addEventListener('click', () => {
      paused = !paused;
      btnPause.textContent = paused ? 'Resume' : 'Pause';
      setStatus(paused ? 'Paused' : 'Running · Click canvas to focus keyboard');
      if (paused) releaseAllKeys();
      else canvas?.focus();
    });
  }

  if (btnRestart) {
    btnRestart.addEventListener('click', () => {
      window.cancelAnimationFrame(rafId);
      stopped = true;
      void bootDoom();
    });
  }

  if (btnExit) {
    btnExit.addEventListener('click', () => {
      window.cancelAnimationFrame(rafId);
      stopped = true;
      releaseAllKeys();
      window.parent?.postMessage({ type: 'thantra-doom-exit' }, '*');
    });
  }

  void bootDoom();
})();
