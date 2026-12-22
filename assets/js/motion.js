(() => {
  'use strict';

  // Original atmospheric light field and folded-plane artwork, drawn locally without fetching assets.
  if (window.PortfolioMotion?.destroy) window.PortfolioMotion.destroy();

  const storageKey = 'viren-motion';
  const reduceMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };
  const frameInterval = 1000 / 24;
  const cleanups = [];
  const instances = [];
  let userPaused = false;
  let frame = null;
  let previousFrame = null;
  let elapsed = 0;
  let destroyed = false;

  try { userPaused = localStorage.getItem(storageKey) === 'paused'; } catch (_) { /* Preferences are optional. */ }

  const vertices = [
    [51, 115], [155, 55], [269, 121], [165, 181], [269, 247],
    [165, 307], [155, 267], [51, 327], [155, 393], [51, 453]
  ];
  const planes = [[0, 1, 2, 3], [3, 2, 4, 5], [5, 4, 6, 7], [7, 6, 8, 9]];
  const flow = [1, 2, 4, 5, 7, 9, 8, 6, 7, 5, 3, 0, 1];
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const isPaused = () => userPaused || reduceMotion.matches;

  function listen(target, name, handler, options) {
    target.addEventListener(name, handler, options);
    cleanups.push(() => target.removeEventListener(name, handler, options));
  }

  function updateButton(instance) {
    if (!instance.button) return;
    instance.button.hidden = !instance.ready;
    instance.button.disabled = reduceMotion.matches;
    instance.button.setAttribute('aria-pressed', String(isPaused()));
    instance.button.textContent = reduceMotion.matches
      ? 'Reduced motion'
      : userPaused ? 'Resume animation' : 'Pause animation';
    instance.button.title = reduceMotion.matches ? 'Animation follows your reduced motion setting.' : '';
  }

  function readPalette(instance) {
    const style = getComputedStyle(instance.host);
    instance.palette = {
      line: style.getPropertyValue('--art-line').trim() || '#bda79d',
      ink: style.getPropertyValue('--art-ink').trim() || '#987567',
      accent: style.getPropertyValue('--art-accent').trim() || '#c77959',
      base: style.getPropertyValue('--atmosphere-base').trim() || '#667d8b',
      warm: style.getPropertyValue('--atmosphere-warm').trim() || '#b48d62',
      light: style.getPropertyValue('--atmosphere-light').trim() || '#dfc994'
    };
  }

  function inViewport(host) {
    const rect = host.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
      rect.top < window.innerHeight && rect.left < window.innerWidth;
  }

  function stroke(context, points, color, alpha, width, closed = false) {
    context.globalAlpha = alpha;
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    if (closed) context.closePath();
    context.stroke();
  }

  function mix(first, second, fraction) {
    return [first[0] + (second[0] - first[0]) * fraction, first[1] + (second[1] - first[1]) * fraction];
  }

  function paintFolded(instance, time, animated) {
    if (!instance.width || !instance.height) return false;
    const { context, width, height, palette } = instance;
    const compact = width / height > 1.05;
    const angle = (compact ? -Math.PI / 2 : 0) + (animated ? Math.sin(time * .21) * .025 : 0);
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const scale = Math.min((width - 32) / (compact ? 418 : 250), (height - 58) / (compact ? 250 : 418));
    if (scale <= 0) return false;
    const originX = width / 2;
    const originY = (height - 26) / 2;

    if (animated) {
      instance.pointer.x += (instance.aim.x - instance.pointer.x) * .055;
      instance.pointer.y += (instance.aim.y - instance.pointer.y) * .055;
    } else {
      instance.pointer.x = instance.pointer.y = 0;
    }

    const points = vertices.map(([x, y]) => {
      const driftX = animated ? Math.sin(time * .28 + y * .012) * 2.3 : 0;
      const driftY = animated ? Math.cos(time * .24 + x * .016) * 1.6 : 0;
      const px = x - 160 + driftX;
      const py = y - 254 + driftY;
      return [
        originX + (px * cosine - py * sine) * scale + instance.pointer.x * 4,
        originY + (px * sine + py * cosine) * scale + instance.pointer.y * 3
      ];
    });

    context.clearRect(0, 0, width, height);
    context.lineCap = context.lineJoin = 'round';
    for (const [planeIndex, plane] of planes.entries()) {
      const [a, b, c, d] = plane.map(index => points[index]);
      for (const fraction of [.25, .5, .75]) {
        const subdivision = planeIndex % 2
          ? [mix(a, b, fraction), mix(d, c, fraction)]
          : [mix(a, d, fraction), mix(b, c, fraction)];
        stroke(context, subdivision, palette.line, .58, .7);
      }
      stroke(context, [a, b, c, d], palette.ink, .66, .9, true);
    }

    const route = flow.map(index => points[index]);
    const lengths = route.slice(1).map((point, index) => Math.hypot(point[0] - route[index][0], point[1] - route[index][1]));
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const position = ((time * .045) % 1) * total;
    const trail = Math.min(52, total * .055);
    let offset = 0;
    for (let index = 0; index < lengths.length; index++) {
      const length = lengths[index];
      for (const wrap of [0, total]) {
        const start = Math.max(offset, position + wrap - trail);
        const end = Math.min(offset + length, position + wrap);
        if (end > start && length > 0) {
          stroke(context, [mix(route[index], route[index + 1], (start - offset) / length),
            mix(route[index], route[index + 1], (end - offset) / length)], palette.accent, .95, 1.25);
        }
      }
      if (position >= offset && position < offset + length && length > 0) {
        const [x, y] = mix(route[index], route[index + 1], (position - offset) / length);
        context.globalAlpha = .95;
        context.fillStyle = palette.accent;
        context.beginPath();
        context.arc(x, y, 1.7, 0, Math.PI * 2);
        context.fill();
      }
      offset += length;
    }
    context.globalAlpha = 1;
    return true;
  }

  // Each wash is a broad elliptical falloff, layered into an original diagonal light field.
  // Gradients remain deliberately soft at the capped canvas resolution; there is no pixel loop.
  function wash(context, x, y, radiusX, radiusY, angle, color, opacity) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.scale(radiusX, radiusY);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.32, color);
    gradient.addColorStop(1, 'transparent');
    context.globalAlpha = opacity;
    context.fillStyle = gradient;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }

  function paintAtmosphere(instance, time, animated) {
    const { context, width, height, palette } = instance;
    if (!width || !height) return false;
    const t = animated ? time : 0;
    if (animated) {
      instance.pointer.x += (instance.aim.x - instance.pointer.x) * .035;
      instance.pointer.y += (instance.aim.y - instance.pointer.y) * .035;
    } else {
      instance.pointer.x = instance.pointer.y = 0;
    }
    const dx = instance.pointer.x * 12;
    const dy = instance.pointer.y * 9;
    const drift = Math.sin(t * .075);
    const swell = Math.cos(t * .061);
    const angle = .43 + Math.sin(t * .047) * .025;

    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.fillStyle = palette.base;
    context.fillRect(0, 0, width, height);
    // Separate slow phases keep the bands from looking like a rigid moving background.
    wash(context, width * (.2 + drift * .028) + dx,
      height * (.61 + swell * .022) + dy,
      width * 1.02, height * (.27 + drift * .013), angle, palette.warm, .83);
    wash(context, width * (-.055 + swell * .018) - dx * .6,
      height * (.46 + drift * .035) + dy * .7,
      width * .44, height * .56, angle - .08, palette.light, .47);
    wash(context, width * (.97 + Math.sin(t * .057) * .03) + dx * .45,
      height * (-.08 + Math.cos(t * .071) * .024) - dy,
      width * .67, height * .44, angle + .13, palette.warm, .72);
    wash(context, width * (.89 + Math.cos(t * .049) * .032) - dx * .3,
      height * (.95 + Math.sin(t * .064) * .024) + dy * .5,
      width * .62, height * .36, angle - .06, palette.light, .39);
    // A cool broad opening gives white hero type a steady visual anchor.
    wash(context, width * (.55 + Math.sin(t * .043) * .018) + dx * .2,
      height * (.3 + Math.cos(t * .052) * .018) - dy * .3,
      width * .75, height * .39, angle, palette.base, .44);
    context.globalAlpha = 1;
    return true;
  }

  function render(instance, time = 0, animated = false) {
    try {
      const paint = instance.atmosphere ? paintAtmosphere : paintFolded;
      if (!paint(instance, time, animated)) return;
      if (!instance.ready) {
        instance.ready = true;
        instance.host.classList.add('is-animated');
        updateButton(instance);
      } else if (!animated) updateButton(instance);
    } catch (_) {
      instance.ready = false;
      instance.host.classList.remove('is-animated');
      updateButton(instance);
    }
  }

  function stop() {
    if (frame !== null) window.cancelAnimationFrame(frame);
    frame = null;
    previousFrame = null;
  }

  function shouldRun() {
    return !destroyed && !isPaused() && !document.hidden &&
      instances.some(instance => instance.ready && instance.visible);
  }

  function tick(timestamp) {
    frame = null;
    if (!shouldRun()) { previousFrame = null; return; }
    if (previousFrame === null || timestamp - previousFrame >= frameInterval) {
      const delta = previousFrame !== null ? Math.min((timestamp - previousFrame) / 1000, .08) : 0;
      elapsed += delta;
      previousFrame = timestamp;
      instances.forEach(instance => {
        if (instance.ready && instance.visible) render(instance, elapsed, true);
      });
    }
    if (shouldRun()) frame = window.requestAnimationFrame(tick);
  }

  function sync() {
    if (!shouldRun()) { stop(); return; }
    if (frame === null && typeof window.requestAnimationFrame === 'function') {
      previousFrame = null;
      frame = window.requestAnimationFrame(tick);
    }
  }

  function resize(instance) {
    const rect = instance.host.getBoundingClientRect();
    instance.width = Math.max(0, rect.width);
    instance.height = Math.max(0, rect.height);
    if (!instance.width || !instance.height) { instance.visible = false; return; }
    const ratio = instance.atmosphere
      ? Math.min(window.devicePixelRatio || 1, 1, 1100 / instance.width, 800 / instance.height)
      : Math.min(window.devicePixelRatio || 1, 2);
    instance.canvas.width = Math.round(instance.width * ratio);
    instance.canvas.height = Math.round(instance.height * ratio);
    instance.context.setTransform(ratio, 0, 0, ratio, 0, 0);
    instance.visible = inViewport(instance.host);
    render(instance);
  }

  function setPaused(paused) {
    userPaused = Boolean(paused);
    try { localStorage.setItem(storageKey, userPaused ? 'paused' : 'running'); } catch (_) { /* Keep the in-memory choice. */ }
    elapsed = 0;
    instances.forEach(instance => render(instance));
    sync();
    document.dispatchEvent(new CustomEvent('portfolio:motionchange', { detail: { paused: isPaused() } }));
  }

  const intersection = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const instance = instances.find(item => item.host === entry.target);
        if (instance) instance.visible = entry.isIntersecting && entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0;
      });
      sync();
    }, { threshold: 0 }) : null;

  document.querySelectorAll('[data-hero-visual]').forEach(host => {
    const canvas = host.querySelector('canvas');
    let context;
    try { context = canvas?.getContext('2d'); } catch (_) { return; }
    if (!context) return;
    const instance = { host, canvas, context, atmosphere: host.dataset.heroVisual === 'atmosphere',
      button: host.querySelector('.motion-toggle'),
      ready: false, visible: false, width: 0, height: 0, pointer: { x: 0, y: 0 }, aim: { x: 0, y: 0 } };
    instances.push(instance);
    readPalette(instance);
    resize(instance);
    if (instance.button) listen(instance.button, 'click', () => setPaused(!userPaused));
    const masthead = host.closest('.masthead') || host;
    listen(masthead, 'pointermove', event => {
      if (event.pointerType === 'touch' || isPaused()) return;
      const rect = masthead.getBoundingClientRect();
      instance.aim.x = clamp((event.clientX - rect.left) / Math.max(rect.width, 1) * 2 - 1, -1, 1);
      instance.aim.y = clamp((event.clientY - rect.top) / Math.max(rect.height, 1) * 2 - 1, -1, 1);
    }, { passive: true });
    listen(masthead, 'pointerleave', () => { instance.aim.x = instance.aim.y = 0; }, { passive: true });
    intersection?.observe(host);
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => { resize(instance); sync(); });
      observer.observe(host);
      cleanups.push(() => observer.disconnect());
    }
  });

  listen(window, 'resize', () => { instances.forEach(resize); sync(); }, { passive: true });
  if (!intersection) listen(window, 'scroll', () => {
    instances.forEach(instance => { instance.visible = inViewport(instance.host); });
    sync();
  }, { passive: true });
  listen(document, 'visibilitychange', sync);
  listen(window, 'pagehide', stop);
  listen(window, 'pageshow', sync);
  listen(document, 'portfolio:themechange', () => {
    elapsed = 0;
    instances.forEach(instance => { readPalette(instance); render(instance); });
    sync();
  });
  const reducedChanged = () => {
    elapsed = 0;
    instances.forEach(instance => render(instance));
    sync();
    document.dispatchEvent(new CustomEvent('portfolio:motionchange', { detail: { paused: isPaused() } }));
  };
  if (reduceMotion.addEventListener) listen(reduceMotion, 'change', reducedChanged);
  else if (reduceMotion.addListener) {
    reduceMotion.addListener(reducedChanged);
    cleanups.push(() => reduceMotion.removeListener(reducedChanged));
  }

  window.PortfolioMotion = {
    setPaused,
    isPaused,
    destroy() {
      destroyed = true;
      stop();
      intersection?.disconnect();
      cleanups.forEach(cleanup => cleanup());
      instances.forEach(instance => {
        instance.host.classList.remove('is-animated');
        if (instance.button) instance.button.hidden = true;
      });
    }
  };
  sync();
})();
