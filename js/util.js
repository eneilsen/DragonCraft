// ---------- Shared helpers ----------
const U = {
  clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  smooth: (t) => t * t * (3 - 2 * t),
  rand: (a, b) => a + Math.random() * (b - a),
  randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  chance: (p) => Math.random() < p,
  gauss() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  },
  hsl: (h, s, l, a = 1) => `hsla(${h.toFixed(1)},${U.clamp(s, 0, 100).toFixed(1)}%,${U.clamp(l, 0, 100).toFixed(1)}%,${a})`,
  hslArr: (c, dl = 0, a = 1, ds = 0) => U.hsl(c[0], c[1] + ds, c[2] + dl, a),
  hueLerp(a, b, t) {
    const d = ((b - a + 540) % 360) - 180;
    return (a + d * t + 360) % 360;
  },
  uid: () => Math.random().toString(36).slice(2, 10),
  fmt(n) {
    n = Math.floor(n);
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
    if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k';
    return n.toLocaleString();
  },
  fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    if (sec < 60) return sec + 's';
    const m = Math.floor(sec / 60), s = sec % 60;
    if (m < 60) return m + 'm ' + (s ? s + 's' : '');
    const h = Math.floor(m / 60);
    return h + 'h ' + (m % 60) + 'm';
  },
  // deterministic RNG (mulberry32)
  seeded(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  },
  hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  },
  esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  // HiDPI canvas setup; returns ctx scaled to CSS pixels
  fitCanvas(cv, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = w || cv.clientWidth; h = h || cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  },
};

const NAME_A = ['Ar', 'Vor', 'Kal', 'Zy', 'Thra', 'Ser', 'Mal', 'Dra', 'Ny', 'Ish', 'Eld', 'Rha', 'Gor', 'Fen', 'Sky', 'Ash', 'Vex', 'Lum', 'Nox', 'Ty', 'Bal', 'Cin', 'Quel', 'Mor', 'Sol', 'Hel', 'Kor', 'Ven', 'Az', 'Ul'];
const NAME_B = ['ax', 'ion', 'ith', 'ra', 'gon', 'rek', 'yss', 'os', 'ar', 'ul', 'yn', 'ix', 'ara', 'oth', 'is', 'eth', 'kar', 'umbra', 'ira', 'agar', 'zael', 'drin', 'vyr'];
function randomDragonName() { return U.pick(NAME_A) + U.pick(NAME_B); }

// ---------- Gold coin icon (the 🪙 emoji renders silver on macOS) ----------
const COIN = (() => {
  const star = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.7 : 6.4;
    star.push((16 + Math.cos(a) * r).toFixed(2) + ',' + (16.4 + Math.sin(a) * r).toFixed(2));
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<defs>
<radialGradient id="g" cx="0.36" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff6c2"/><stop offset="0.28" stop-color="#ffd84d"/><stop offset="0.65" stop-color="#e9a817"/><stop offset="1" stop-color="#a8680a"/></radialGradient>
<linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe57a"/><stop offset="1" stop-color="#d18f10"/></linearGradient>
</defs>
<circle cx="16" cy="17" r="14.5" fill="#6b3f04" opacity="0.45"/>
<circle cx="16" cy="16" r="14.5" fill="url(#g)" stroke="#7a4805" stroke-width="1.2"/>
<circle cx="16" cy="16" r="10.6" fill="url(#f)" stroke="#a96d0b" stroke-width="1.1"/>
<polygon points="${star.join(' ')}" fill="#fff0a0" stroke="#9c6308" stroke-width="0.9" stroke-linejoin="round"/>
<path d="M6.5 11.5 A11 11 0 0 1 13 5.6" fill="none" stroke="#fffbe0" stroke-width="1.6" stroke-linecap="round" opacity="0.85"/>
</svg>`;
  const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  document.documentElement.style.setProperty('--coin', `url("${uri}")`);
  const img = new Image(); img.src = uri;
  return { html: '<i class="coin"></i>', img };
})();
