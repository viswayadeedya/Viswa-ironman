// ─────────────────────────────────────────────
// CANVAS REVEAL
// ─────────────────────────────────────────────

function createReveal(canvasId, topSrc, bottomSrc) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const W = 500, H = 600;
  canvas.width  = W;
  canvas.height = H;

  const off    = document.createElement('canvas');
  off.width    = W;
  off.height   = H;
  const offCtx = off.getContext('2d');

  const RADIUS   = 130;
  const LERP     = 0.12;
  const FADE_MS  = 1000;

  let imgTop = null, imgBottom = null, ready = false;
  let isOver = false, fadeAlpha = 1, fadeStart = null;

  const mouse  = { x: W / 2, y: H / 2 };
  const lerped = { x: W / 2, y: H / 2 };

  function loadImg(src) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload  = () => res(img);
      img.onerror = rej;
      img.src     = src;
    });
  }

  function cover(c, img, w, h) {
    const ir = img.naturalWidth / img.naturalHeight;
    const cr = w / h;
    let sw, sh, sx, sy;
    if (cr > ir) {
      sw = img.naturalWidth;  sh = sw / cr;
      sx = 0;                 sy = (img.naturalHeight - sh) / 2;
    } else {
      sh = img.naturalHeight; sw = sh * cr;
      sx = (img.naturalWidth - sw) / 2; sy = 0;
    }
    c.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  }

  function makeGradient(x, y, r) {
    const g = offCtx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0,    'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.9)');
    g.addColorStop(1,    'rgba(0,0,0,0)');
    return g;
  }

  function render(ts) {
    requestAnimationFrame(render);
    if (!ready) return;

    lerped.x += (mouse.x - lerped.x) * LERP;
    lerped.y += (mouse.y - lerped.y) * LERP;

    if (isOver) {
      fadeAlpha = 0;
      fadeStart = null;
    } else if (fadeAlpha < 1) {
      if (!fadeStart) fadeStart = ts;
      fadeAlpha = Math.min((ts - fadeStart) / FADE_MS, 1);
    }

    ctx.clearRect(0, 0, W, H);
    cover(ctx, imgBottom, W, H);

    offCtx.clearRect(0, 0, W, H);
    cover(offCtx, imgTop, W, H);

    if (fadeAlpha < 1) {
      const r = RADIUS * (1 - fadeAlpha);
      offCtx.save();
      offCtx.globalCompositeOperation = 'destination-out';
      offCtx.fillStyle = makeGradient(lerped.x, lerped.y, r);
      offCtx.fillRect(0, 0, W, H);
      offCtx.restore();
    }

    ctx.drawImage(off, 0, 0);
  }

  requestAnimationFrame(render);

  Promise.all([loadImg(topSrc), loadImg(bottomSrc)]).then(([top, bottom]) => {
    imgTop    = top;
    imgBottom = bottom;
    ready     = true;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (W / rect.width);
    mouse.y = (e.clientY - rect.top)  * (H / rect.height);
    isOver  = true;
  });

  canvas.addEventListener('mouseleave', () => { isOver = false; });
}

// ─────────────────────────────────────────────
// TEXT SCRAMBLE — returns cancel fn
// ─────────────────────────────────────────────

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!<>/';

function scramble(el, finalText, duration = 680) {
  el.style.opacity = '1';
  const total = Math.round(duration / 16);
  let frame   = 0;

  const tick = setInterval(() => {
    const locked = Math.floor((frame / total) * finalText.length);
    let out = '';
    for (let i = 0; i < finalText.length; i++) {
      if (i < locked || finalText[i] === ' ') out += finalText[i];
      else out += CHARS[Math.floor(Math.random() * CHARS.length)];
    }
    el.textContent = out;
    if (++frame > total) {
      el.textContent = finalText;
      clearInterval(tick);
    }
  }, 16);

  return () => clearInterval(tick);
}

// ─────────────────────────────────────────────
// WORD REVEAL
// ─────────────────────────────────────────────

function prepareWords(el) {
  const lines = el.innerHTML.split(/<br\s*\/?>/i);
  el.innerHTML = lines.map((line, li) => {
    const words   = line.trim().split(/\s+/).filter(Boolean);
    const wrapped = words.map(
      w => `<span class="word-outer"><span class="word-inner">${w}</span></span>`
    ).join(' ');
    return li < lines.length - 1 ? wrapped + '<br>' : wrapped;
  }).join('');
}

function revealWords(el, startDelay = 0) {
  el.querySelectorAll('.word-inner').forEach((span, i) => {
    setTimeout(() => span.classList.add('up'), startDelay + i * 85);
  });
}

function hideWords(el) {
  el.querySelectorAll('.word-inner').forEach(span => span.classList.remove('up'));
}

// ─────────────────────────────────────────────
// TIMER MANAGEMENT — prevents overlapping anim
// ─────────────────────────────────────────────

const _timers  = { s1: [], s2: [], s3: [] };
const _cancels = { s1: null, s2: null, s3: null };

function sched(id, fn, delay) {
  _timers[id].push(setTimeout(fn, delay));
}

function flush(id) {
  _timers[id].forEach(clearTimeout);
  _timers[id] = [];
  if (_cancels[id]) { _cancels[id](); _cancels[id] = null; }
}

// ─────────────────────────────────────────────
// BIDIRECTIONAL SECTION ANIMATIONS
// ─────────────────────────────────────────────

const IN_CFG = {
  s1: { tagDelay: 100, wordsDelay: 420, fadeBase: 800, fadeStep: 200 },
  s2: { tagDelay:  80, wordsDelay: 320, fadeBase: 560, fadeStep: 160 },
  s3: { tagDelay:   0, wordsDelay: 150, fadeBase: 460, fadeStep: 180 },
};

const FADE_SEL = {
  s1: '.s1-sub, .s1-hint',
  s2: '.s2-el',
  s3: '.s3-el',
};

function animIn(id) {
  flush(id);
  const sec = document.getElementById(id);
  if (!sec) return;
  const cfg = IN_CFG[id];

  // Tag scramble
  const tag = sec.querySelector('[data-scramble]');
  if (tag) {
    sched(id, () => {
      _cancels[id] = scramble(tag, decodeEntities(tag.dataset.text));
    }, cfg.tagDelay);
  }

  // Heading words slide up
  const heading = sec.querySelector('[data-reveal]');
  if (heading) sched(id, () => revealWords(heading), cfg.wordsDelay);

  // s2: right col slides in from right
  sec.querySelector('.slide-right')?.classList.add('visible');

  // Canvas scale in
  const wrap = sec.querySelector('.canvas-wrap');
  if (wrap) sched(id, () => wrap.classList.add('in'), 200);

  // Staggered fade elements
  sec.querySelectorAll(FADE_SEL[id] || '').forEach((el, i) => {
    sched(id, () => el.classList.add('visible'), cfg.fadeBase + i * cfg.fadeStep);
  });

  // s3: buttons fade in
  if (id === 's3') {
    sched(id, () => document.getElementById('btn-group')?.classList.add('in'), 420);
  }
}

function animOut(id) {
  flush(id);
  const sec = document.getElementById(id);
  if (!sec) return;

  // Tag: kill scramble if running, hide immediately
  const tag = sec.querySelector('[data-scramble]');
  if (tag) tag.style.opacity = '0';

  // Words slide back down
  const heading = sec.querySelector('[data-reveal]');
  if (heading) hideWords(heading);

  // s2 right col slides back right
  sec.querySelector('.slide-right')?.classList.remove('visible');

  // Canvas scale out
  sec.querySelector('.canvas-wrap')?.classList.remove('in');

  // Fade elements reset
  sec.querySelectorAll('.s1-sub, .s1-hint, .s2-el, .s3-el').forEach(el => {
    el.classList.remove('visible');
  });

  // s3: buttons hide
  if (id === 's3') {
    document.getElementById('btn-group')?.classList.remove('in');
  }
}

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function decodeEntities(str) {
  const el = document.createElement('textarea');
  el.innerHTML = str;
  return el.value;
}

// ─────────────────────────────────────────────
// NAVBAR — hide on scroll down, show on up
// ─────────────────────────────────────────────

function initNavbar() {
  const nav = document.getElementById('navbar');
  let lastY = 0;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (y > lastY && y > 60) nav.classList.add('nav-hidden');
    else                      nav.classList.remove('nav-hidden');
    lastY = y;
  }, { passive: true });
}

// ─────────────────────────────────────────────
// SCROLL INDICATOR
// ─────────────────────────────────────────────

function initScrollIndicator() {
  const el = document.getElementById('scroll-indicator');
  window.addEventListener('scroll', () => {
    if (window.scrollY > window.innerHeight * 0.35) el.classList.add('gone');
    else el.classList.remove('gone');
  }, { passive: true });
}

// ─────────────────────────────────────────────
// MAGNETIC BUTTONS
// ─────────────────────────────────────────────

function initMagnetic() {
  document.querySelectorAll('.magnetic').forEach(btn => {
    btn.addEventListener('mousemove', (e) => {
      const r  = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width  / 2)) * 0.28;
      const dy = (e.clientY - (r.top  + r.height / 2)) * 0.28;
      btn.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    btn.addEventListener('mouseleave', () => {
      btn.style.transform = '';
    });
  });
}

// ─────────────────────────────────────────────
// OBSERVER — bidirectional, all 3 sections
// ─────────────────────────────────────────────

function initObserver() {
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) animIn(target.id);
      else                animOut(target.id);
    });
  }, { threshold: 0.35 });

  ['s1', 's2', 's3'].forEach(id => {
    const el = document.getElementById(id);
    if (el) obs.observe(el);
  });
}

// ─────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  createReveal('canvas-1', '/ironman.png',  '/viswa.png');
  createReveal('canvas-2', '/viswa.png',    '/ironman2.png');

  document.querySelectorAll('[data-reveal]').forEach(prepareWords);

  // Observer handles all sections including s1 on initial load
  initObserver();
  initNavbar();
  initScrollIndicator();
  initMagnetic();
});
