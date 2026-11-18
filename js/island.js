// ---------- Isometric island view ----------
const Island = (() => {
  const TW = 64, TH = 32, CLIFF = 26;
  let cv, ctx, W = 0, H = 0, dpr = 1;
  const cam = { x: 0, y: 330, z: 1.15 };
  const st = { mode: 'view', buildType: null, moving: null, hover: null, drag: null };
  const walkers = new Map();
  const floaters = [];
  const sparks = [];
  let ground = null, groundKey = '';

  const P = (gx, gy, z = 0) => ({ x: (gx - gy) * TW / 2, y: (gx + gy) * TH / 2 - z });
  function poly(c, pts, fill, stroke, lw = 1) {
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  }
  function box(c, x, y, w, d, z, h, top, left, right, stroke = 'rgba(0,0,0,0.35)') {
    poly(c, [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], left, stroke, 0.6);
    poly(c, [P(x + w, y + d, z), P(x + w, y, z), P(x + w, y, z + h), P(x + w, y + d, z + h)], right, stroke, 0.6);
    poly(c, [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], top, stroke, 0.6);
  }
  function roofX(c, x, y, w, d, z, rh, front, back, gable) {
    poly(c, [P(x, y, z), P(x + w, y, z), P(x + w, y + d / 2, z + rh), P(x, y + d / 2, z + rh)], back, 'rgba(0,0,0,0.4)', 0.6);
    poly(c, [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d / 2, z + rh)], gable, 'rgba(0,0,0,0.4)', 0.6);
    poly(c, [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d / 2, z + rh), P(x, y + d / 2, z + rh)], front, 'rgba(0,0,0,0.4)', 0.6);
  }
  function roofY(c, x, y, w, d, z, rh, front, back, gable) {
    poly(c, [P(x, y, z), P(x, y + d, z), P(x + w / 2, y + d, z + rh), P(x + w / 2, y, z + rh)], back, 'rgba(0,0,0,0.4)', 0.6);
    poly(c, [P(x, y + d, z), P(x + w, y + d, z), P(x + w / 2, y + d, z + rh)], gable, 'rgba(0,0,0,0.4)', 0.6);
    poly(c, [P(x + w, y, z), P(x + w, y + d, z), P(x + w / 2, y + d, z + rh), P(x + w / 2, y, z + rh)], front, 'rgba(0,0,0,0.4)', 0.6);
  }
  const faceL = (x, y, d, u0, u1, v0, v1) => [P(x + u0, y + d, v0), P(x + u1, y + d, v0), P(x + u1, y + d, v1), P(x + u0, y + d, v1)];
  const faceR = (x, y, w, u0, u1, v0, v1) => [P(x + w, y + u0, v0), P(x + w, y + u1, v0), P(x + w, y + u1, v1), P(x + w, y + u0, v1)];
  function cyl(c, cx, cy, r, z, h, side, top) {
    const p = P(cx, cy, z), rx = r * TW / 2 * 1.0, ry = r * TH / 2 * 1.0;
    const g = c.createLinearGradient(p.x - rx, 0, p.x + rx, 0);
    g.addColorStop(0, side[0]); g.addColorStop(0.45, side[1]); g.addColorStop(1, side[2]);
    c.fillStyle = g;
    c.beginPath(); c.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI); c.lineTo(p.x - rx, p.y - h); c.ellipse(p.x, p.y - h, rx, ry, 0, Math.PI, 0, true); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.6; c.stroke();
    c.fillStyle = top; c.beginPath(); c.ellipse(p.x, p.y - h, rx, ry, 0, 0, 7); c.fill(); c.stroke();
  }
  function cone(c, cx, cy, r, z, h, col) {
    const p = P(cx, cy, z), rx = r * TW / 2, ry = r * TH / 2;
    const g = c.createLinearGradient(p.x - rx, 0, p.x + rx, 0);
    g.addColorStop(0, col[0]); g.addColorStop(0.4, col[1]); g.addColorStop(1, col[2]);
    c.fillStyle = g; c.beginPath(); c.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI); c.lineTo(p.x, p.y - h); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.6; c.stroke();
  }
  function glow(c, x, y, r, col, a = 1) {
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.restore();
  }
  function flame(c, x, y, s, t) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const f = Math.sin(t * 12 + i * 2) * 1.5;
      const g = c.createRadialGradient(x, y - s * 0.6, 0, x, y - s * 0.5, s);
      g.addColorStop(0, 'rgba(255,240,170,0.9)'); g.addColorStop(0.5, 'rgba(255,140,30,0.6)'); g.addColorStop(1, 'rgba(200,40,0,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(x - s * 0.5, y); c.quadraticCurveTo(x - s * 0.4 + f, y - s * 1.2, x + f, y - s * 1.7 - i * 2); c.quadraticCurveTo(x + s * 0.4 + f, y - s * 1.2, x + s * 0.5, y); c.fill();
    }
    c.restore();
  }

  // ---------- nature objects ----------
  function drawTree(c, x, y, kind, v) {
    const p = P(x + 0.5, y + 0.5);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(p.x, p.y, 16, 7, 0, 0, 7); c.fill();
    if (kind === 'pine') {
      c.fillStyle = '#5a3b22'; c.fillRect(p.x - 2.5, p.y - 14, 5, 14);
      for (let i = 0; i < 3; i++) {
        const yy = p.y - 12 - i * 13, w = 17 - i * 4;
        const g = c.createLinearGradient(p.x - w, 0, p.x + w, 0);
        g.addColorStop(0, '#3f7a3c'); g.addColorStop(0.5, '#2c5e30'); g.addColorStop(1, '#1d4224');
        c.fillStyle = g; c.beginPath(); c.moveTo(p.x - w, yy); c.lineTo(p.x, yy - 22); c.lineTo(p.x + w, yy); c.closePath(); c.fill();
      }
      return;
    }
    c.fillStyle = '#5e3d22'; c.beginPath(); c.moveTo(p.x - 3, p.y); c.lineTo(p.x - 2, p.y - 18); c.lineTo(p.x + 2, p.y - 18); c.lineTo(p.x + 3, p.y); c.fill();
    const hue = 95 + v * 30;
    const blobs = [[0, -30, 15], [-9, -24, 11], [9, -23, 11], [0, -40, 10], [-5, -35, 9], [6, -34, 9]];
    for (const [dx, dy, r] of blobs) {
      const g = c.createRadialGradient(p.x + dx - r * 0.4, p.y + dy - r * 0.4, 1, p.x + dx, p.y + dy, r);
      g.addColorStop(0, U.hsl(hue, 45, 48)); g.addColorStop(1, U.hsl(hue, 50, 24));
      c.fillStyle = g; c.beginPath(); c.arc(p.x + dx, p.y + dy, r, 0, 7); c.fill();
    }
  }
  function drawRock(c, x, y, v) {
    const p = P(x + 0.5, y + 0.5);
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(p.x, p.y + 1, 17, 7, 0, 0, 7); c.fill();
    const g = c.createLinearGradient(p.x - 14, p.y - 18, p.x + 12, p.y);
    g.addColorStop(0, '#b4b0a6'); g.addColorStop(1, '#5d5a55');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(p.x - 15, p.y); c.lineTo(p.x - 12, p.y - 10); c.lineTo(p.x - 4, p.y - 17 - v * 4); c.lineTo(p.x + 7, p.y - 14); c.lineTo(p.x + 14, p.y - 4); c.lineTo(p.x + 10, p.y + 3); c.lineTo(p.x - 8, p.y + 4); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 0.7; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.moveTo(p.x - 11, p.y - 9); c.lineTo(p.x - 4, p.y - 16 - v * 4); c.lineTo(p.x + 6, p.y - 13); c.stroke();
  }

  // ---------- buildings ----------
  const STONE = ['#a39f94', '#857f75', '#625d56'];
  const WOOD = ['#9a6a3a', '#7d5230', '#5a3a20'];
  function drawBuilding(c, b, t, ghost) {
    const x = b.x, y = b.y, L = b.level || 1;
    switch (b.type) {
      case 'lodge': {
        box(c, x + 0.15, y + 0.15, 1.7, 1.7, 0, 8, STONE[0], STONE[1], STONE[2]);
        box(c, x + 0.25, y + 0.3, 1.5, 1.4, 8, 26, '#e8d9b8', '#d8c49c', '#b59f78');
        // timber frame
        c.strokeStyle = '#5a3a20'; c.lineWidth = 1.6;
        for (const u of [0.25, 0.75, 1.25, 1.75]) { const a = P(x + u, y + 1.7, 8), b2 = P(x + u, y + 1.7, 34); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b2.x, b2.y); c.stroke(); }
        for (const u of [0.3, 1.0, 1.7]) { const a = P(x + 1.75, y + u, 8), b2 = P(x + 1.75, y + u, 34); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b2.x, b2.y); c.stroke(); }
        poly(c, faceL(x, y, 1.7, 0.85, 1.15, 8, 26), '#4a2c16', 'rgba(0,0,0,0.5)');
        const lit = 'rgba(255,200,100,' + (0.75 + Math.sin(t * 2) * 0.1) + ')';
        poly(c, faceL(x, y, 1.7, 0.4, 0.6, 16, 26), lit); poly(c, faceL(x, y, 1.7, 1.35, 1.55, 16, 26), lit);
        poly(c, faceR(x, y, 1.75, 0.55, 0.8, 16, 26), lit); poly(c, faceR(x, y, 1.75, 1.15, 1.4, 16, 26), lit);
        // chimney
        box(c, x + 0.5, y + 0.45, 0.25, 0.25, 34, 30, STONE[0], STONE[1], STONE[2]);
        roofX(c, x + 0.1, y + 0.15, 1.8, 1.7, 34, 30, '#8f3a26', '#6a2a1c', '#c9a77a');
        if (L > 1) { const f = P(x + 1.9, y + 1, 64); c.fillStyle = '#6a2a1c'; c.fillRect(f.x - 1, f.y - 22, 2, 22); c.fillStyle = '#d4a84a'; c.beginPath(); c.moveTo(f.x + 1, f.y - 22); c.lineTo(f.x + 15 + Math.sin(t * 3) * 2, f.y - 18); c.lineTo(f.x + 1, f.y - 13); c.fill(); }
        smoke(P(x + 0.62, y + 0.57, 66), t);
        break;
      }
      case 'farm': {
        poly(c, [P(x + 0.05, y + 0.05, 1), P(x + 1.95, y + 0.05, 1), P(x + 1.95, y + 1.95, 1), P(x + 0.05, y + 1.95, 1)], '#7fae4e');
        // fence
        c.strokeStyle = '#6b4a2a'; c.lineWidth = 1.4;
        const corners = [[0.05, 0.05], [1.95, 0.05], [1.95, 1.95], [0.05, 1.95], [0.05, 0.05]];
        for (const zz of [4, 8]) { c.beginPath(); corners.forEach(([u, v], i) => { const p = P(x + u, y + v, zz); i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); }); c.stroke(); }
        for (let i = 0; i <= 8; i++) for (const [u, v] of [[0.05 + i * 0.2375, 1.95], [1.95, 0.05 + i * 0.2375]]) { const a = P(x + u, y + v, 0), b2 = P(x + u, y + v, 10); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b2.x, b2.y); c.stroke(); }
        box(c, x + 0.15, y + 0.15, 0.8, 0.7, 0, 16, '#b04030', '#9a3426', '#7a281c');
        poly(c, faceL(x + 0.15, y + 0.15, 0.7, 0.3, 0.55, 0, 11), '#f0e6d0');
        roofX(c, x + 0.1, y + 0.1, 0.9, 0.8, 16, 12, '#6b4a3a', '#4a3226', '#9a3426');
        cyl(c, x + 1.55, y + 0.45, 0.22, 0, 12, ['#e0c060', '#c9a040', '#9a7a28'], '#e8cc70');
        // sheep
        for (let i = 0; i < 2 + Math.min(4, L); i++) {
          const ph = t * 0.25 + i * 2.1;
          const sx = x + 1.0 + Math.sin(ph) * 0.55 + (i % 2) * 0.2, sy = y + 1.2 + Math.cos(ph * 0.8 + i) * 0.45;
          const p = P(sx, sy, 0);
          c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.ellipse(p.x, p.y + 1, 6, 2.5, 0, 0, 7); c.fill();
          c.fillStyle = '#f4f1ea'; c.beginPath(); c.ellipse(p.x, p.y - 5, 6, 4.5, 0, 0, 7); c.fill();
          c.fillStyle = '#2a2420'; c.beginPath(); c.arc(p.x + (Math.cos(ph) > 0 ? 5 : -5), p.y - 6, 2.2, 0, 7); c.fill();
        }
        break;
      }
      case 'lumber': {
        poly(c, [P(x + 0.1, y + 0.1, 1), P(x + 1.9, y + 0.1, 1), P(x + 1.9, y + 1.9, 1), P(x + 0.1, y + 1.9, 1)], '#8a7650');
        box(c, x + 0.15, y + 0.15, 0.9, 0.8, 0, 18, WOOD[0], WOOD[1], WOOD[2]);
        roofX(c, x + 0.1, y + 0.1, 1.0, 0.9, 18, 12, '#4d6a3a', '#3a5028', WOOD[1]);
        for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) {
          const p = P(x + 1.2 + i * 0.22 + r * 0.11, y + 1.4, 5 + r * 8);
          c.fillStyle = '#7a5030'; c.fillRect(p.x - 20, p.y - 4, 20, 8);
          c.fillStyle = '#d9b682'; c.beginPath(); c.ellipse(p.x, p.y, 3.5, 4.5, 0, 0, 7); c.fill(); c.strokeStyle = '#8a6438'; c.stroke();
        }
        const sp = P(x + 0.6, y + 1.45); cyl(c, x + 0.6, y + 1.45, 0.15, 0, 6, ['#7a5030', '#9a6a3a', '#5a3a20'], '#d9b682');
        c.strokeStyle = '#555'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(sp.x, sp.y - 8); c.lineTo(sp.x + 8, sp.y - 18); c.stroke();
        c.fillStyle = '#bbb'; c.fillRect(sp.x + 6, sp.y - 21, 5, 4);
        break;
      }
      case 'quarry': {
        poly(c, [P(x + 0.1, y + 0.1, 0), P(x + 1.9, y + 0.1, 0), P(x + 1.9, y + 1.9, 0), P(x + 0.1, y + 1.9, 0)], '#8d8779');
        poly(c, [P(x + 0.35, y + 0.35, 0), P(x + 1.65, y + 0.35, 0), P(x + 1.65, y + 1.65, 0), P(x + 0.35, y + 1.65, 0)], '#5e5950');
        poly(c, [P(x + 0.6, y + 0.6, -8), P(x + 1.4, y + 0.6, -8), P(x + 1.4, y + 1.4, -8), P(x + 0.6, y + 1.4, -8)], '#47433c');
        for (const [u, v, h] of [[0.15, 1.5, 8], [0.4, 1.6, 6], [1.55, 0.2, 10], [1.6, 0.5, 6]]) box(c, x + u, y + v, 0.25, 0.25, 0, h, '#c8c3b8', '#a5a095', '#7c776d');
        // crane
        const a = P(x + 1.7, y + 1.7, 0), b2 = P(x + 1.7, y + 1.7, 40), e = P(x + 1.0, y + 1.0, 36);
        c.strokeStyle = WOOD[1]; c.lineWidth = 2.2; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b2.x, b2.y); c.lineTo(e.x, e.y); c.stroke();
        c.strokeStyle = '#333'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.x, e.y + 22 + Math.sin(t) * 4); c.stroke();
        c.fillStyle = '#b8b2a6'; c.fillRect(e.x - 4, e.y + 22 + Math.sin(t) * 4, 8, 6);
        break;
      }
      case 'goldmine': {
        const m = [P(x + 0.05, y + 1.95), P(x + 0.1, y + 0.6, 30), P(x + 0.7, y + 0.2, 44), P(x + 1.5, y + 0.1, 30), P(x + 1.95, y + 0.5, 10), P(x + 1.95, y + 1.95)];
        const g = c.createLinearGradient(m[0].x, m[2].y, m[5].x, m[5].y);
        g.addColorStop(0, '#9a8a70'); g.addColorStop(1, '#5e5040');
        poly(c, [P(x + 0.05, y + 0.05), P(x + 1.95, y + 0.05), ...m.slice().reverse()], null);
        poly(c, m, g, 'rgba(0,0,0,0.4)');
        poly(c, [P(x + 0.05, y + 1.95), P(x + 1.95, y + 1.95), P(x + 1.95, y + 0.5, 10), P(x + 0.9, y + 1.0, 22)], '#7a6a52', 'rgba(0,0,0,0.3)');
        // entrance
        poly(c, faceL(x, y + 0.2, 1.4, 0.55, 1.15, 0, 18), '#1a120a');
        c.strokeStyle = WOOD[0]; c.lineWidth = 3;
        const e1 = P(x + 0.55, y + 1.6, 0), e2 = P(x + 0.55, y + 1.6, 20), e3 = P(x + 1.15, y + 1.6, 20), e4 = P(x + 1.15, y + 1.6, 0);
        c.beginPath(); c.moveTo(e1.x, e1.y); c.lineTo(e2.x, e2.y); c.lineTo(e3.x, e3.y); c.lineTo(e4.x, e4.y); c.stroke();
        // cart
        const cp = P(x + 1.45, y + 1.75, 0);
        c.fillStyle = '#4a4a50'; c.fillRect(cp.x - 9, cp.y - 10, 18, 8);
        c.fillStyle = '#ffd24a'; c.beginPath(); c.arc(cp.x - 4, cp.y - 11, 3, 0, 7); c.arc(cp.x + 2, cp.y - 12, 3.5, 0, 7); c.arc(cp.x + 6, cp.y - 10, 2.5, 0, 7); c.fill();
        glow(c, cp.x, cp.y - 11, 14, 'rgba(255,210,80,0.5)', 0.6 + Math.sin(t * 3) * 0.2);
        c.fillStyle = '#222'; c.beginPath(); c.arc(cp.x - 5, cp.y - 1, 2.4, 0, 7); c.arc(cp.x + 5, cp.y - 1, 2.4, 0, 7); c.fill();
        break;
      }
      case 'crystal': {
        poly(c, [P(x + 0.1, y + 0.1, 0), P(x + 1.9, y + 0.1, 0), P(x + 1.9, y + 1.9, 0), P(x + 0.1, y + 1.9, 0)], '#4c4658');
        const cr = [[0.6, 0.6, 46, 0.18, 280], [1.1, 0.5, 34, 0.15, 200], [0.5, 1.2, 30, 0.14, 300], [1.3, 1.2, 40, 0.17, 260], [1.0, 1.0, 58, 0.2, 230], [1.55, 0.8, 22, 0.1, 190]];
        for (const [u, v, h, r, hue] of cr) {
          const b0 = P(x + u, y + v), tp = P(x + u, y + v, h);
          const rx = r * TW / 2;
          c.fillStyle = U.hsl(hue, 70, 55, 0.92); c.beginPath(); c.moveTo(b0.x - rx, b0.y); c.lineTo(tp.x - rx * 0.6, tp.y + 10); c.lineTo(tp.x, tp.y); c.lineTo(b0.x, b0.y + 3); c.closePath(); c.fill();
          c.fillStyle = U.hsl(hue, 70, 35, 0.92); c.beginPath(); c.moveTo(b0.x + rx, b0.y); c.lineTo(tp.x + rx * 0.6, tp.y + 10); c.lineTo(tp.x, tp.y); c.lineTo(b0.x, b0.y + 3); c.closePath(); c.fill();
          glow(c, tp.x, tp.y + 14, 22, U.hsl(hue, 90, 60, 0.6), 0.5 + Math.sin(t * 2 + u * 5) * 0.25);
        }
        break;
      }
      case 'roost': {
        box(c, x + 0.1, y + 0.1, 1.8, 1.8, 0, 6, STONE[0], STONE[1], STONE[2]);
        // rock arch behind
        const g = c.createLinearGradient(0, P(x, y, 50).y, 0, P(x, y, 0).y);
        g.addColorStop(0, '#8d8778'); g.addColorStop(1, '#575247');
        poly(c, [P(x + 0.15, y + 0.15, 6), P(x + 0.15, y + 0.3, 40), P(x + 0.6, y + 0.15, 52), P(x + 1.2, y + 0.15, 46), P(x + 1.85, y + 0.15, 30), P(x + 1.85, y + 0.15, 6)], g, 'rgba(0,0,0,0.4)');
        poly(c, [P(x + 0.15, y + 0.15, 6), P(x + 0.15, y + 1.2, 6), P(x + 0.15, y + 1.0, 30), P(x + 0.15, y + 0.3, 40)], '#6e685b', 'rgba(0,0,0,0.4)');
        poly(c, faceL(x + 0.15, y + 0.15 - 1.55 + 0.01, 1.55, 0.6, 1.3, 6, 32), 'rgba(15,10,8,0.85)');
        // nest
        const np = P(x + 1.15, y + 1.15, 6);
        c.fillStyle = '#6a4a28'; c.beginPath(); c.ellipse(np.x, np.y, 26, 12, 0, 0, 7); c.fill();
        c.fillStyle = '#3a2814'; c.beginPath(); c.ellipse(np.x, np.y - 2, 18, 7, 0, 0, 7); c.fill();
        c.strokeStyle = '#8a6438'; c.lineWidth = 1;
        for (let i = 0; i < 10; i++) { const a = i * 0.63; c.beginPath(); c.moveTo(np.x + Math.cos(a) * 24, np.y + Math.sin(a) * 10); c.lineTo(np.x + Math.cos(a + 0.6) * 18, np.y + Math.sin(a + 0.6) * 9); c.stroke(); }
        break;
      }
      case 'hatchery': {
        box(c, x + 0.1, y + 0.1, 1.8, 1.8, 0, 6, '#c9a86a', '#b08f55', '#8a6e40');
        const cp = P(x + 1, y + 1, 6);
        glow(c, cp.x, cp.y - 10, 60, 'rgba(255,140,40,0.55)', 0.6 + Math.sin(t * 1.5) * 0.15);
        // dome
        const g = c.createRadialGradient(cp.x - 14, cp.y - 34, 4, cp.x, cp.y - 15, 48);
        g.addColorStop(0, 'rgba(255,240,210,0.95)'); g.addColorStop(0.5, 'rgba(210,150,90,0.85)'); g.addColorStop(1, 'rgba(120,70,40,0.95)');
        c.fillStyle = g; c.beginPath(); c.ellipse(cp.x, cp.y, 44, 22, 0, 0, Math.PI); c.ellipse(cp.x, cp.y, 44, 44, 0, Math.PI, 0); c.fill();
        c.strokeStyle = 'rgba(80,40,20,0.6)'; c.lineWidth = 1; c.stroke();
        c.strokeStyle = 'rgba(80,40,20,0.35)';
        for (const k of [0.35, 0.7]) { c.beginPath(); c.ellipse(cp.x, cp.y - 44 * k + 0, 44 * Math.sqrt(1 - k * k), 10, 0, 0, Math.PI); c.stroke(); }
        for (const a of [-0.6, 0, 0.6]) { c.beginPath(); c.ellipse(cp.x, cp.y, 44 * Math.abs(Math.sin(a + 1.57)) * 0.5 + 2, 44, 0, Math.PI, 0); c.stroke(); }
        poly(c, [{ x: cp.x - 10, y: cp.y + 18 }, { x: cp.x + 10, y: cp.y + 18 }, { x: cp.x + 10, y: cp.y - 4 }, { x: cp.x - 10, y: cp.y - 4 }], 'rgba(255,170,60,0.8)');
        break;
      }
      case 'breeding': {
        const g = c.createLinearGradient(0, P(x, y, 60).y, 0, P(x + 2, y + 2).y);
        g.addColorStop(0, '#7a6a72'); g.addColorStop(1, '#3e343a');
        poly(c, [P(x + 0.05, y + 1.95), P(x + 0.05, y + 0.8, 34), P(x + 0.4, y + 0.2, 56), P(x + 1.2, y + 0.1, 50), P(x + 1.95, y + 0.4, 26), P(x + 1.95, y + 1.95)], g, 'rgba(0,0,0,0.45)');
        poly(c, [P(x + 0.05, y + 1.95), P(x + 1.95, y + 1.95), P(x + 1.95, y + 0.4, 26), P(x + 1.0, y + 1.0, 36), P(x + 0.05, y + 0.8, 34)], '#5a4c54', 'rgba(0,0,0,0.3)');
        const e = P(x + 0.9, y + 1.95, 0);
        c.fillStyle = '#120a10'; c.beginPath(); c.moveTo(e.x - 22, e.y - 2); c.quadraticCurveTo(e.x - 18, e.y - 40, e.x + 4, e.y - 38); c.quadraticCurveTo(e.x + 22, e.y - 34, e.x + 20, e.y + 6); c.closePath(); c.fill();
        glow(c, e.x, e.y - 16, 30, 'rgba(255,80,160,0.7)', 0.5 + Math.sin(t * 2) * 0.25);
        for (const [u, v, h] of [[1.6, 1.5, 22], [1.75, 1.2, 16], [0.25, 1.6, 18]]) {
          const b0 = P(x + u, y + v), tp = P(x + u, y + v, h);
          c.fillStyle = 'rgba(255,120,200,0.85)'; c.beginPath(); c.moveTo(b0.x - 5, b0.y); c.lineTo(tp.x, tp.y); c.lineTo(b0.x + 5, b0.y); c.fill();
          glow(c, tp.x, tp.y + 6, 12, 'rgba(255,120,200,0.6)', 0.6);
        }
        break;
      }
      case 'training': {
        const cp = P(x + 1, y + 1, 1);
        c.fillStyle = '#d8c08a'; c.beginPath(); c.ellipse(cp.x, cp.y, 58, 29, 0, 0, 7); c.fill();
        c.strokeStyle = '#a88a58'; c.lineWidth = 3; c.beginPath(); c.ellipse(cp.x, cp.y, 58, 29, 0, 0, 7); c.stroke();
        c.strokeStyle = 'rgba(150,120,80,0.6)'; c.lineWidth = 1; c.beginPath(); c.ellipse(cp.x, cp.y, 38, 19, 0, 0, 7); c.stroke();
        for (const [u, v] of [[0.3, 0.6], [1.6, 0.4], [1.4, 1.6]]) {
          const p = P(x + u, y + v, 0);
          c.fillStyle = WOOD[1]; c.fillRect(p.x - 2, p.y - 26, 4, 26);
          c.fillStyle = '#c94a3a'; c.beginPath(); c.arc(p.x, p.y - 26, 7, 0, 7); c.fill();
          c.fillStyle = '#f0e6d0'; c.beginPath(); c.arc(p.x, p.y - 26, 4, 0, 7); c.fill();
          c.fillStyle = '#c94a3a'; c.beginPath(); c.arc(p.x, p.y - 26, 1.6, 0, 7); c.fill();
        }
        drawRock(c, x + 0.45, y + 1.2, 0.5);
        break;
      }
      case 'tower': {
        cyl(c, x + 0.5, y + 0.5, 0.38, 0, 70, ['#8d877a', '#b3ad9e', '#5f5a50'], '#9a9488');
        const p = P(x + 0.5, y + 0.5, 0);
        for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(255,200,100,0.8)'; c.fillRect(p.x - 2 + (k % 2 ? 4 : -4), p.y - 20 - k * 14, 3, 6); }
        cyl(c, x + 0.5, y + 0.5, 0.46, 70, 6, ['#7a7468', '#a39d90', '#5a554c'], '#8d877a');
        cone(c, x + 0.5, y + 0.5, 0.5, 76, 34, ['#6a2a1c', '#a33a2a', '#5a221a']);
        const f = P(x + 0.5, y + 0.5, 110);
        c.fillStyle = '#333'; c.fillRect(f.x - 0.8, f.y - 16, 1.6, 16);
        c.fillStyle = '#d4a84a'; c.beginPath(); c.moveTo(f.x, f.y - 16); c.lineTo(f.x + 14 + Math.sin(t * 4) * 2, f.y - 12); c.lineTo(f.x, f.y - 8); c.fill();
        break;
      }
      case 'arena': {
        const cp = P(x + 1.5, y + 1.5, 0);
        const rx = 92, ry = 46, h = 26;
        c.fillStyle = '#6e685b'; c.beginPath(); c.ellipse(cp.x, cp.y - h, rx, ry, 0, Math.PI, 0); c.lineTo(cp.x + rx, cp.y); c.ellipse(cp.x, cp.y, rx, ry, 0, 0, Math.PI, true); c.closePath(); c.fill();
        c.fillStyle = '#d8c08a'; c.beginPath(); c.ellipse(cp.x, cp.y - 4, rx * 0.72, ry * 0.72, 0, 0, 7); c.fill();
        c.strokeStyle = 'rgba(120,90,50,0.6)'; c.beginPath(); c.ellipse(cp.x, cp.y - 4, rx * 0.4, ry * 0.4, 0, 0, 7); c.stroke();
        // stands ring top
        c.fillStyle = '#a39f94'; c.beginPath(); c.ellipse(cp.x, cp.y - h, rx, ry, 0, 0, 7); c.ellipse(cp.x, cp.y - h + 6, rx * 0.74, ry * 0.74, 0, 0, 7, true); c.fill('evenodd');
        // front wall
        const g = c.createLinearGradient(cp.x - rx, 0, cp.x + rx, 0);
        g.addColorStop(0, '#9a9488'); g.addColorStop(0.5, '#bcb6a8'); g.addColorStop(1, '#6e685b');
        c.fillStyle = g; c.beginPath(); c.ellipse(cp.x, cp.y, rx, ry, 0, 0, Math.PI); c.lineTo(cp.x - rx, cp.y - h); c.ellipse(cp.x, cp.y - h, rx, ry, 0, Math.PI, 0, true); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.8; c.stroke();
        for (let i = 1; i < 12; i++) {
          const a = Math.PI * i / 12, ax = cp.x - Math.cos(a) * rx, ay = cp.y + Math.sin(a) * ry;
          c.fillStyle = 'rgba(30,20,15,0.75)'; c.beginPath(); c.moveTo(ax - 4, ay - 2); c.lineTo(ax - 4, ay - 14); c.arc(ax, ay - 14, 4, Math.PI, 0); c.lineTo(ax + 4, ay - 2); c.fill();
        }
        for (const a of [0.2, 0.8, 1.4, 2.0, 2.6, 3.0]) {
          const ax = cp.x - Math.cos(a) * rx * 0.98, ay = cp.y - h + Math.sin(a) * ry * 0.98 * (a < Math.PI ? 1 : 1);
          c.fillStyle = '#333'; c.fillRect(ax - 0.8, ay - 18, 1.6, 18);
          c.fillStyle = a < 1.5 ? '#b02a2a' : '#2a50b0'; c.beginPath(); c.moveTo(ax, ay - 18); c.lineTo(ax + 10 + Math.sin(t * 3 + a) * 2, ay - 15); c.lineTo(ax, ay - 11); c.fill();
        }
        break;
      }
      case 'altar': {
        poly(c, [P(x + 0.1, y + 0.1, 1), P(x + 1.9, y + 0.1, 1), P(x + 1.9, y + 1.9, 1), P(x + 0.1, y + 1.9, 1)], '#55505a');
        const cp = P(x + 1, y + 1, 2);
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = `rgba(170,120,255,${0.6 + Math.sin(t * 2) * 0.3})`; c.lineWidth = 2;
        c.beginPath(); c.ellipse(cp.x, cp.y, 34, 17, 0, 0, 7); c.stroke();
        c.beginPath(); c.ellipse(cp.x, cp.y, 22, 11, 0, 0, 7); c.stroke();
        for (let i = 0; i < 6; i++) { const a = t * 0.5 + i * 1.047; c.beginPath(); c.moveTo(cp.x + Math.cos(a) * 22, cp.y + Math.sin(a) * 11); c.lineTo(cp.x + Math.cos(a + 2.1) * 22, cp.y + Math.sin(a + 2.1) * 11); c.stroke(); }
        const bg = c.createLinearGradient(0, cp.y, 0, cp.y - 90);
        bg.addColorStop(0, 'rgba(170,120,255,0.5)'); bg.addColorStop(1, 'rgba(170,120,255,0)');
        c.fillStyle = bg; c.fillRect(cp.x - 8, cp.y - 90, 16, 90);
        c.restore();
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047 + 0.5, u = 1 + Math.cos(a) * 0.75, v = 1 + Math.sin(a) * 0.75;
          box(c, x + u - 0.1, y + v - 0.1, 0.2, 0.2, 0, 26 + (i % 2) * 8, '#9a9488', '#7d776c', '#5c574e');
        }
        break;
      }
      case 'torch': {
        cyl(c, x + 0.5, y + 0.5, 0.12, 0, 16, ['#4a3a30', '#6a5a50', '#2a2018'], '#3a2a20');
        cyl(c, x + 0.5, y + 0.5, 0.2, 16, 5, ['#5a4a40', '#8a7a70', '#3a2a20'], '#2a1a10');
        const p = P(x + 0.5, y + 0.5, 21);
        glow(c, p.x, p.y - 6, 40, 'rgba(255,150,50,0.5)', 0.7 + Math.sin(t * 7) * 0.1);
        flame(c, p.x, p.y, 7, t);
        break;
      }
      case 'garden': {
        const p = P(x + 0.5, y + 0.5);
        c.fillStyle = '#5e3d22'; c.fillRect(p.x - 2, p.y - 16, 4, 16);
        for (const [dx, dy, r] of [[0, -24, 12], [-8, -20, 9], [8, -19, 9], [0, -32, 8]]) {
          const g = c.createRadialGradient(p.x + dx - 3, p.y + dy - 3, 1, p.x + dx, p.y + dy, r);
          g.addColorStop(0, '#ffd0e4'); g.addColorStop(1, '#d0608a');
          c.fillStyle = g; c.beginPath(); c.arc(p.x + dx, p.y + dy, r, 0, 7); c.fill();
        }
        for (let i = 0; i < 5; i++) { c.fillStyle = ['#ff6a8a', '#ffd34a', '#ffffff', '#b86aff', '#ff9a4a'][i]; c.beginPath(); c.arc(p.x - 12 + i * 6, p.y + 3 - (i % 2) * 3, 2.2, 0, 7); c.fill(); }
        break;
      }
      case 'statue': {
        box(c, x + 0.2, y + 0.2, 0.6, 0.6, 0, 12, '#c8c3b8', '#a5a095', '#7c776d');
        const p = P(x + 0.5, y + 0.5, 12);
        c.fillStyle = '#5a5650';
        c.beginPath(); c.moveTo(p.x - 12, p.y); c.quadraticCurveTo(p.x - 14, p.y - 18, p.x - 4, p.y - 22); c.lineTo(p.x - 2, p.y - 38); c.lineTo(p.x + 6, p.y - 42); c.lineTo(p.x + 12, p.y - 38); c.lineTo(p.x + 4, p.y - 34); c.lineTo(p.x + 4, p.y - 20); c.quadraticCurveTo(p.x + 14, p.y - 12, p.x + 10, p.y); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(p.x - 3, p.y - 26); c.lineTo(p.x - 24, p.y - 46); c.lineTo(p.x - 20, p.y - 30); c.lineTo(p.x - 28, p.y - 28); c.closePath(); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(p.x - 4, p.y - 30, 3, 20);
        break;
      }
    }
  }

  const smokes = [];
  function smoke(p, t) { if (Math.random() < 0.05) smokes.push({ x: p.x, y: p.y, life: 0 }); }

  // ---------- ground layer (cached) ----------
  function buildGround() {
    const s = Game.s;
    const key = s.island.plots.join('|') + s.island.seed;
    if (ground && key === groundKey) return;
    groundKey = key;
    const SC = 2, ox = N * TW / 2 + 40, oy = 40;
    const gw = N * TW + 80, gh = N * TH + 120;
    ground = ground || document.createElement('canvas');
    ground.width = gw * SC; ground.height = gh * SC;
    ground.ox = ox; ground.oy = oy; ground.sc = SC; ground.w = gw; ground.h = gh;
    const c = ground.getContext('2d');
    c.setTransform(SC, 0, 0, SC, ox * SC, oy * SC);
    c.clearRect(-ox, -oy, gw, gh);
    const T = Game.terrain;
    const land = (x, y) => Game.isLand(x, y);
    for (let sum = 0; sum < N * 2; sum++) {
      for (let x = 0; x < N; x++) {
        const y = sum - x; if (y < 0 || y >= N || !land(x, y)) continue;
        const v = T.vary[y][x];
        const edge = !land(x + 1, y) || !land(x, y + 1) || !land(x - 1, y) || !land(x, y - 1);
        // cliffs
        if (!land(x, y + 1)) {
          const g = c.createLinearGradient(0, P(x, y + 1).y, 0, P(x, y + 1).y + CLIFF);
          g.addColorStop(0, '#7a5a3a'); g.addColorStop(1, '#3e2c1c');
          poly(c, [P(x, y + 1), P(x + 1, y + 1), { x: P(x + 1, y + 1).x, y: P(x + 1, y + 1).y + CLIFF }, { x: P(x, y + 1).x, y: P(x, y + 1).y + CLIFF }], g, 'rgba(0,0,0,0.25)', 0.5);
          c.strokeStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); const a = P(x + 0.3, y + 1); c.moveTo(a.x, a.y + 5); c.lineTo(a.x + 4, a.y + 18); c.stroke();
        }
        if (!land(x + 1, y)) {
          const g = c.createLinearGradient(0, P(x + 1, y).y, 0, P(x + 1, y).y + CLIFF);
          g.addColorStop(0, '#5e4430'); g.addColorStop(1, '#2e2016');
          poly(c, [P(x + 1, y + 1), P(x + 1, y), { x: P(x + 1, y).x, y: P(x + 1, y).y + CLIFF }, { x: P(x + 1, y + 1).x, y: P(x + 1, y + 1).y + CLIFF }], g, 'rgba(0,0,0,0.25)', 0.5);
        }
        const owned = Game.isOwned(x, y);
        const sand = edge && v < 0.55;
        const top = sand ? U.hsl(42, 45, 62 + v * 6) : U.hsl(95 + v * 18, 38 + v * 8, 38 + v * 6);
        poly(c, [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], top, 'rgba(0,0,0,0.06)', 0.5);
        // grass tufts
        if (!sand) {
          const r = U.seeded((x * 73856093) ^ (y * 19349663));
          c.strokeStyle = U.hsl(100 + v * 20, 45, 28, 0.6); c.lineWidth = 0.8;
          for (let i = 0; i < 4; i++) {
            const p = P(x + 0.2 + r() * 0.6, y + 0.2 + r() * 0.6);
            c.beginPath(); c.moveTo(p.x - 2, p.y); c.lineTo(p.x - 1, p.y - 3); c.moveTo(p.x, p.y); c.lineTo(p.x + 0.5, p.y - 4); c.moveTo(p.x + 2, p.y); c.lineTo(p.x + 2, p.y - 3); c.stroke();
          }
          if (r() < 0.15) { const p = P(x + r(), y + r()); c.fillStyle = U.pick(['#ffe46a', '#ffffff', '#ff8ab0']); c.beginPath(); c.arc(p.x, p.y, 1.4, 0, 7); c.fill(); }
        }
        if (!owned) poly(c, [P(x, y), P(x + 1, y), P(x + 1, y + 1), P(x, y + 1)], 'rgba(10,20,30,0.42)');
      }
    }
    // owned border
    c.strokeStyle = 'rgba(255,230,160,0.35)'; c.lineWidth = 1.5; c.setLineDash([4, 4]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!Game.isOwned(x, y)) continue;
      const seg = (a, b) => { c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); };
      if (Game.isLand(x, y - 1) && !Game.isOwned(x, y - 1)) seg(P(x, y), P(x + 1, y));
      if (Game.isLand(x, y + 1) && !Game.isOwned(x, y + 1)) seg(P(x, y + 1), P(x + 1, y + 1));
      if (Game.isLand(x - 1, y) && !Game.isOwned(x - 1, y)) seg(P(x, y), P(x, y + 1));
      if (Game.isLand(x + 1, y) && !Game.isOwned(x + 1, y)) seg(P(x + 1, y), P(x + 1, y + 1));
    }
    c.setLineDash([]);
  }

  // ---------- walkers (dragons on the island) ----------
  function syncWalkers() {
    const ids = new Set();
    for (const d of Game.s.dragons) {
      if (d.busy && d.busy.type === 'explore') continue;
      ids.add(d.id);
      if (!walkers.has(d.id)) {
        const lodge = Game.lodge();
        walkers.set(d.id, { x: lodge.x + 2.5 + Math.random(), y: lodge.y + 2.5 + Math.random(), tx: null, ty: null, wait: Math.random() * 3, fly: false, flyT: 0, ang: Math.random() * 6.28, flip: false, frame: 0 });
      }
    }
    for (const id of [...walkers.keys()]) if (!ids.has(id)) walkers.delete(id);
  }
  function updateWalkers(dt) {
    for (const [id, w] of walkers) {
      const d = Game.dragon(id); if (!d) continue;
      w.frame += dt * 12 * (w.fly ? 1 : 0.4);
      if (w.fly) {
        w.flyT -= dt; w.ang += dt * 0.25;
        const R = 5.5;
        const nx = 10 + Math.cos(w.ang) * R, ny = 10 + Math.sin(w.ang) * R;
        const sx = P(nx, ny).x - P(w.x, w.y).x;
        if (Math.abs(sx) > 0.01) w.flip = sx < 0;
        w.x = nx; w.y = ny;
        if (w.flyT <= 0) { w.fly = false; w.wait = 2; }
        continue;
      }
      if (w.wait > 0) { w.wait -= dt; continue; }
      if (w.tx == null) {
        if (d.stage === 'adult' && !d.busy && Math.random() < 0.25) { w.fly = true; w.flyT = U.rand(10, 22); w.ang = Math.atan2(w.y - 10, w.x - 10); continue; }
        for (let k = 0; k < 15; k++) {
          const tx = U.randi(0, N - 1) + 0.5, ty = U.randi(0, N - 1) + 0.5;
          if (Game.isOwned(Math.floor(tx), Math.floor(ty)) && !Game.buildingAt(Math.floor(tx), Math.floor(ty)) && Math.hypot(tx - w.x, ty - w.y) < 6) { w.tx = tx; w.ty = ty; break; }
        }
        if (w.tx == null) { w.wait = 1; continue; }
      }
      const dx = w.tx - w.x, dy = w.ty - w.y, dist = Math.hypot(dx, dy);
      const sp = 0.7 * dt;
      if (dist < sp) { w.x = w.tx; w.y = w.ty; w.tx = null; w.wait = U.rand(2, 6); }
      else { w.x += dx / dist * sp; w.y += dy / dist * sp; w.flip = (dx - dy) < 0; }
    }
  }
  function drawWalker(c, w, d, t, mode) {
    const p = P(w.x, w.y);
    const k = 0.5;
    if (w.fly) {
      const alt = 90 + Math.sin(t * 1.5 + w.ang) * 10;
      if (mode === 'shadow') { c.fillStyle = 'rgba(0,0,0,0.18)'; c.beginPath(); c.ellipse(p.x, p.y, 34, 10, 0, 0, 7); c.fill(); return; }
      const spr = DragonArt.sprite(d, Math.floor(w.frame) % 12, true, false);
      c.save(); c.translate(p.x, p.y - alt); if (w.flip) c.scale(-1, 1);
      c.drawImage(spr, -110 * k, -131 * k, 200 * k, 160 * k); c.restore();
      w.sx = p.x; w.sy = p.y - alt - 30;
      return;
    }
    if (mode === 'shadow') return;
    const bob = w.tx != null ? Math.abs(Math.sin(t * 8)) * 1.5 : 0;
    c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(p.x, p.y, 26 * STAGES[d.stage].size, 8 * STAGES[d.stage].size, 0, 0, 7); c.fill();
    const spr = DragonArt.sprite(d, 0, false, false);
    c.save(); c.translate(p.x, p.y - bob); if (w.flip) c.scale(-1, 1);
    c.drawImage(spr, -110 * k, -131 * k, 200 * k, 160 * k); c.restore();
    w.sx = p.x; w.sy = p.y - 30 * STAGES[d.stage].size;
  }

  // ---------- main draw ----------
  function screenToWorld(mx, my) { return { x: (mx - W / 2) / cam.z + cam.x, y: (my - H / 2) / cam.z + cam.y }; }
  function worldToTile(wx, wy) {
    const gx = (wx / (TW / 2) + wy / (TH / 2)) / 2, gy = (wy / (TH / 2) - wx / (TW / 2)) / 2;
    return { x: Math.floor(gx), y: Math.floor(gy), fx: gx, fy: gy };
  }

  function draw(t, dt) {
    if (!Game.s) return;
    buildGround();
    syncWalkers(); updateWalkers(dt);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sky/sea
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0e3a55'); bg.addColorStop(1, '#0a2438');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.setTransform(cam.z * dpr, 0, 0, cam.z * dpr, (W / 2 - cam.x * cam.z) * dpr, (H / 2 - cam.y * cam.z) * dpr);
    // water tiles shimmer
    for (let y = -8; y < N + 8; y++) for (let x = -8; x < N + 8; x++) {
      if (Game.isLand(x, y)) continue;
      const w = Math.sin(t * 0.8 + x * 0.7 + y * 0.45) * 0.5 + 0.5;
      let near = 9;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Game.isLand(x + dx, y + dy)) near = Math.min(near, Math.max(Math.abs(dx), Math.abs(dy)));
      const l = near === 1 ? 38 : near === 2 ? 30 : 22;
      poly(ctx, [P(x, y, -CLIFF), P(x + 1, y, -CLIFF), P(x + 1, y + 1, -CLIFF), P(x, y + 1, -CLIFF)], U.hsl(195, 60, l + w * 4), null);
      if (w > 0.85) { const p = P(x + 0.5, y + 0.5, -CLIFF); ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(p.x - 10, p.y); ctx.quadraticCurveTo(p.x, p.y - 3, p.x + 10, p.y); ctx.stroke(); }
    }
    // foam around island
    ctx.strokeStyle = `rgba(255,255,255,${0.25 + Math.sin(t * 1.5) * 0.08})`; ctx.lineWidth = 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!Game.isLand(x, y)) continue;
      if (!Game.isLand(x, y + 1)) { const a = P(x, y + 1, -CLIFF), b = P(x + 1, y + 1, -CLIFF); ctx.beginPath(); ctx.moveTo(a.x, a.y + 1); ctx.lineTo(b.x, b.y + 1); ctx.stroke(); }
      if (!Game.isLand(x + 1, y)) { const a = P(x + 1, y, -CLIFF), b = P(x + 1, y + 1, -CLIFF); ctx.beginPath(); ctx.moveTo(a.x, a.y + 1); ctx.lineTo(b.x, b.y + 1); ctx.stroke(); }
    }
    ctx.drawImage(ground, -ground.ox, -ground.oy, ground.w, ground.h);

    // expand mode: plot outlines
    if (st.mode === 'expand') {
      const exp = Game.expandable();
      for (const e of exp) {
        const x0 = e.px * PLOT, y0 = e.py * PLOT;
        const hov = st.hover && Math.floor(st.hover.x / PLOT) === e.px && Math.floor(st.hover.y / PLOT) === e.py;
        poly(ctx, [P(x0, y0), P(x0 + PLOT, y0), P(x0 + PLOT, y0 + PLOT), P(x0, y0 + PLOT)], hov ? 'rgba(255,215,90,0.35)' : 'rgba(255,215,90,0.12)', 'rgba(255,215,90,0.9)', 2);
        const c = P(x0 + PLOT / 2, y0 + PLOT / 2);
        ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('🗺️', c.x, c.y + 8);
      }
    }
    // hover highlight
    const hv = st.hover;
    if (hv && st.mode === 'view' && Game.isLand(hv.x, hv.y)) poly(ctx, [P(hv.x, hv.y), P(hv.x + 1, hv.y), P(hv.x + 1, hv.y + 1), P(hv.x, hv.y + 1)], 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0.4)');

    // flying shadows
    for (const [id, w] of walkers) if (w.fly) drawWalker(ctx, w, Game.dragon(id), t, 'shadow');

    // depth-sorted objects
    const objs = [];
    for (const [k, o] of Object.entries(Game.s.island.obstacles)) {
      const [x, y] = k.split(',').map(Number);
      objs.push({ depth: x + y + 0.5, draw: () => (o === 'rock' ? drawRock(ctx, x, y, Game.terrain.vary[y][x]) : drawTree(ctx, x, y, o, Game.terrain.vary[y][x])) });
    }
    for (const b of Game.s.island.buildings) {
      if (st.moving && st.moving.id === b.id) continue;
      const z = BUILDINGS[b.type].size;
      objs.push({ depth: b.x + b.y + (z - 1) * 2 + 0.6, draw: () => { drawBuilding(ctx, b, t); drawBadge(ctx, b, t); } });
    }
    for (const [id, w] of walkers) if (!w.fly) objs.push({ depth: w.x + w.y, draw: () => drawWalker(ctx, w, Game.dragon(id), t) });
    objs.sort((a, b) => a.depth - b.depth);
    for (const o of objs) o.draw();

    // smoke particles
    for (const s of smokes) { s.life += dt; s.y -= dt * 14; s.x += dt * 6; }
    while (smokes.length && smokes[0].life > 3) smokes.shift();
    for (const s of smokes) { ctx.fillStyle = `rgba(200,200,200,${0.35 * (1 - s.life / 3)})`; ctx.beginPath(); ctx.arc(s.x, s.y, 3 + s.life * 4, 0, 7); ctx.fill(); }

    // ghost (build / move)
    if ((st.mode === 'build' || st.mode === 'move') && hv) {
      const type = st.mode === 'build' ? st.buildType : st.moving.type;
      const z = BUILDINGS[type].size;
      const ok = Game.canPlace(type, hv.x, hv.y, st.moving && st.moving.id);
      for (let j = 0; j < z; j++) for (let i = 0; i < z; i++) poly(ctx, [P(hv.x + i, hv.y + j), P(hv.x + i + 1, hv.y + j), P(hv.x + i + 1, hv.y + j + 1), P(hv.x + i, hv.y + j + 1)], ok ? 'rgba(80,255,120,0.3)' : 'rgba(255,60,60,0.35)', ok ? 'rgba(80,255,120,0.8)' : 'rgba(255,60,60,0.8)');
      ctx.globalAlpha = 0.7; drawBuilding(ctx, { type, x: hv.x, y: hv.y, level: st.moving ? st.moving.level : 1 }, t, true); ctx.globalAlpha = 1;
    }

    // flyers on top
    for (const [id, w] of walkers) if (w.fly) drawWalker(ctx, w, Game.dragon(id), t);

    // floating text
    for (const f of floaters) { f.life += dt; f.y -= dt * 30; }
    while (floaters.length && floaters[0].life > 1.6) floaters.shift();
    ctx.textAlign = 'center'; ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    for (const f of floaters) {
      ctx.globalAlpha = 1 - f.life / 1.6;
      floatText(ctx, f);
    }
    ctx.globalAlpha = 1;
  }

  // the collect badge (and tap-to-collect) appears once half a minute of output is stored
  function readyToCollect(b) {
    const st2 = Game.stored(b); if (!st2) return null;
    const rate = Game.rate(b), k = Object.keys(st2)[0];
    return st2[k] >= Math.max(1, rate[k] * 0.5) ? { st2, rate, k } : null;
  }
  function drawBadge(c, b, t) {
    const z = BUILDINGS[b.type].size;
    const top = P(b.x + z / 2, b.y + z / 2, z === 1 ? 60 : 80);
    {
      const ready = readyToCollect(b);
      if (ready) {
        const { st2, rate, k } = ready;
        const full = st2[k] >= rate[k] * 59.9;
        const y = top.y - 8 + Math.sin(t * 3 + b.x) * 3;
        c.fillStyle = full ? 'rgba(255,90,60,0.95)' : 'rgba(255,250,235,0.95)';
        c.beginPath(); c.arc(top.x, y, 13, 0, 7); c.fill();
        c.beginPath(); c.moveTo(top.x - 5, y + 10); c.lineTo(top.x, y + 18); c.lineTo(top.x + 5, y + 10); c.fill();
        c.font = '15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        if (k === 'gold') c.drawImage(COIN.img, top.x - 10, y - 9, 20, 20);
        else c.fillText(RES[k].icon, top.x, y + 1);
        c.textBaseline = 'alphabetic';
      }
    }
    if (b.type === 'hatchery' && Game.incubating().some((e) => Game.eggLeft(e) <= 0)) bubble(c, top, t, '🥚');
    if (b.type === 'breeding' && Game.s.breeding) bubble(c, top, t, '💞');
    if (b.type === 'tower' && Game.s.expeditions.some((x) => x.result)) bubble(c, top, t, '🧭');
  }
  // floating text; the gold coin is HTML, so draw it as an image between text runs
  function floatText(c, f) {
    const parts = String(f.text).split(COIN.html), sz = 17, gap = 2;
    const widths = parts.map((p) => c.measureText(p).width);
    const total = widths.reduce((a, b) => a + b, 0) + (parts.length - 1) * (sz + gap * 2);
    let x = f.x - total / 2;
    c.textAlign = 'left'; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 3; c.fillStyle = f.color || '#fff';
    parts.forEach((p, i) => {
      if (p) { c.strokeText(p, x, f.y); c.fillText(p, x, f.y); x += widths[i]; }
      if (i < parts.length - 1) { c.drawImage(COIN.img, x + gap, f.y - sz + 3, sz, sz); x += sz + gap * 2; }
    });
    c.textAlign = 'center';
  }
  function bubble(c, top, t, icon) {
    const y = top.y - 8 + Math.sin(t * 3) * 3;
    c.fillStyle = 'rgba(255,230,140,0.95)'; c.beginPath(); c.arc(top.x, y, 13, 0, 7); c.fill();
    c.font = '15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icon, top.x, y + 1); c.textBaseline = 'alphabetic';
  }

  // ---------- input ----------
  function onDown(e) {
    cv.setPointerCapture(e.pointerId);
    st.drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: false };
  }
  function onMove(e) {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    if (st.drag) {
      const dx = e.clientX - st.drag.x, dy = e.clientY - st.drag.y;
      if (Math.hypot(dx, dy) > 5) st.drag.moved = true;
      if (st.drag.moved) { cam.x = st.drag.cx - dx / cam.z; cam.y = st.drag.cy - dy / cam.z; clampCam(); }
    }
    const w = screenToWorld(mx, my), tl = worldToTile(w.x, w.y);
    let hx = tl.x, hy = tl.y;
    if (st.mode === 'build' || st.mode === 'move') {
      const z = BUILDINGS[st.mode === 'build' ? st.buildType : st.moving.type].size;
      hx = Math.round(tl.fx - z / 2); hy = Math.round(tl.fy - z / 2);
    }
    st.hover = { x: hx, y: hy, wx: w.x, wy: w.y };
    cv.style.cursor = st.drag && st.drag.moved ? 'grabbing' : (hoverTarget() ? 'pointer' : 'default');
  }
  function hoverTarget() {
    const h = st.hover; if (!h) return null;
    if (st.mode !== 'view') return 'mode';
    for (const [id, w] of walkers) if (w.sx != null && Math.hypot(h.wx - w.sx, h.wy - w.sy) < 26) return { dragon: id };
    const b = Game.buildingAt(h.x, h.y); if (b) return { b };
    if (Game.s.island.obstacles[h.x + ',' + h.y]) return { ob: true };
    return null;
  }
  function onUp(e) {
    const d = st.drag; st.drag = null;
    if (d && d.moved) return;
    if (e.button === 2) { cancel(); return; }
    click();
  }
  function click() {
    const h = st.hover; if (!h) return;
    if (st.mode === 'build') {
      if (Game.place(st.buildType, h.x, h.y)) {
        sfx(h.x, h.y, '🔨');
        if (!BUILDINGS[st.buildType].beauty || Game.buildLocked(st.buildType)) cancel();
      }
      return;
    }
    if (st.mode === 'move') { if (Game.move(st.moving, h.x, h.y)) cancel(); return; }
    if (st.mode === 'expand') {
      const px = Math.floor(h.x / PLOT), py = Math.floor(h.y / PLOT);
      const e = Game.expandable().find((q) => q.px === px && q.py === py);
      if (e) UI.confirmExpand(e);
      return;
    }
    const tg = hoverTarget();
    if (!tg) return;
    if (tg.dragon) { UI.openDragon(tg.dragon); return; }
    if (tg.b) {
      const ready = readyToCollect(tg.b);
      if (ready) {
        const total = Game.collect(tg.b);
        const k = ready.k;
        const p = P(tg.b.x + 1, tg.b.y + 1, 90);
        floaters.push({ x: p.x, y: p.y, text: `+${U.fmt(total)} ${RES[k].icon}`, life: 0, color: '#ffe680' });
        Game.emit('res');
        // a tap that collects stops here; the next tap opens the building menu
        if (total > 0) return;
      }
      UI.buildingInfo(tg.b);
      return;
    }
    if (tg.ob) {
      const o = Game.s.island.obstacles[h.x + ',' + h.y];
      Game.clearObstacle(h.x, h.y);
      if (!Game.s.island.obstacles[h.x + ',' + h.y]) {
        const p = P(h.x + 0.5, h.y + 0.5, 40);
        const loot = Game.lastLoot || {};
        floaters.push({ x: p.x, y: p.y, text: Object.entries(loot).map(([k, v]) => `+${v} ${RES[k].icon}`).join(' ') || (o === 'rock' ? '+🪨' : '+🪵'), life: 0, color: '#c8ff9a' });
      }
    }
  }
  function sfx(x, y, icon) { const p = P(x + 1, y + 1, 50); floaters.push({ x: p.x, y: p.y, text: icon, life: 0 }); }
  function cancel() { st.mode = 'view'; st.buildType = null; st.moving = null; Game.emit('mode', 'view'); }
  function clampCam() {
    cam.x = U.clamp(cam.x, -N * TW / 2, N * TW / 2);
    cam.y = U.clamp(cam.y, 0, N * TH + 60);
  }
  function onWheel(e) {
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const before = screenToWorld(mx, my);
    cam.z = U.clamp(cam.z * Math.exp(-e.deltaY * 0.0015), 0.5, 2.6);
    const after = screenToWorld(mx, my);
    cam.x += before.x - after.x; cam.y += before.y - after.y; clampCam();
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }

  function init(canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); cancel(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.mode !== 'view') cancel(); });
    Game.on('cleared', ({ loot }) => { Game.lastLoot = loot; });
    if (W < 900) cam.z = 0.8;
  }

  return {
    init, draw, resize, st, cam, cancel,
    startBuild(type) { st.mode = 'build'; st.buildType = type; Game.emit('mode', 'build'); },
    startMove(b) { st.mode = 'move'; st.moving = b; Game.emit('mode', 'move'); },
    startExpand() { st.mode = 'expand'; Game.emit('mode', 'expand'); },
    floatAt(x, y, text, color) { const p = P(x, y, 60); floaters.push({ x: p.x, y: p.y, text, life: 0, color }); },
    drawBuildingIcon(c, type, w, h, t = 0) {
      const z = BUILDINGS[type].size;
      c.save();
      const s = Math.min(w / (z * TW + 10), h / (z * TH + 120)) * 1.0;
      c.translate(w / 2, h * 0.62 - (z * TH / 2) * s); c.scale(s, s);
      const o = P(0, 0), cx = P(z / 2, z / 2);
      c.translate(-cx.x + o.x * 0, -cx.y + z * TH / 2 - z * TH / 2);
      poly(c, [P(0, 0), P(z, 0), P(z, z), P(0, z)], '#5d8a3a', 'rgba(0,0,0,0.2)');
      drawBuilding(c, { type, x: 0, y: 0, level: 1 }, t);
      c.restore();
    },
  };
})();
