/**
 * Efek partikel & kursor Antigravity ringan untuk desktop (mouse/trackpad) dan mobile (sentuh).
 * Dioptimalkan: zero-alloc loop, adaptive DPR, passive touch listeners, dan pause otomatis saat tab tersembunyi.
 */
(function (global, doc) {
  'use strict';

  if (global.__antigravityCursorInitialized) return;
  global.__antigravityCursorInitialized = true;

  const isCoarsePointer =
    global.matchMedia && global.matchMedia('(pointer: coarse)').matches;
  const reducedMotion =
    global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scriptEl =
    doc.currentScript || doc.querySelector('script[src*="antigravity-cursor.js"]');
  const theme =
    (scriptEl && scriptEl.getAttribute('data-theme')) ||
    (doc.body && doc.body.getAttribute('data-cursor-theme')) ||
    'mono';

  const PALETTE =
    theme === 'brand'
      ? [
          'rgba(255,255,255,0.68)',
          'rgba(192,132,252,0.62)',
          'rgba(56,189,248,0.62)',
          'rgba(148,163,184,0.48)'
        ]
      : [
          'rgba(255,255,255,0.72)',
          'rgba(228,228,231,0.55)',
          'rgba(161,161,170,0.46)',
          'rgba(113,113,122,0.38)'
        ];

  const canvas = doc.createElement('canvas');
  canvas.id = 'antigravity-cursor-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:25;display:block;';

  function mountCanvas() {
    if (!doc.body) return;
    if (!canvas.parentNode) {
      doc.body.appendChild(canvas);
    }
  }

  if (doc.body) {
    mountCanvas();
  } else {
    doc.addEventListener('DOMContentLoaded', mountCanvas, { once: true });
  }

  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;
  const particles = [];
  const buckets = [[], [], [], []];
  let rafId = 0;
  let isRunning = false;
  let resizeTimer = 0;
  let lastTime = 0;

  // State pointer & ripple sentuh
  const pointer = {
    x: -9999,
    y: -9999,
    tx: -9999,
    ty: -9999,
    ringX: -9999,
    ringY: -9999,
    vx: 0,
    vy: 0,
    strength: 0,
    targetStrength: 0,
    isTouch: isCoarsePointer,
    radius: isCoarsePointer ? 135 : 165,
    rippleR: 0,
    rippleAlpha: 0
  };

  function computeParticleCount(w, h) {
    const area = w * h;
    if (isCoarsePointer || w < 768) {
      return Math.max(28, Math.min(48, Math.round(area / 11000)));
    }
    return Math.max(55, Math.min(100, Math.round(area / 15500)));
  }

  function createParticle(w, h) {
    const baseX = Math.random() * w;
    const baseY = Math.random() * h;
    return {
      x: baseX,
      y: baseY,
      baseX,
      baseY,
      vx: 0,
      vy: 0,
      size: 1.7 + Math.random() * 2.3,
      driftSpeed: (reducedMotion ? 0.08 : 0.18) + Math.random() * 0.28,
      phase: Math.random() * Math.PI * 2,
      swayAmp: 7 + Math.random() * 14,
      colorIdx: (Math.random() * PALETTE.length) | 0,
      isDash: Math.random() > 0.72
    };
  }

  function setupCanvas() {
    width = global.innerWidth || doc.documentElement.clientWidth || 360;
    height = global.innerHeight || doc.documentElement.clientHeight || 640;
    const rawDpr = global.devicePixelRatio || 1;
    dpr = isCoarsePointer ? Math.min(rawDpr, 1.5) : Math.min(rawDpr, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    pointer.radius = isCoarsePointer || width < 768 ? 135 : 165;

    const targetCount = computeParticleCount(width, height);
    if (particles.length < targetCount) {
      while (particles.length < targetCount) {
        particles.push(createParticle(width, height));
      }
    } else if (particles.length > targetCount) {
      particles.length = targetCount;
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.baseX > width) p.baseX = Math.random() * width;
      if (p.baseY > height) p.baseY = Math.random() * height;
    }
  }

  function updatePointer(clientX, clientY, isTouchEvent, triggerRipple) {
    if (pointer.tx < -1000) {
      pointer.x = clientX;
      pointer.y = clientY;
      pointer.ringX = clientX;
      pointer.ringY = clientY;
    }
    pointer.tx = clientX;
    pointer.ty = clientY;
    pointer.isTouch = isTouchEvent;
    pointer.targetStrength = 1;
    if (triggerRipple) {
      pointer.rippleR = 8;
      pointer.rippleAlpha = 0.65;
    }
  }

  global.addEventListener(
    'pointermove',
    (e) => {
      updatePointer(e.clientX, e.clientY, e.pointerType === 'touch', false);
    },
    { passive: true }
  );

  global.addEventListener(
    'pointerdown',
    (e) => {
      updatePointer(e.clientX, e.clientY, e.pointerType === 'touch', true);
    },
    { passive: true }
  );

  global.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerType === 'touch') {
        pointer.targetStrength = 0;
      }
    },
    { passive: true }
  );

  global.addEventListener(
    'pointercancel',
    () => {
      pointer.targetStrength = 0;
    },
    { passive: true }
  );

  doc.addEventListener(
    'mouseleave',
    () => {
      pointer.targetStrength = 0;
    },
    { passive: true }
  );

  global.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches && e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY, true, true);
      }
    },
    { passive: true }
  );

  global.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches[0]) {
        updatePointer(e.touches[0].clientX, e.touches[0].clientY, true, false);
      }
    },
    { passive: true }
  );

  global.addEventListener(
    'touchend',
    () => {
      pointer.targetStrength = 0;
    },
    { passive: true }
  );

  function renderFrame(now) {
    if (!isRunning) return;
    rafId = global.requestAnimationFrame(renderFrame);

    const dt = lastTime ? Math.min(32, now - lastTime) / 16.6667 : 1;
    lastTime = now;

    const prevX = pointer.x;
    const prevY = pointer.y;
    if (pointer.tx > -1000) {
      const lerp = pointer.isTouch ? 0.42 : 0.32;
      const ringLerp = pointer.isTouch ? 0.25 : 0.16;
      pointer.x += (pointer.tx - pointer.x) * lerp * dt;
      pointer.y += (pointer.ty - pointer.y) * lerp * dt;
      pointer.ringX += (pointer.tx - pointer.ringX) * ringLerp * dt;
      pointer.ringY += (pointer.ty - pointer.ringY) * ringLerp * dt;
      pointer.vx = pointer.x - prevX;
      pointer.vy = pointer.y - prevY;
    }

    const fadeRate = pointer.targetStrength > pointer.strength ? 0.25 : 0.06;
    pointer.strength += (pointer.targetStrength - pointer.strength) * fadeRate * dt;

    ctx.clearRect(0, 0, width, height);

    const activeStrength = pointer.strength;
    const r = pointer.radius;
    const r2 = r * r;

    // Aura radial lembut mengikuti kursor/sentuhan
    if (activeStrength > 0.03 && pointer.x > -500) {
      const auraR = r * 1.1;
      const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, auraR);
      if (theme === 'brand') {
        grad.addColorStop(0, 'rgba(139,92,246,' + (0.14 * activeStrength).toFixed(3) + ')');
        grad.addColorStop(0.55, 'rgba(56,189,248,' + (0.05 * activeStrength).toFixed(3) + ')');
      } else {
        grad.addColorStop(0, 'rgba(255,255,255,' + (0.10 * activeStrength).toFixed(3) + ')');
        grad.addColorStop(0.55, 'rgba(255,255,255,' + (0.03 * activeStrength).toFixed(3) + ')');
      }
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Update fisika partikel & kelompokkan per warna (zero-alloc)
    for (let c = 0; c < buckets.length; c++) buckets[c].length = 0;
    const t = now * 0.0012;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      p.baseY -= p.driftSpeed * dt;
      if (p.baseY < -18) {
        p.baseY = height + 18;
        p.y = p.baseY;
        p.baseX = Math.random() * width;
        p.x = p.baseX;
      }

      const targetX = p.baseX + Math.sin(t + p.phase) * p.swayAmp;
      const targetY = p.baseY;

      if (activeStrength > 0.02) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const dist2 = dx * dx + dy * dy;

        if (dist2 < r2 && dist2 > 0.01) {
          const dist = Math.sqrt(dist2);
          const falloff = (1 - dist / r) * activeStrength;
          const force = falloff * falloff * 3.8 * dt;
          const nx = dx / dist;
          const ny = dy / dist;

          p.vx += nx * force + pointer.vx * 0.055 * falloff;
          p.vy += ny * force + pointer.vy * 0.055 * falloff;
        }
      }

      p.vx += (targetX - p.x) * 0.032 * dt;
      p.vy += (targetY - p.y) * 0.032 * dt;
      p.vx *= Math.pow(0.88, dt);
      p.vy *= Math.pow(0.88, dt);

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      buckets[p.colorIdx].push(p);
    }

    for (let c = 0; c < PALETTE.length; c++) {
      const list = buckets[c];
      if (list.length === 0) continue;
      ctx.fillStyle = PALETTE[c];
      ctx.beginPath();
      for (let j = 0; j < list.length; j++) {
        const p = list[j];
        if (p.isDash) {
          const rSize = p.size * 1.15;
          ctx.moveTo(p.x - rSize, p.y - rSize * 0.45);
          ctx.rect(p.x - rSize, p.y - rSize * 0.45, rSize * 2, rSize * 0.9);
        } else {
          ctx.moveTo(p.x + p.size, p.y);
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }

    // Ripple ekspansi saat klik / sentuh di HP maupun laptop
    if (pointer.rippleAlpha > 0.01 && pointer.x > -500) {
      pointer.rippleR += 3.2 * dt;
      pointer.rippleAlpha *= Math.pow(0.92, dt);
      ctx.strokeStyle =
        theme === 'brand'
          ? 'rgba(56,189,248,' + pointer.rippleAlpha.toFixed(3) + ')'
          : 'rgba(255,255,255,' + pointer.rippleAlpha.toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, pointer.rippleR, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Cincin pengikut kursor halus untuk mouse/trackpad desktop
    if (!pointer.isTouch && activeStrength > 0.05 && pointer.ringX > -500) {
      const speed = Math.min(12, Math.hypot(pointer.vx, pointer.vy));
      const ringRadius = 15 + speed * 0.55;
      ctx.strokeStyle =
        theme === 'brand'
          ? 'rgba(192,132,252,' + (0.45 * activeStrength).toFixed(3) + ')'
          : 'rgba(255,255,255,' + (0.38 * activeStrength).toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pointer.ringX, pointer.ringY, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle =
        theme === 'brand'
          ? 'rgba(56,189,248,' + (0.75 * activeStrength).toFixed(3) + ')'
          : 'rgba(255,255,255,' + (0.75 * activeStrength).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function start() {
    if (isRunning || doc.hidden) return;
    isRunning = true;
    lastTime = 0;
    rafId = global.requestAnimationFrame(renderFrame);
  }

  function stop() {
    isRunning = false;
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) {
      stop();
    } else {
      start();
    }
  });

  global.addEventListener(
    'resize',
    () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(setupCanvas, 150);
    },
    { passive: true }
  );

  setupCanvas();
  start();
})(window, document);
