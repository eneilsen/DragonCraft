// ---------- Dragon keeper portrait ----------
const SKIN_TONES = ['#f6d7c3', '#eac09f', '#d29d74', '#b07850', '#8a5a3a', '#5e3b26'];
const HAIR_COLORS = ['#1b1512', '#3b2416', '#6b4226', '#a8743f', '#d9b36c', '#b8402a', '#e6e2da', '#2b3a6b'];
const HAIR_STYLES = ['Short', 'Long', 'Tied Back', 'Braid', 'Shaved'];
const OUTFITS = [
  { name: 'Ember Leather', hue: 18 }, { name: 'Forest Ranger', hue: 110 }, { name: 'Storm Cloak', hue: 225 },
  { name: 'Royal Crimson', hue: 350 }, { name: 'Shadow Garb', hue: 275 }, { name: 'Desert Sand', hue: 40 },
];
const EYE_COLORS = ['#4a3020', '#2d6a9a', '#3c7a3a', '#7a6a3a', '#5a5a6a'];

const KeeperArt = {
  shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => U.clamp(Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt), 0, 255);
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  },

  draw(ctx, k, x, y, size, t = 0) {
    const F = k.gender === 'female';
    const skin = SKIN_TONES[k.skin] || SKIN_TONES[1];
    const hair = HAIR_COLORS[k.hair] || HAIR_COLORS[1];
    const oh = (OUTFITS[k.outfit] || OUTFITS[0]).hue;
    const sh = (a) => this.shade(skin, a), hs = (a) => this.shade(hair, a);
    ctx.save();
    ctx.translate(x, y); ctx.scale(size / 100, size / 100);
    const breathe = Math.sin(t * 1.5) * 0.4;
    // --- back hair ---
    ctx.fillStyle = hs(-0.15);
    if (k.style === 1) { // long
      ctx.beginPath(); ctx.moveTo(33, 34); ctx.bezierCurveTo(26, 55, 28, 80, 24, 92); ctx.lineTo(76, 92); ctx.bezierCurveTo(72, 80, 74, 55, 67, 34); ctx.closePath(); ctx.fill();
    } else if (k.style === 2) { // tied back
      ctx.beginPath(); ctx.ellipse(66, 40, 5, 9, 0.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(66, 44); ctx.quadraticCurveTo(76, 60, 70, 80); ctx.quadraticCurveTo(66, 62, 62, 48); ctx.fill();
    }
    // --- shoulders / outfit ---
    const sw = F ? 0.9 : 1;
    ctx.save(); ctx.translate(50, 0); ctx.scale(sw, 1); ctx.translate(-50, breathe);
    const og = ctx.createLinearGradient(0, 70, 0, 100);
    og.addColorStop(0, U.hsl(oh, 35, 32)); og.addColorStop(1, U.hsl(oh, 40, 16));
    ctx.fillStyle = og;
    ctx.beginPath(); ctx.moveTo(4, 102); ctx.bezierCurveTo(6, 84, 18, 76, 38, 72); ctx.lineTo(62, 72); ctx.bezierCurveTo(82, 76, 94, 84, 96, 102); ctx.closePath(); ctx.fill();
    // leather chest piece
    ctx.fillStyle = '#4a3020';
    ctx.beginPath(); ctx.moveTo(36, 102); ctx.lineTo(40, 76); ctx.lineTo(60, 76); ctx.lineTo(64, 102); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 0.6;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(41 - i * 0.5, 82 + i * 5); ctx.lineTo(59 + i * 0.5, 82 + i * 5); ctx.stroke(); }
    // strap + buckle
    ctx.fillStyle = '#2c1c12'; ctx.beginPath(); ctx.moveTo(22, 80); ctx.lineTo(28, 77); ctx.lineTo(70, 102); ctx.lineTo(62, 102); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d4a84a'; ctx.fillRect(43, 88, 5, 4);
    // pauldron (dragon-scale)
    for (const [px, dir] of [[18, -1], [82, 1]]) {
      const pg = ctx.createRadialGradient(px - dir * 2, 78, 1, px, 82, 14);
      pg.addColorStop(0, U.hsl(oh, 30, 55)); pg.addColorStop(1, U.hsl(oh, 35, 22));
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(px, 83, 14, 9, dir * 0.35, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(px - 8 + i * 8, 82, 4, 0, Math.PI); ctx.stroke(); }
    }
    // cloak collar
    ctx.fillStyle = U.hsl(oh, 45, 24);
    ctx.beginPath(); ctx.moveTo(30, 74); ctx.quadraticCurveTo(50, 84, 70, 74); ctx.lineTo(66, 70); ctx.quadraticCurveTo(50, 78, 34, 70); ctx.closePath(); ctx.fill();
    ctx.restore();
    // --- neck ---
    const ng = ctx.createLinearGradient(42, 0, 58, 0);
    ng.addColorStop(0, sh(-0.25)); ng.addColorStop(0.5, sh(-0.08)); ng.addColorStop(1, sh(-0.3));
    ctx.fillStyle = ng; ctx.beginPath(); ctx.moveTo(43, 54); ctx.lineTo(57, 54); ctx.lineTo(58, 74); ctx.quadraticCurveTo(50, 77, 42, 74); ctx.closePath(); ctx.fill();
    // --- ears ---
    ctx.fillStyle = sh(-0.12);
    ctx.beginPath(); ctx.ellipse(35.5, 44, 3, 5.5, -0.15, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(64.5, 44, 3, 5.5, 0.15, 0, 7); ctx.fill();
    // --- face ---
    const face = new Path2D();
    const jw = F ? 9 : 11, chin = F ? 63 : 64;
    face.moveTo(50, 22);
    face.bezierCurveTo(60, 22, 65, 29, 65, 39);
    face.bezierCurveTo(65, 48, 63, 53, 50 + jw * 0.8, 58);
    face.quadraticCurveTo(54, chin, 50, chin);
    face.quadraticCurveTo(46, chin, 50 - jw * 0.8, 58);
    face.bezierCurveTo(37, 53, 35, 48, 35, 39);
    face.bezierCurveTo(35, 29, 40, 22, 50, 22);
    const fg = ctx.createRadialGradient(46, 38, 3, 50, 44, 24);
    fg.addColorStop(0, sh(0.12)); fg.addColorStop(0.6, skin); fg.addColorStop(1, sh(-0.3));
    ctx.fillStyle = fg; ctx.fill(face);
    // cheek blush / contour
    ctx.save(); ctx.clip(face);
    ctx.fillStyle = F ? 'rgba(220,90,90,0.16)' : 'rgba(150,70,60,0.08)';
    ctx.beginPath(); ctx.ellipse(41, 50, 4.5, 3, 0, 0, 7); ctx.ellipse(59, 50, 4.5, 3, 0, 0, 7); ctx.fill();
    ctx.restore();
    // --- eyes ---
    const eye = EYE_COLORS[k.eyes || 0];
    for (const ex of [43.5, 56.5]) {
      ctx.fillStyle = '#f4efe8';
      ctx.beginPath(); ctx.moveTo(ex - 4, 43); ctx.quadraticCurveTo(ex, 39.4, ex + 4, 43); ctx.quadraticCurveTo(ex, 45.4, ex - 4, 43); ctx.fill();
      ctx.fillStyle = eye; ctx.beginPath(); ctx.arc(ex, 42.8, 1.9, 0, 7); ctx.fill();
      ctx.fillStyle = '#100a08'; ctx.beginPath(); ctx.arc(ex, 42.8, 0.9, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(ex - 0.7, 42.1, 0.45, 0, 7); ctx.fill();
      ctx.strokeStyle = F ? '#1a1010' : 'rgba(40,20,15,0.8)'; ctx.lineWidth = F ? 0.9 : 0.6;
      ctx.beginPath(); ctx.moveTo(ex - 4.2, 43); ctx.quadraticCurveTo(ex, 39.2, ex + 4.2, 42.6); ctx.stroke();
      if (F) { ctx.beginPath(); ctx.moveTo(ex + (ex < 50 ? -4 : 4), 42.6); ctx.lineTo(ex + (ex < 50 ? -5.2 : 5.2), 41.6); ctx.stroke(); }
    }
    // brows
    ctx.strokeStyle = hs(-0.1); ctx.lineWidth = F ? 1.0 : 1.7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(39.5, 38.5); ctx.quadraticCurveTo(43, 36.6, 47.5, 38); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(52.5, 38); ctx.quadraticCurveTo(57, 36.6, 60.5, 38.5); ctx.stroke();
    // nose
    ctx.strokeStyle = sh(-0.35); ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(49.5, 43); ctx.quadraticCurveTo(48.5, 49, 47.4, 50.2); ctx.quadraticCurveTo(50, 51.6, 52.6, 50.2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(50.4, 47, 0.8, 3, 0, 0, 7); ctx.fill();
    // mouth
    ctx.fillStyle = F ? '#b85a5a' : sh(-0.3);
    ctx.beginPath(); ctx.moveTo(45.5, 55); ctx.quadraticCurveTo(50, 53.6, 54.5, 55); ctx.quadraticCurveTo(50, F ? 57.6 : 56.4, 45.5, 55); ctx.fill();
    ctx.strokeStyle = 'rgba(60,20,20,0.6)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(45.5, 55); ctx.quadraticCurveTo(50, 55.6, 54.5, 55); ctx.stroke();
    // beard
    if (!F && k.beard) {
      ctx.fillStyle = hs(-0.05);
      ctx.beginPath();
      ctx.moveTo(36, 46); ctx.bezierCurveTo(37, 56, 42, 63, 50, 67); ctx.bezierCurveTo(58, 63, 63, 56, 64, 46);
      ctx.bezierCurveTo(62, 52, 58, 53, 55, 53.5); ctx.quadraticCurveTo(50, 52, 45, 53.5); ctx.bezierCurveTo(42, 53, 38, 52, 36, 46);
      ctx.moveTo(45, 56.8); ctx.quadraticCurveTo(50, 59, 55, 56.8); ctx.quadraticCurveTo(50, 58, 45, 56.8);
      ctx.fill('evenodd');
    }
    // scar (keeper of dragons!)
    if (k.scar) { ctx.strokeStyle = 'rgba(150,60,50,0.55)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(58, 37); ctx.lineTo(61, 47); ctx.stroke(); }
    // --- front hair ---
    const hg = ctx.createLinearGradient(0, 18, 0, 45);
    hg.addColorStop(0, hs(0.15)); hg.addColorStop(1, hs(-0.15));
    ctx.fillStyle = hg;
    if (k.style === 4) { // shaved
      ctx.globalAlpha = 0.55;
      ctx.beginPath(); ctx.moveTo(35, 38); ctx.bezierCurveTo(34, 24, 42, 19.5, 50, 19.5); ctx.bezierCurveTo(58, 19.5, 66, 24, 65, 38); ctx.bezierCurveTo(60, 28, 40, 28, 35, 38); ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.beginPath();
      ctx.moveTo(34, 42);
      ctx.bezierCurveTo(31, 24, 40, 16.5, 50, 16.5);
      ctx.bezierCurveTo(61, 16.5, 69, 24, 66, 42);
      if (k.style === 0) { ctx.bezierCurveTo(64, 32, 60, 28, 55, 27); ctx.quadraticCurveTo(50, 31, 44, 28); ctx.bezierCurveTo(40, 29, 36, 33, 34, 42); }
      else { ctx.bezierCurveTo(63, 30, 56, 26, 49, 26.5); ctx.bezierCurveTo(42, 27, 36, 31, 34, 42); }
      ctx.fill();
      // strands
      ctx.strokeStyle = hs(0.25); ctx.lineWidth = 0.4; ctx.globalAlpha = 0.6;
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(38 + i * 4, 19 + Math.abs(3 - i)); ctx.quadraticCurveTo(40 + i * 3.6, 24, 37 + i * 4.2, 29); ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (k.style === 1) { // long side locks
        ctx.fillStyle = hs(-0.05);
        ctx.beginPath(); ctx.moveTo(34, 36); ctx.bezierCurveTo(31, 52, 33, 66, 30, 80); ctx.lineTo(37, 78); ctx.bezierCurveTo(37, 62, 35, 50, 37, 38); ctx.fill();
        ctx.beginPath(); ctx.moveTo(66, 36); ctx.bezierCurveTo(69, 52, 67, 66, 70, 80); ctx.lineTo(63, 78); ctx.bezierCurveTo(63, 62, 65, 50, 63, 38); ctx.fill();
      }
      if (k.style === 3) { // braid
        ctx.fillStyle = hs(-0.05);
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(34 - i * 0.4, 48 + i * 6, 3.4, 4, (i % 2 ? 0.4 : -0.4), 0, 7); ctx.fill(); }
        ctx.fillStyle = '#c99a3c'; ctx.fillRect(30.5, 82, 6, 2.5);
      }
    }
    ctx.restore();
  },
};
