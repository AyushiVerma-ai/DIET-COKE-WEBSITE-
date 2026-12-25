(() => {
  'use strict';

  const TOTAL_FRAMES = 96;
  const FRAME_PATH = (index) =>
    `frames/ezgif-frame-${String(index + 1).padStart(3, '0')}.jpg`;

  // DOM References
  const preloader = document.getElementById('preloader');
  const preloaderBar = document.getElementById('preloader-bar');
  const preloaderStatus = document.getElementById('preloader-status');

  const header = document.getElementById('site-header');
  const topProgressFill = document.getElementById('top-progress-fill');
  const autoplayBtn = document.getElementById('autoplay-btn');
  const autoplayIcon = document.getElementById('autoplay-icon');
  const autoplayLabel = document.getElementById('autoplay-label');

  const heroStage = document.getElementById('hero-stage');
  const canvas = document.getElementById('sequence-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  const backToTopBtn = document.getElementById('back-to-top');

  const beats = {
    intro: document.querySelector('[data-beat="intro"]'),
    fall: document.querySelector('[data-beat="fall"]'),
    splash: document.querySelector('[data-beat="splash"]'),
    splashRight: document.querySelector('[data-beat="splash-right"]'),
    still: document.querySelector('[data-beat="still"]'),
  };

  const navJumpBtns = document.querySelectorAll('.nav-link[data-scroll-progress]');
  const railDots = document.querySelectorAll('.rail-dot');

  // State — holds decoded ImageBitmaps (fallback: HTMLImageElement)
  const frames = new Array(TOTAL_FRAMES);
  const loadedFlags = new Array(TOTAL_FRAMES).fill(false);
  let loadedCount = 0;

  let currentFrame = 0;
  let targetFrame = 0;
  let displayProgress = 0;

  let lastRenderedFrame = -999;
  let lastRenderedProgress = -999;
  let forceRedraw = true;

  let viewportW = 0;
  let viewportH = 0;
  let dpr = 1;
  let coverRect = { x: 0, y: 0, w: 0, h: 0 };

  let isAutoPlaying = false;
  let autoPlayElapsed = 0;
  let autoPlayStart = 0;
  let autoPlayEnd = 1;
  const AUTO_PLAY_DURATION = 7.2;

  let lastTickTime = performance.now();

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Helpers
  const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

  function bandOpacity(p, startIn, peakStart, peakEnd, endOut) {
    if (p <= startIn || p >= endOut) return 0;
    if (p < peakStart) return (p - startIn) / (peakStart - startIn);
    if (p <= peakEnd) return 1;
    return 1 - (p - peakEnd) / (endOut - peakEnd);
  }

  function smoothstep(t) {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  function easeInOutSine(t) {
    return -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
  }

  function computeCoverRect(sourceW = 1280, sourceH = 720) {
    const imgRatio = sourceW / sourceH;
    const viewRatio = viewportW / viewportH;

    let drawW, drawH, offsetX, offsetY;
    if (viewRatio > imgRatio) {
      drawW = viewportW;
      drawH = viewportW / imgRatio;
      offsetX = 0;
      offsetY = (viewportH - drawH) * 0.5;
    } else {
      drawH = viewportH;
      drawW = viewportH * imgRatio;
      offsetX = (viewportW - drawW) * 0.5;
      offsetY = 0;
    }

    coverRect = { x: offsetX, y: offsetY, w: drawW, h: drawH };
  }

  function resizeCanvas() {
    viewportW = window.innerWidth;
    viewportH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(viewportW * dpr);
    canvas.height = Math.round(viewportH * dpr);
    canvas.style.width = `${viewportW}px`;
    canvas.style.height = `${viewportH}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const sample = frames[findNearestLoaded(0)];
    if (sample) {
      computeCoverRect(
        sample.width || sample.naturalWidth || 1280,
        sample.height || sample.naturalHeight || 720
      );
    } else {
      computeCoverRect(1280, 720);
    }

    forceRedraw = true;
    drawBlendedFrame(currentFrame);
  }

  function findNearestLoaded(index) {
    if (loadedFlags[index]) return index;
    for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
      if (index - offset >= 0 && loadedFlags[index - offset]) return index - offset;
      if (index + offset < TOTAL_FRAMES && loadedFlags[index + offset]) return index + offset;
    }
    return -1;
  }

  // Sub-frame crossfade rendering turns 96 frames into a fluid continuous motion
  function drawBlendedFrame(floatIndex) {
    const clamped = clamp(floatIndex, 0, TOTAL_FRAMES - 1);
    const lowIdx = Math.floor(clamped);
    const highIdx = Math.min(TOTAL_FRAMES - 1, lowIdx + 1);
    const frac = clamped - lowIdx;

    const resolvedLow = findNearestLoaded(lowIdx);
    if (resolvedLow === -1) return;

    const lowImg = frames[resolvedLow];
    ctx.globalAlpha = 1;
    ctx.drawImage(lowImg, coverRect.x, coverRect.y, coverRect.w, coverRect.h);

    if (frac > 0.015 && highIdx !== resolvedLow && loadedFlags[highIdx]) {
      // Smooth blend keeps fast flicks sharp and slow drifts silky
      ctx.globalAlpha = frac;
      ctx.drawImage(frames[highIdx], coverRect.x, coverRect.y, coverRect.w, coverRect.h);
      ctx.globalAlpha = 1;
    }

    lastRenderedFrame = clamped;
    forceRedraw = false;
  }

  function getScrollProgress() {
    const stageTop = heroStage.offsetTop;
    const maxScroll = Math.max(1, heroStage.offsetHeight - window.innerHeight);
    return clamp((window.scrollY - stageTop) / maxScroll, 0, 1);
  }

  function scrollToProgress(progress, instant = false) {
    const stageTop = heroStage.offsetTop;
    const maxScroll = Math.max(1, heroStage.offsetHeight - window.innerHeight);
    const y = stageTop + clamp(progress, 0, 1) * maxScroll;
    window.scrollTo({ top: y, behavior: instant ? 'auto' : 'smooth' });
  }

  function getChapterIndex(p) {
    if (p < 0.19) return 0;
    if (p < 0.40) return 1;
    if (p < 0.71) return 2;
    return 3;
  }

  function updateBeats(p) {
    const isDesktop = window.innerWidth > 960;

    // 1. Intro (upper studio sky while canvas is clean)
    const introAlpha = smoothstep(bandOpacity(p, -0.05, 0.0, 0.10, 0.19));
    beats.intro.style.opacity = introAlpha.toFixed(3);
    beats.intro.style.transform = `translate3d(-50%, ${((1 - introAlpha) * -18).toFixed(1)}px, 0)`;

    // 2. Free fall (left margin)
    const fallAlpha = smoothstep(bandOpacity(p, 0.18, 0.24, 0.33, 0.40));
    const fallShift = (1 - fallAlpha) * 24;
    beats.fall.style.opacity = fallAlpha.toFixed(3);
    beats.fall.style.transform = isDesktop
      ? `translate3d(0, calc(-50% + ${fallShift.toFixed(1)}px), 0)`
      : `translate3d(0, ${fallShift.toFixed(1)}px, 0)`;

    // 3. Peak splash crown (split left & right framing the wide crown)
    const splashAlpha = smoothstep(bandOpacity(p, 0.41, 0.47, 0.61, 0.70));
    const splashShift = (1 - splashAlpha) * 24;
    beats.splash.style.opacity = splashAlpha.toFixed(3);
    beats.splash.style.transform = isDesktop
      ? `translate3d(0, calc(-50% + ${splashShift.toFixed(1)}px), 0)`
      : `translate3d(0, ${splashShift.toFixed(1)}px, 0)`;

    if (beats.splashRight) {
      beats.splashRight.style.opacity = splashAlpha.toFixed(3);
      beats.splashRight.style.transform = `translate3d(0, ${(splashShift * -0.65).toFixed(1)}px, 0)`;
    }

    // 4. Settled stillness (left margin + CTA)
    const stillAlpha = smoothstep(bandOpacity(p, 0.73, 0.80, 0.94, 1.04));
    const stillShift = (1 - stillAlpha) * 22;
    beats.still.style.opacity = stillAlpha.toFixed(3);
    beats.still.style.transform = isDesktop
      ? `translate3d(0, calc(-50% + ${stillShift.toFixed(1)}px), 0)`
      : `translate3d(0, ${stillShift.toFixed(1)}px, 0)`;
  }

  function updateChrome(p) {
    const chapterIndex = getChapterIndex(p);

    // Top hairline progress spans entire page
    const pageMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pagePct = clamp(window.scrollY / pageMax, 0, 1) * 100;
    topProgressFill.style.width = `${pagePct.toFixed(2)}%`;

    // Dark header transition once scrolled into the dark profile section
    const heroEnd = heroStage.offsetTop + heroStage.offsetHeight - 120;
    header.classList.toggle('is-dark', window.scrollY > heroEnd);

    // Rail dot & nav link highlights
    railDots.forEach((dot, idx) => {
      dot.classList.toggle('is-active', idx === chapterIndex);
    });
    navJumpBtns.forEach((btn, idx) => {
      btn.classList.toggle('is-active', window.scrollY <= heroEnd && idx === chapterIndex);
    });

    updateBeats(p);
  }

  // Smooth Eased Auto-Play Scroll Tour
  function setAutoPlay(active) {
    isAutoPlaying = active;
    autoplayBtn.classList.toggle('is-playing', active);
    autoplayBtn.setAttribute('aria-pressed', String(active));
    autoplayIcon.textContent = active ? '❚❚' : '▶';
    autoplayLabel.textContent = active ? 'Pause' : 'Play';

    if (active) {
      const p = getScrollProgress();
      autoPlayElapsed = 0;
      autoPlayStart = p;
      autoPlayEnd = p >= 0.98 ? 0 : 1;
      lastTickTime = performance.now();
    }
  }

  function stopAutoPlayOnUserIntent() {
    if (isAutoPlaying) setAutoPlay(false);
  }

  // Decode off the main thread with createImageBitmap when supported
  async function decodeToBestSurface(img) {
    if (typeof createImageBitmap === 'function') {
      try {
        return await createImageBitmap(img);
      } catch (_) {
        // Fallback to HTMLImageElement if ImageBitmap creation fails
      }
    }
    return img;
  }

  // Preloading Strategy: priority stride so scrubbing feels instant immediately
  function preloadFrames() {
    const loadOrder = [];
    const seen = new Set();

    const enqueue = (i) => {
      if (i >= 0 && i < TOTAL_FRAMES && !seen.has(i)) {
        seen.add(i);
        loadOrder.push(i);
      }
    };

    enqueue(0);
    enqueue(TOTAL_FRAMES - 1);
    for (const step of [8, 4, 2, 1]) {
      for (let i = 0; i < TOTAL_FRAMES; i += step) enqueue(i);
    }

    let preloaderDismissed = false;
    const dismissPreloader = () => {
      if (preloaderDismissed) return;
      preloaderDismissed = true;
      preloader.classList.add('is-hidden');
    };

    loadOrder.forEach((frameIdx) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = FRAME_PATH(frameIdx);

      const finish = (surface) => {
        if (surface) {
          frames[frameIdx] = surface;
          loadedFlags[frameIdx] = true;
          if (frameIdx === 0) {
            computeCoverRect(
              surface.width || surface.naturalWidth || 1280,
              surface.height || surface.naturalHeight || 720
            );
            forceRedraw = true;
            drawBlendedFrame(currentFrame);
          }
        }
        loadedCount++;
        const pct = Math.round((loadedCount / TOTAL_FRAMES) * 100);
        preloaderBar.style.width = `${pct}%`;

        if (loadedCount >= TOTAL_FRAMES) {
          preloaderStatus.textContent = 'Ready';
          setTimeout(dismissPreloader, 180);
        }
      };

      img.addEventListener('load', () => {
        const decodePromise =
          typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
        decodePromise
          .then(() => decodeToBestSurface(img))
          .then((surface) => finish(surface));
      });

      img.addEventListener('error', () => finish(null));
    });

    setTimeout(dismissPreloader, 4500);
  }

  // Main Animation Loop — silky damped scrolling + sub-frame blending
  function tick(now) {
    const dt = Math.min((now - lastTickTime) / 1000, 0.05);
    lastTickTime = now;

    if (isAutoPlaying) {
      const dist = Math.abs(autoPlayEnd - autoPlayStart);
      const duration = Math.max(1.2, AUTO_PLAY_DURATION * dist);
      autoPlayElapsed += dt;
      const t = clamp(autoPlayElapsed / duration, 0, 1);
      const easedP = autoPlayStart + (autoPlayEnd - autoPlayStart) * easeInOutSine(t);

      const stageTop = heroStage.offsetTop;
      const maxScroll = Math.max(1, heroStage.offsetHeight - window.innerHeight);
      window.scrollTo({ top: stageTop + easedP * maxScroll, behavior: 'auto' });

      if (t >= 1) {
        setAutoPlay(false);
      }
    }

    const rawProgress = getScrollProgress();
    targetFrame = rawProgress * (TOTAL_FRAMES - 1);

    if (prefersReducedMotion) {
      currentFrame = targetFrame;
      displayProgress = rawProgress;
    } else {
      // Smooth spring-like exponential damping glides over discrete mouse-wheel notches
      const smoothFactor = 1 - Math.exp(-6.8 * dt);
      const frameDiff = targetFrame - currentFrame;
      currentFrame = Math.abs(frameDiff) < 0.002 ? targetFrame : currentFrame + frameDiff * smoothFactor;
      displayProgress = currentFrame / (TOTAL_FRAMES - 1);
    }

    if (forceRedraw || Math.abs(currentFrame - lastRenderedFrame) > 0.001) {
      drawBlendedFrame(currentFrame);
    }

    if (Math.abs(displayProgress - lastRenderedProgress) > 0.00025) {
      updateChrome(displayProgress);
      lastRenderedProgress = displayProgress;
    } else {
      const pageMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      topProgressFill.style.width = `${(clamp(window.scrollY / pageMax, 0, 1) * 100).toFixed(2)}%`;
      const heroEnd = heroStage.offsetTop + heroStage.offsetHeight - 120;
      header.classList.toggle('is-dark', window.scrollY > heroEnd);
    }

    requestAnimationFrame(tick);
  }

  // Event Bindings
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('wheel', stopAutoPlayOnUserIntent, { passive: true });
  window.addEventListener('touchstart', stopAutoPlayOnUserIntent, { passive: true });

  autoplayBtn.addEventListener('click', () => {
    setAutoPlay(!isAutoPlaying);
  });

  navJumpBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      stopAutoPlayOnUserIntent();
      scrollToProgress(parseFloat(btn.dataset.scrollProgress || '0'));
    });
  });

  railDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      stopAutoPlayOnUserIntent();
      scrollToProgress(parseFloat(dot.dataset.scrollProgress || '0'));
    });
  });

  backToTopBtn.addEventListener('click', () => {
    stopAutoPlayOnUserIntent();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space') {
      e.preventDefault();
      setAutoPlay(!isAutoPlaying);
    } else if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
      stopAutoPlayOnUserIntent();
    }
  });

  // Boot
  resizeCanvas();
  updateChrome(getScrollProgress());
  preloadFrames();
  requestAnimationFrame(tick);
})();
