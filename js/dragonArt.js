// ---------- Procedural dragon renderer ----------
// Everything is drawn in "dragon space": facing right, body centre at (0,0), +y down.
const DragonArt = (() => {
  const layers = [];
  function getLayer(i, w, h) {
    let c = layers[i];
    if (!c) { c = document.createElement('canvas'); layers[i] = c; }
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    return c;
  }

  // ---- scale texture pattern ----
  let scaleTile = null;
  function getScaleTile() {
    if (scaleTile) return scaleTile;
    const c = document.createElement('canvas');
    const W = 28, H = 20; c.width = W; c.height = H;
    const g = c.getContext('2d');
    const r = 7;
    const draw = (cx, cy) => {
      const gr = g.createRadialGradient(cx - 2, cy - 3, 1, cx, cy, r + 1);
      gr.addColorStop(0, 'rgba(255,255,255,0.10)');
      gr.addColorStop(0.55, 'rgba(255,255,255,0.0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = gr;
      g.beginPath(); g.arc(cx, cy, r, -0.15, Math.PI + 0.15); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.8;
      g.beginPath(); g.arc(cx, cy, r, 0.1, Math.PI - 0.1); g.stroke();
    };
    for (let row = -1; row < 3; row++) {
      for (let col = -1; col < 3; col++) {
        const cx = col * 14 + (row % 2 ? 7 : 0), cy = row * 10;
        for (const ox of [0, W, -W]) for (const oy of [0, H, -H]) draw(cx + ox, cy + oy);
      }
    }
    scaleTile = c;
    return c;
  }

  // ---- geometry helpers ----
  function spline(pts, n) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < n; s++) {
        const t = s / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), w: Math.max(0.6, f(p0.w, p1.w, p2.w, p3.w)) });
      }
    }
    out.push({ ...pts[pts.length - 1] });
    // normals (pointing "up" relative to direction of travel)
    for (let i = 0; i < out.length; i++) {
      const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)];
      let tx = b.x - a.x, ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      out[i].nx = ty; out[i].ny = -tx; out[i].tx = tx; out[i].ty = ty;
    }
    return out;
  }
  function tubePath(S, off = 0, wf = 1, from = 0, to = S.length - 1) {
    const p = new Path2D();
    for (let i = from; i <= to; i++) {
      const s = S[i], o = off * s.w + s.w * wf / 2;
      i === from ? p.moveTo(s.x + s.nx * o, s.y + s.ny * o) : p.lineTo(s.x + s.nx * o, s.y + s.ny * o);
    }
    for (let i = to; i >= from; i--) {
      const s = S[i], o = off * s.w - s.w * wf / 2;
      p.lineTo(s.x + s.nx * o, s.y + s.ny * o);
    }
    p.closePath();
    return p;
  }
  const polar = (p, a, l) => ({ x: p.x + Math.cos(a) * l, y: p.y + Math.sin(a) * l });
  const rot = (p, c, a) => { const s = Math.sin(a), co = Math.cos(a), dx = p.x - c.x, dy = p.y - c.y; return { x: c.x + dx * co - dy * s, y: c.y + dx * s + dy * co }; };

  function softBand(ctx, S, off, wf, color, passes, from, to) {
    for (let i = 0; i < passes; i++) {
      const k = 1 - i / passes;
      ctx.fillStyle = color;
      ctx.fill(tubePath(S, off, wf * k, from, to));
    }
  }

  // ---- palette from genes ----
  function palette(g, empower = 0) {
    const E = ELEMENTS[g.e1];
    return {
      body: g.body, belly: g.belly, wing: g.wing, horn: g.horn,
      glow: g.pattern === 4 ? ELEMENTS[g.e2].glow : E.glow,
      eyeGlow: g.eye,
      mark: [g.body[0], Math.min(90, g.body[1] + 10), g.body[2] > 50 ? g.body[2] - 30 : Math.max(4, g.body[2] * 0.4)],
      empower,
    };
  }

  // ---- skeleton ----
  function skeleton(g, st, t, pose) {
    const fly = pose.fly || 0, roar = pose.roar || 0;
    const build = g.build;
    const bodyLen = 165 + build * 40;
    const bodyH = (80 + build * 38) * (st.size < 0.6 ? 1.1 : 1);
    const neckLen = (72 + g.neck * 72) * st.neck;
    const tailLen = (180 + g.tail * 130) * st.tail;
    const legLen = 60 + build * 12;
    const groundY = bodyH * 0.36 + legLen;
    const breathe = Math.sin(t * 1.7) * 1.6;
    const hipX = -bodyLen / 2, hipY = -2;
    const shX = bodyLen / 2, shY = -10 + (fly ? -4 : 0);

    // tail (tip -> base)
    const tail = [];
    for (let i = 6; i >= 1; i--) {
      const f = i / 6;
      const sway = Math.sin(t * 1.3 - f * 3.2) * 12 * f;
      let x = hipX - tailLen * f * 0.92;
      let y = hipY + (groundY - hipY - 10) * Math.sin(f * Math.PI * 0.55) * (1 - fly * 0.85) + sway;
      if (f > 0.75 && fly < 0.5) y -= (f - 0.75) * 90;
      if (fly) y += Math.sin(t * 2 - f * 4) * 10 * f;
      tail.push({ x, y, w: bodyH * 0.58 * Math.pow(1 - f, 1.15) + 2.5 });
    }
    const torso = [
      { x: hipX, y: hipY, w: bodyH * 0.86 + breathe * 0.4 },
      { x: hipX * 0.35, y: -6, w: bodyH + breathe },
      { x: shX * 0.55, y: -6, w: bodyH * 0.98 + breathe },
      { x: shX, y: shY, w: bodyH * 0.82 },
    ];
    // neck rises in an S-curve, roar pushes it forward
    const bob = Math.sin(t * 1.7 + 0.6) * 3;
    const nb = { x: shX + neckLen * 0.3, y: shY - bodyH * 0.3 - neckLen * 0.18 };
    const nm = { x: shX + neckLen * (0.5 + roar * 0.2), y: shY - bodyH * 0.35 - neckLen * (0.58 - roar * 0.15) + bob * 0.5 };
    const nt = { x: shX + neckLen * (0.58 + roar * 0.42 + fly * 0.3), y: shY - bodyH * 0.35 - neckLen * (0.92 - roar * 0.3 - fly * 0.35) + bob };
    const neck = [
      { ...nb, w: bodyH * 0.66 },
      { ...nm, w: bodyH * 0.46 * (st.size < 0.6 ? 1.15 : 1) },
      { ...nt, w: bodyH * 0.38 * (st.size < 0.6 ? 1.2 : 1) },
    ];
    const spinePts = [...tail, ...torso, ...neck];
    const S = spline(spinePts, 8);
    const nNeck = 3 * 8, iNeckBase = S.length - 1 - nNeck;
    const iHip = (tail.length - 1) * 8;
    const iShoulder = iHip + 3 * 8;

    const headAng = 0.12 + roar * 0.25 - fly * 0.1 + Math.sin(t * 1.7) * 0.03;
    const HL = 96 * st.head * (0.9 + build * 0.15);

    // legs
    const legs = [];
    const tuck = fly;
    const hindHip = { x: hipX + 14, y: hipY + bodyH * 0.05 };
    const frontSh = { x: shX - 8, y: shY + bodyH * 0.12 };
    const mkHind = (dx, dy) => {
      const h = { x: hindHip.x + dx, y: hindHip.y + dy };
      const knee = { x: h.x + 34 - tuck * 40, y: h.y + bodyH * 0.42 + legLen * 0.22 - tuck * 20 };
      const hock = { x: h.x - 2 - tuck * 55, y: groundY - 16 + dy - tuck * (groundY * 0.55) };
      const toe = { x: h.x + 26 - tuck * 75, y: groundY + dy - tuck * (groundY * 0.55) + 2 };
      return { pts: [{ x: h.x - 6, y: h.y - bodyH * 0.12, w: bodyH * 0.6 }, { ...h, w: bodyH * 0.72 }, { ...knee, w: 40 + build * 8 }, { ...hock, w: 20 }, { ...toe, w: 15 }], toe };
    };
    const mkFront = (dx, dy) => {
      const s = { x: frontSh.x + dx, y: frontSh.y + dy };
      const elbow = { x: s.x - 16 - tuck * 10, y: s.y + bodyH * 0.38 - tuck * 10 };
      const wrist = { x: s.x + 4 + tuck * 25, y: groundY - 12 + dy - tuck * (groundY * 0.45) };
      const toe = { x: s.x + 22 + tuck * 30, y: groundY + dy - tuck * (groundY * 0.45) + 2 };
      return { pts: [{ x: s.x + 4, y: s.y - bodyH * 0.12, w: bodyH * 0.45 }, { ...s, w: bodyH * 0.52 }, { ...elbow, w: 30 + build * 6 }, { ...wrist, w: 16 }, { ...toe, w: 13 }], toe };
    };
    legs.push({ far: true, ...mkHind(16, -6) }, { far: true, ...mkFront(14, -6) });
    legs.push({ far: false, ...mkHind(0, 0) }, { far: false, ...mkFront(0, 0) });

    // wings
    const flapSpeed = fly ? 5.5 : (roar ? 3 : 1.1);
    const flapAmp = fly ? 0.75 : (roar ? 0.25 : 0.06);
    const flap = Math.sin(t * flapSpeed) * flapAmp + (fly ? 0.1 : (roar ? -0.25 : 0));
    const wingRoot = { x: shX - 18, y: shY - bodyH * 0.38 };
    const back = { x: hipX + 20, y: hipY - bodyH * 0.3 };
    return { S, iNeckBase, iHip, iShoulder, bodyH, bodyLen, groundY, neckTop: nt, headAng, HL, legs, flap, wingRoot, back, fly };
  }

  function wingGeom(g, st, K, far) {
    const span = (0.8 + g.wingSpan * 0.5) * st.wing * (K.bodyLen / 170);
    const A = far ? { x: K.wingRoot.x + 16, y: K.wingRoot.y - 6 } : K.wingRoot;
    const fold = K.fly ? 0 : 0.15;
    const L1 = 85 * span, L2 = 115 * span, LF = 185 * span;
    let E = polar(A, -2.25, L1);
    let W = polar(E, -1.15, L2);
    const fa = [Math.PI + 0.95 + fold, Math.PI + 0.45 + fold, Math.PI - 0.02 + fold * 0.5, Math.PI - 0.48];
    const fl = [1.25, 1.12, 0.95, 0.78];
    let tips = fa.map((a, i) => polar(W, a, LF * fl[i]));
    const B = far ? { x: K.back.x + 16, y: K.back.y - 6 } : K.back;
    const d = K.flap + (far ? 0.1 : 0);
    E = rot(E, A, d); W = rot(W, A, d * 1.25); tips = tips.map((p) => rot(p, A, d * 1.45));
    return { A, E, W, tips, B };
  }

  function drawWing(ctx, g, P, st, K, far) {
    const { A, E, W, tips, B } = wingGeom(g, st, K, far);
    const dark = far ? -12 : 0;
    // membrane
    const mem = new Path2D();
    mem.moveTo(A.x, A.y); mem.lineTo(E.x, E.y); mem.lineTo(W.x, W.y); mem.lineTo(tips[0].x, tips[0].y);
    for (let i = 1; i < tips.length; i++) {
      const a = tips[i - 1], b = tips[i];
      const c = { x: (a.x + b.x) / 2 * 0.72 + W.x * 0.28, y: (a.y + b.y) / 2 * 0.72 + W.y * 0.28 };
      mem.quadraticCurveTo(c.x, c.y, b.x, b.y);
    }
    const last = tips[tips.length - 1];
    mem.quadraticCurveTo((last.x + B.x) / 2 * 0.8 + W.x * 0.2, (last.y + B.y) / 2 * 0.8 + W.y * 0.2 + 20, B.x, B.y);
    mem.closePath();
    const gr = ctx.createRadialGradient(W.x, W.y, 10, W.x, W.y, 260 * (K.bodyLen / 170));
    gr.addColorStop(0, U.hslArr(P.wing, -10 + dark, 0.97));
    gr.addColorStop(0.55, U.hslArr(P.wing, 0 + dark, 0.92));
    gr.addColorStop(1, U.hslArr(P.wing, 14 + dark, 0.82));
    ctx.fillStyle = gr; ctx.fill(mem);
    // veins & folds
    ctx.save(); ctx.clip(mem);
    ctx.lineCap = 'round';
    for (let i = 0; i < tips.length; i++) {
      const tp = tips[i];
      for (let k = 1; k <= 2; k++) {
        const nxt = tips[i + 1] || B;
        const m = { x: tp.x + (nxt.x - tp.x) * k / 3, y: tp.y + (nxt.y - tp.y) * k / 3 };
        ctx.strokeStyle = U.hslArr(P.wing, -18 + dark, 0.35); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(W.x, W.y);
        ctx.quadraticCurveTo((W.x + m.x) / 2 + 8, (W.y + m.y) / 2 + 10, m.x, m.y); ctx.stroke();
      }
      // shading folds along bones
      const fg = ctx.createLinearGradient(W.x, W.y, tp.x, tp.y);
      fg.addColorStop(0, 'rgba(0,0,0,0.25)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = fg; ctx.lineWidth = 14;
      ctx.beginPath(); ctx.moveTo(W.x, W.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    }
    // edge highlight
    ctx.strokeStyle = U.hslArr(P.wing, 22 + dark, 0.25); ctx.lineWidth = 6; ctx.stroke(mem);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.2; ctx.stroke(mem);
    // bones
    const bone = (p, q, w1, w2) => {
      const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      ctx.beginPath();
      ctx.moveTo(p.x + nx * w1, p.y + ny * w1); ctx.lineTo(q.x + nx * w2, q.y + ny * w2);
      ctx.lineTo(q.x - nx * w2, q.y - ny * w2); ctx.lineTo(p.x - nx * w1, p.y - ny * w1); ctx.closePath();
      ctx.fill(); ctx.stroke();
    };
    ctx.fillStyle = U.hslArr(P.body, -4 + dark); ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1;
    bone(A, E, 11, 7); bone(E, W, 7, 5);
    tips.forEach((tp, i) => bone(W, tp, 4.2 - i * 0.5, 1.2));
    // joints
    for (const j of [E, W]) {
      const jg = ctx.createRadialGradient(j.x - 2, j.y - 2, 1, j.x, j.y, 8);
      jg.addColorStop(0, U.hslArr(P.body, 14 + dark)); jg.addColorStop(1, U.hslArr(P.body, -10 + dark));
      ctx.fillStyle = jg; ctx.beginPath(); ctx.arc(j.x, j.y, 7, 0, 7); ctx.fill();
    }
    // wrist claw
    const cl = polar(W, -1.0 + K.flap * 0.4, 18);
    ctx.fillStyle = U.hslArr(P.horn, -10 + dark);
    ctx.beginPath(); ctx.moveTo(W.x - 4, W.y); ctx.quadraticCurveTo(cl.x - 6, cl.y + 4, cl.x, cl.y); ctx.lineTo(W.x + 4, W.y + 1); ctx.closePath(); ctx.fill();
  }

  // ---- horns ----
  function hornTube(ctx, pts, P, dark) {
    const S = spline(pts, 6);
    const path = tubePath(S, 0, 1);
    const a = S[0], b = S[S.length - 1];
    const gr = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    gr.addColorStop(0, U.hslArr(P.horn, -14 + dark));
    gr.addColorStop(0.6, U.hslArr(P.horn, 0 + dark));
    gr.addColorStop(1, U.hslArr(P.horn, 18 + dark));
    ctx.fillStyle = gr; ctx.fill(path);
    // ridges
    ctx.save(); ctx.clip(path);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 0.9;
    for (let i = 2; i < S.length - 2; i += 2) {
      const s = S[i];
      ctx.beginPath(); ctx.moveTo(s.x + s.nx * s.w, s.y + s.ny * s.w); ctx.lineTo(s.x - s.nx * s.w, s.y - s.ny * s.w); ctx.stroke();
    }
    softBand(ctx, S, 0.25, 0.3, 'rgba(255,255,255,0.08)', 3);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8; ctx.stroke(path);
  }

  function drawHorns(ctx, g, P, st, HL, far) {
    const L = (0.55 + g.hornLen * 0.75) * st.horn * HL;
    const dark = far ? -14 : 0;
    const o = far ? { x: 4, y: -3 } : { x: 0, y: 0 };
    const bx = HL * 0.2 + o.x, by = -HL * 0.3 + o.y;
    const w0 = HL * 0.11;
    switch (g.hornType) {
      case 0: // swept back
        hornTube(ctx, [{ x: bx, y: by, w: w0 }, { x: bx - L * 0.35, y: by - L * 0.25, w: w0 * 0.7 }, { x: bx - L * 0.75, y: by - L * 0.3, w: w0 * 0.4 }, { x: bx - L * 1.05, y: by - L * 0.15, w: 0.8 }], P, dark);
        if (!far) hornTube(ctx, [{ x: bx - 4, y: by + 10, w: w0 * 0.5 }, { x: bx - L * 0.3, y: by + 4, w: w0 * 0.3 }, { x: bx - L * 0.55, y: by + 8, w: 0.6 }], P, dark - 4);
        break;
      case 1: { // ram curl
        const pts = [];
        for (let i = 0; i <= 8; i++) {
          const a = -0.6 - i * 0.62, r = L * 0.42 * (1 - i * 0.07);
          pts.push({ x: bx - L * 0.2 + Math.cos(a) * r, y: by + L * 0.05 + Math.sin(a) * r * 0.95, w: w0 * 1.3 * (1 - i / 9) + 0.8 });
        }
        pts.unshift({ x: bx + 2, y: by + 2, w: w0 * 1.3 });
        hornTube(ctx, pts, P, dark);
        break;
      }
      case 2: // crown of spikes
        for (let i = 0; i < 5; i++) {
          const a = -2.0 - i * 0.28, len = L * (0.75 - i * 0.08);
          const sx = bx - i * HL * 0.07, sy = by + i * HL * 0.07;
          hornTube(ctx, [{ x: sx, y: sy, w: w0 * 0.8 }, { x: sx + Math.cos(a) * len * 0.55, y: sy + Math.sin(a) * len * 0.55, w: w0 * 0.45 }, { x: sx + Math.cos(a - 0.25) * len, y: sy + Math.sin(a - 0.25) * len, w: 0.6 }], P, dark - i * 2);
        }
        break;
      case 3: // rhino
        if (!far) hornTube(ctx, [{ x: HL * 0.86, y: -HL * 0.15, w: w0 * 0.9 }, { x: HL * 0.92, y: -HL * 0.15 - L * 0.3, w: w0 * 0.45 }, { x: HL * 0.84, y: -HL * 0.15 - L * 0.5, w: 0.6 }], P, dark);
        hornTube(ctx, [{ x: bx, y: by, w: w0 * 0.8 }, { x: bx - L * 0.3, y: by - L * 0.3, w: w0 * 0.4 }, { x: bx - L * 0.45, y: by - L * 0.55, w: 0.6 }], P, dark);
        break;
      case 4: { // antlers
        const main = [{ x: bx, y: by, w: w0 * 0.75 }, { x: bx - L * 0.15, y: by - L * 0.45, w: w0 * 0.5 }, { x: bx - L * 0.5, y: by - L * 0.85, w: w0 * 0.3 }, { x: bx - L * 0.85, y: by - L * 1.0, w: 0.6 }];
        hornTube(ctx, main, P, dark);
        hornTube(ctx, [{ x: bx - L * 0.15, y: by - L * 0.45, w: w0 * 0.35 }, { x: bx + L * 0.1, y: by - L * 0.75, w: 0.6 }], P, dark);
        hornTube(ctx, [{ x: bx - L * 0.5, y: by - L * 0.85, w: w0 * 0.28 }, { x: bx - L * 0.35, y: by - L * 1.2, w: 0.6 }], P, dark);
        break;
      }
      case 5: // bull, curving forward
        hornTube(ctx, [{ x: bx, y: by, w: w0 * 1.0 }, { x: bx - L * 0.25, y: by - L * 0.35, w: w0 * 0.7 }, { x: bx + L * 0.05, y: by - L * 0.75, w: w0 * 0.35 }, { x: bx + L * 0.4, y: by - L * 0.85, w: 0.7 }], P, dark);
        break;
    }
  }

  // ---- head ----
  function headGeom(HL, jaw) {
    const P = (x, y) => ({ x: x * HL, y: y * HL });
    const pivot = P(0.18, 0.1);
    const jawPts = [P(0.24, 0.1), P(0.95, 0.09), P(0.93, 0.17), P(0.6, 0.23), P(0.3, 0.26), P(0.06, 0.24)].map((p) => rot(p, pivot, jaw));
    return { P, pivot, jawPts };
  }

  function drawHead(ctx, g, P, st, K, jaw, t) {
    const HL = K.HL;
    const H = headGeom(HL, jaw);
    const p = H.P;
    // far horn
    drawHorns(ctx, g, P, st, HL, true);
    // lower jaw
    const jp = H.jawPts;
    const jawPath = new Path2D();
    jawPath.moveTo(jp[0].x, jp[0].y); jawPath.lineTo(jp[1].x, jp[1].y);
    jawPath.quadraticCurveTo(jp[2].x + 4, jp[2].y, jp[2].x, jp[2].y);
    jawPath.bezierCurveTo(jp[3].x, jp[3].y + 4, jp[4].x, jp[4].y + 4, jp[5].x, jp[5].y); jawPath.closePath();
    // mouth interior
    if (jaw > 0.05) {
      const m = new Path2D();
      m.moveTo(p(0.22, 0.08).x, p(0.22, 0.08).y); m.lineTo(p(0.98, 0.06).x, p(0.98, 0.06).y); m.lineTo(jp[1].x, jp[1].y); m.lineTo(jp[0].x, jp[0].y); m.closePath();
      const mg = ctx.createLinearGradient(0, 0, HL, 0);
      mg.addColorStop(0, '#1a0204'); mg.addColorStop(1, '#6a1218');
      ctx.fillStyle = mg; ctx.fill(m);
      // tongue
      ctx.fillStyle = '#9a2a35';
      ctx.beginPath(); ctx.moveTo(jp[0].x + 4, jp[0].y - 2);
      ctx.quadraticCurveTo((jp[0].x + jp[1].x) / 2, (jp[0].y + jp[1].y) / 2 - 8, jp[1].x - 10, jp[1].y - 4);
      ctx.lineTo(jp[0].x + 6, jp[0].y + 2); ctx.fill();
      // lower teeth
      ctx.fillStyle = '#f2ead6';
      for (let i = 0; i < 6; i++) {
        const f = 0.2 + i * 0.14;
        const q = { x: U.lerp(jp[0].x, jp[1].x, f), y: U.lerp(jp[0].y, jp[1].y, f) };
        const s = i === 5 ? 1.6 : 1;
        ctx.beginPath(); ctx.moveTo(q.x - 2.4 * s, q.y); ctx.lineTo(q.x, q.y - 7 * s); ctx.lineTo(q.x + 2.4 * s, q.y); ctx.fill();
      }
    }
    ctx.fillStyle = U.hslArr(P.body, -6); ctx.fill(jawPath);
    // belly-coloured throat plates on jaw underside
    ctx.save(); ctx.clip(jawPath);
    ctx.fillStyle = U.hslArr(P.belly, -6, 0.9);
    ctx.beginPath(); ctx.moveTo(jp[5].x, jp[5].y + 4); ctx.lineTo(jp[4].x, jp[4].y + 4); ctx.lineTo(jp[3].x, jp[3].y + 4); ctx.lineTo(jp[2].x, jp[2].y + 2);
    ctx.lineTo(jp[2].x, jp[2].y - 4); ctx.lineTo(jp[3].x, jp[3].y - 5); ctx.lineTo(jp[4].x, jp[4].y - 6); ctx.lineTo(jp[5].x, jp[5].y - 6); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke(jawPath);
    // jaw spikes / beard
    ctx.fillStyle = U.hslArr(P.horn, -8);
    for (let i = 0; i < 3; i++) {
      const q = { x: U.lerp(jp[5].x, jp[3].x, i / 3), y: U.lerp(jp[5].y, jp[3].y, i / 3) + 3 };
      const l = HL * (0.1 + g.spikes * 0.08) * st.spikes;
      ctx.beginPath(); ctx.moveTo(q.x - 3, q.y); ctx.lineTo(q.x - l * 0.6, q.y + l); ctx.lineTo(q.x + 3, q.y); ctx.fill();
    }

    // upper skull
    const sk = new Path2D();
    const pts = [p(-0.06, -0.26), p(0.12, -0.36), p(0.42, -0.36), p(0.66, -0.22), p(0.9, -0.15), p(1.03, -0.06), p(1.0, 0.06), p(0.6, 0.1), p(0.22, 0.12), p(0.12, 0.26), p(-0.08, 0.22)];
    sk.moveTo(pts[0].x, pts[0].y);
    sk.bezierCurveTo(pts[1].x, pts[1].y - 4, pts[2].x - 6, pts[2].y - 6, pts[2].x, pts[2].y);
    sk.quadraticCurveTo(pts[3].x - 6, pts[3].y - 4, pts[3].x, pts[3].y);
    sk.quadraticCurveTo(pts[4].x, pts[4].y - 2, pts[5].x, pts[5].y);
    sk.quadraticCurveTo(pts[6].x + 6, pts[6].y - 4, pts[6].x, pts[6].y);
    sk.lineTo(pts[7].x, pts[7].y); sk.lineTo(pts[8].x, pts[8].y);
    sk.quadraticCurveTo(pts[9].x + 6, pts[9].y, pts[9].x, pts[9].y);
    sk.lineTo(pts[10].x, pts[10].y); sk.closePath();
    const hg = ctx.createLinearGradient(0, -HL * 0.36, 0, HL * 0.2);
    hg.addColorStop(0, U.hslArr(P.body, 8)); hg.addColorStop(1, U.hslArr(P.body, -8));
    ctx.fillStyle = hg; ctx.fill(sk);
    ctx.save(); ctx.clip(sk);
    // cheek muscle highlight
    const cg = ctx.createRadialGradient(p(0.2, -0.05).x, p(0.2, -0.05).y, 2, p(0.2, 0).x, p(0.2, 0).y, HL * 0.35);
    cg.addColorStop(0, 'rgba(255,255,255,0.14)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cg; ctx.fillRect(-HL, -HL, HL * 3, HL * 2);
    // snout ridge scales
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 0.8;
    for (let i = 0; i < 5; i++) {
      const q = p(0.55 + i * 0.09, -0.2 + i * 0.03);
      ctx.beginPath(); ctx.arc(q.x, q.y + 3, HL * 0.035, Math.PI, 0); ctx.stroke();
    }
    // mouth line shadow
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p(0.98, 0.05).x, p(0.98, 0.05).y); ctx.quadraticCurveTo(p(0.6, 0.12).x, p(0.6, 0.12).y, p(0.2, 0.1).x, p(0.2, 0.1).y); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.1; ctx.stroke(sk);
    // upper teeth (fangs always visible = furious)
    ctx.fillStyle = '#f4eedc'; ctx.strokeStyle = 'rgba(60,40,20,0.5)'; ctx.lineWidth = 0.5;
    const nT = jaw > 0.05 ? 7 : 3;
    for (let i = 0; i < nT; i++) {
      const f = nT === 3 ? [0.55, 0.78, 0.92][i] : 0.3 + i * 0.1;
      const q = p(U.lerp(0.22, 0.98, f), U.lerp(0.11, 0.06, f));
      const s = (i === nT - 2) ? 1.7 : 1;
      ctx.beginPath(); ctx.moveTo(q.x - 2.4 * s, q.y - 1); ctx.lineTo(q.x + 0.5, q.y + 8 * s); ctx.lineTo(q.x + 2.4 * s, q.y - 1); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // nostril
    const ns = p(0.9, -0.08);
    ctx.fillStyle = 'rgba(10,0,0,0.75)';
    ctx.beginPath(); ctx.ellipse(ns.x, ns.y, HL * 0.045, HL * 0.022, -0.4, 0, 7); ctx.fill();
    // brow ridge (angled = angry)
    const br = new Path2D();
    br.moveTo(p(0.24, -0.33).x, p(0.24, -0.33).y);
    br.quadraticCurveTo(p(0.45, -0.34).x, p(0.45, -0.34).y, p(0.6, -0.2).x, p(0.6, -0.2).y);
    br.quadraticCurveTo(p(0.45, -0.24).x, p(0.45, -0.24).y, p(0.28, -0.26).x, p(0.28, -0.26).y);
    br.closePath();
    ctx.fillStyle = U.hslArr(P.body, -14); ctx.fill(br);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8; ctx.stroke(br);
    // eye socket
    const ec = p(0.44, -0.19);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath(); ctx.ellipse(ec.x, ec.y, HL * 0.085, HL * 0.05, -0.25, 0, 7); ctx.fill();
    // cheek frill
    if (g.frill) {
      ctx.fillStyle = U.hslArr(P.wing, 4, 0.95);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      const fp = p(-0.02, 0.02);
      ctx.beginPath(); ctx.moveTo(fp.x + 6, fp.y - HL * 0.18);
      for (let i = 0; i < 4; i++) {
        const a = -2.4 + i * 0.5; const r = HL * (0.36 + (i % 2) * 0.06) * st.horn;
        ctx.lineTo(fp.x + Math.cos(a) * r, fp.y + Math.sin(a) * r);
        ctx.lineTo(fp.x + Math.cos(a + 0.25) * r * 0.55, fp.y + Math.sin(a + 0.25) * r * 0.55);
      }
      ctx.lineTo(fp.x + 6, fp.y + HL * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    drawHorns(ctx, g, P, st, HL, false);
    return { eye: ec, mouth: p(1.0, 0.09), nostril: ns };
  }

  function drawEye(ctx, g, P, HL, ec, t) {
    const blink = (Math.sin(t * 0.7 + g.seed) > 0.985) ? 0.15 : 1;
    const rx = HL * 0.07, ry = HL * 0.042 * blink;
    ctx.save();
    ctx.shadowColor = U.hsl(P.eyeGlow, 100, 55, 1); ctx.shadowBlur = 10 + P.empower * 3;
    const ig = ctx.createRadialGradient(ec.x, ec.y, 0.5, ec.x, ec.y, rx);
    ig.addColorStop(0, U.hsl(P.eyeGlow, 100, 85)); ig.addColorStop(0.5, U.hsl(P.eyeGlow, 100, 55)); ig.addColorStop(1, U.hsl(P.eyeGlow, 90, 28));
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(ec.x - rx, ec.y + ry * 0.2);
    ctx.quadraticCurveTo(ec.x, ec.y - ry * 1.6, ec.x + rx, ec.y - ry * 0.4);
    ctx.quadraticCurveTo(ec.x, ec.y + ry * 1.4, ec.x - rx, ec.y + ry * 0.2);
    ctx.fill();
    ctx.restore();
    if (blink > 0.5) {
      ctx.fillStyle = '#050000';
      ctx.beginPath(); ctx.ellipse(ec.x + rx * 0.1, ec.y - ry * 0.05, rx * 0.16, ry * 0.95, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(ec.x - rx * 0.35, ec.y - ry * 0.35, rx * 0.12, 0, 7); ctx.fill();
    }
    // upper lid shadow (glare)
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(ec.x - rx * 1.1, ec.y - ry * 0.1); ctx.quadraticCurveTo(ec.x, ec.y - ry * 1.5, ec.x + rx * 1.15, ec.y - ry * 0.7); ctx.stroke();
  }

  // ---- limbs ----
  function drawLeg(ctx, leg, P, g) {
    const S = spline(leg.pts, 6);
    const path = tubePath(S, 0, 1);
    const dark = leg.far ? -14 : 0;
    ctx.fillStyle = U.hslArr(P.body, dark); ctx.fill(path);
    ctx.save(); ctx.clip(path);
    softBand(ctx, S, 0.28, 0.35, U.hslArr(P.body, 14 + dark, 0.12), 4);
    softBand(ctx, S, -0.32, 0.4, 'rgba(0,0,0,0.12)', 4);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke(path);
    // claws
    const toe = leg.pts[leg.pts.length - 1];
    ctx.fillStyle = U.hslArr(P.horn, -18 + dark); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.6;
    for (let i = 0; i < 3; i++) {
      const cx = toe.x + 2 + i * 4.5, cy = toe.y + 1 - i * 1;
      ctx.beginPath(); ctx.moveTo(cx - 3, cy - 3); ctx.quadraticCurveTo(cx + 9, cy - 4, cx + 10, cy + 5); ctx.quadraticCurveTo(cx + 4, cy + 1, cx - 2, cy + 3); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    return path;
  }

  // ---- body ----
  function drawBody(ctx, g, P, st, K, t) {
    const S = K.S;
    // dorsal spikes (behind body)
    ctx.fillStyle = U.hslArr(P.horn, -6); ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.7;
    const spikeK = (0.25 + g.spikes * 0.6) * st.spikes;
    for (let i = 3; i < S.length - 3; i += 3) {
      const s = S[i];
      const l = Math.max(3, s.w * 0.42 * spikeK + 3);
      const bx = s.x + s.nx * s.w * 0.42, by = s.y + s.ny * s.w * 0.42;
      const tx = bx + s.nx * l - s.tx * l * 0.5, ty = by + s.ny * l - s.ty * l * 0.5;
      ctx.beginPath();
      ctx.moveTo(bx - s.tx * l * 0.35, by - s.ty * l * 0.35);
      ctx.quadraticCurveTo(bx + s.nx * l * 0.4, by + s.ny * l * 0.4, tx, ty);
      ctx.lineTo(bx + s.tx * l * 0.3, by + s.ty * l * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // tail spade
    const tip = S[0], pre = S[4];
    const ang = Math.atan2(tip.y - pre.y, tip.x - pre.x);
    ctx.save(); ctx.translate(tip.x, tip.y); ctx.rotate(ang);
    const sl = 40 * st.tail * (0.7 + g.spikes * 0.5);
    ctx.fillStyle = U.hslArr(P.wing, -4); ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(sl * 0.1, -sl * 0.55, sl * 0.35, -sl * 0.5); ctx.lineTo(sl, 0); ctx.lineTo(sl * 0.35, sl * 0.5); ctx.quadraticCurveTo(sl * 0.1, sl * 0.55, -6, 0); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(sl * 0.85, 0); ctx.stroke();
    ctx.restore();

    const body = tubePath(S, 0, 1);
    ctx.fillStyle = U.hslArr(P.body, 0); ctx.fill(body);
    ctx.save(); ctx.clip(body);
    // markings
    const rng = U.seeded(g.seed);
    if (g.pattern === 1) { // stripes
      ctx.fillStyle = U.hslArr(P.mark, 0, 0.85);
      for (let i = 6; i < S.length - 6; i += 5) {
        const s = S[i]; const l = s.w * (0.5 + rng() * 0.25);
        ctx.beginPath();
        ctx.moveTo(s.x + s.nx * s.w * 0.6 - s.tx * 4, s.y + s.ny * s.w * 0.6 - s.ty * 4);
        ctx.lineTo(s.x + s.nx * (s.w * 0.5 - l) - s.tx * 9, s.y + s.ny * (s.w * 0.5 - l) - s.ty * 9);
        ctx.lineTo(s.x + s.nx * s.w * 0.6 + s.tx * 4, s.y + s.ny * s.w * 0.6 + s.ty * 4); ctx.fill();
      }
    } else if (g.pattern === 2) { // spots
      for (let i = 4; i < S.length - 4; i += 3) {
        const s = S[i]; const o = (0.05 + rng() * 0.35) * s.w;
        const r = s.w * (0.06 + rng() * 0.08);
        ctx.fillStyle = U.hslArr(P.mark, 0, 0.7);
        ctx.beginPath(); ctx.arc(s.x + s.nx * o, s.y + s.ny * o, r, 0, 7); ctx.fill();
        ctx.fillStyle = U.hslArr(P.belly, 4, 0.35);
        ctx.beginPath(); ctx.arc(s.x + s.nx * o, s.y + s.ny * o, r * 0.45, 0, 7); ctx.fill();
      }
    } else if (g.pattern === 3) { // saddle
      softBand(ctx, S, 0.32, 0.45, U.hslArr(P.mark, 0, 0.25), 4);
    }
    // belly plates
    const from = 6, to = K.iNeckBase + 18;
    softBand(ctx, S, -0.34, 0.42, U.hslArr(P.belly, 0, 0.35), 3, from, to);
    ctx.fillStyle = U.hslArr(P.belly, 0, 0.9); ctx.fill(tubePath(S, -0.36, 0.3, from, to));
    ctx.strokeStyle = U.hslArr(P.belly, -24, 0.65); ctx.lineWidth = 1;
    for (let i = from + 1; i < to; i += 2) {
      const s = S[i], o1 = -0.36 * s.w + s.w * 0.15, o2 = -0.36 * s.w - s.w * 0.15;
      ctx.beginPath(); ctx.moveTo(s.x + s.nx * o1, s.y + s.ny * o1); ctx.lineTo(s.x + s.nx * o2 - s.tx * 2, s.y + s.ny * o2 - s.ty * 2); ctx.stroke();
    }
    // volume shading
    softBand(ctx, S, 0.3, 0.35, 'rgba(255,255,255,0.05)', 5);
    softBand(ctx, S, -0.5, 0.35, 'rgba(0,0,0,0.12)', 5);
    softBand(ctx, S, 0.47, 0.08, U.hslArr(P.body, 30, 0.18), 3);
    // shoulder & hip muscle highlights
    for (const idx of [K.iHip, K.iShoulder]) {
      const s = S[idx]; const r = s.w * 0.6;
      const mg = ctx.createRadialGradient(s.x - 6, s.y - r * 0.4, 2, s.x, s.y, r);
      mg.addColorStop(0, 'rgba(255,255,255,0.12)'); mg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1.2; ctx.stroke(body);
    return body;
  }

  function drawVeins(ctx, g, P, K, t) {
    const S = K.S;
    const pulse = 0.55 + Math.sin(t * 3) * 0.25;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = P.glow; ctx.globalAlpha = pulse; ctx.lineWidth = 1.6;
    ctx.shadowColor = P.glow; ctx.shadowBlur = 8;
    const rng = U.seeded(g.seed + 7);
    for (let k = 0; k < 3; k++) {
      const off = 0.05 + k * 0.12;
      ctx.beginPath();
      for (let i = 4; i < S.length - 2; i += 2) {
        const s = S[i]; const o = (off + Math.sin(i * 0.5 + k) * 0.06) * s.w;
        const x = s.x + s.nx * o, y = s.y + s.ny * o;
        i === 4 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 8; i < S.length - 8; i += 9) {
      const s = S[i]; const r = 3 + rng() * 3;
      ctx.beginPath(); ctx.arc(s.x + s.nx * s.w * 0.2, s.y + s.ny * s.w * 0.2, r, 0, 7); ctx.stroke();
    }
    ctx.restore();
  }

  // ---- main draw ----
  // opts: x, y (ground point), scale, flip, t, roar (0..1), fly (0..1), shadow, fx (FX instance), breath(bool), empower
  function draw(ctx, dragon, opts) {
    const g = dragon.genes || dragon;
    const stage = dragon.stage && dragon.stage !== 'egg' ? dragon.stage : 'adult';
    const st = STAGES[stage];
    const t = opts.t || 0;
    const P = palette(g, dragon.empower || 0);
    const pose = { roar: opts.roar || 0, fly: opts.fly || 0 };
    const K = skeleton(g, st, t + (g.seed % 100), pose);
    const jaw = (opts.roar || 0) * 0.55 + (opts.snarl ? 0.08 + Math.max(0, Math.sin(t * 0.9)) * 0.06 : 0);
    const sc = (opts.scale || 1) * st.size;
    const flip = opts.flip ? -1 : 1;

    ctx.save();
    ctx.translate(opts.x, opts.y);
    // ground shadow
    if (opts.shadow !== false) {
      const sy = opts.fly ? 70 * (opts.scale || 1) : 0;
      ctx.save(); ctx.translate(0, sy); ctx.scale(1, 0.22);
      const sg = ctx.createRadialGradient(0, 0, 4, 0, 0, 240 * sc);
      sg.addColorStop(0, 'rgba(0,0,0,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(-20 * sc * flip, 0, 240 * sc, 0, 7); ctx.fill();
      ctx.restore();
    }
    ctx.scale(sc * flip, sc);
    ctx.translate(0, -K.groundY);

    // empowered aura
    if (P.empower >= 2) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const ag = ctx.createRadialGradient(0, -20, 20, 0, -20, 260);
      ag.addColorStop(0, ELEMENTS[g.e1].glow + '30'); ag.addColorStop(1, ELEMENTS[g.e1].glow + '00');
      ctx.fillStyle = ag; ctx.globalAlpha = 0.4 + 0.15 * Math.sin(t * 2) + P.empower * 0.08;
      ctx.beginPath(); ctx.arc(0, -20, 260, 0, 7); ctx.fill(); ctx.restore();
    }

    // far wing
    drawWing(ctx, g, P, st, K, true);
    // far legs
    for (const l of K.legs) if (l.far) drawLeg(ctx, l, P, g);
    // body (scaled texture applied via clip)
    const body = drawBody(ctx, g, P, st, K, t);
    // scales texture over body
    const tile = getScaleTile();
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat.setTransform) pat.setTransform(new DOMMatrix().scale(0.42));
    ctx.save(); ctx.clip(body); ctx.globalAlpha = 0.3; ctx.fillStyle = pat; ctx.fillRect(-700, -500, 1400, 900); ctx.restore();
    if (g.pattern === 4) drawVeins(ctx, g, P, K, t);
    // near legs
    for (const l of K.legs) if (!l.far) {
      const lp = drawLeg(ctx, l, P, g);
      ctx.save(); ctx.clip(lp); ctx.globalAlpha = 0.25; ctx.fillStyle = pat; ctx.fillRect(-700, -500, 1400, 900); ctx.restore();
    }
    // head
    ctx.save();
    ctx.translate(K.neckTop.x - 6, K.neckTop.y);
    ctx.rotate(K.headAng);
    const hp = drawHead(ctx, g, P, st, K, jaw, t);
    drawEye(ctx, g, P, K.HL, hp.eye, t);
    const hm = ctx.getTransform();
    ctx.restore();
    // near wing
    drawWing(ctx, g, P, st, K, false);

    // nostril smoke / mouth position in dragon space
    const toLocal = (p) => {
      const a = K.headAng, c = Math.cos(a), s = Math.sin(a);
      return { x: K.neckTop.x - 6 + p.x * c - p.y * s, y: K.neckTop.y + p.x * s + p.y * c };
    };
    const mouth = toLocal(hp.mouth), nost = toLocal(hp.nostril);
    if (opts.fx) {
      opts.fx.mouth = mouth;
      opts.fx.angle = opts.fx.target ? Math.atan2(opts.fx.target.y - mouth.y, opts.fx.target.x - mouth.x) : K.headAng + (opts.roar ? 0.1 : 0);
      opts.fx.nostril = nost;
      opts.fx.draw(ctx);
    }
    ctx.restore();
    return { mouth, sc, flip };
  }

  // ---- particle effects (in dragon space) ----
  class FX {
    constructor(el) { this.el = el; this.p = []; this.breathing = 0; this.range = 520; this.smoke = true; }
    breathe(dur = 1.4) { this.breathing = dur; }
    update(dt) {
      const el = this.el;
      if (this.breathing > 0 && this.mouth) {
        this.breathing -= dt;
        const n = el === 'storm' ? 2 : 7;
        for (let i = 0; i < n; i++) this.emit(el);
      }
      if (this.smoke && this.nostril && Math.random() < dt * 3) {
        const k = el === 'fire' ? 'ember' : 'smoke';
        this.p.push({ k, x: this.nostril.x, y: this.nostril.y, vx: U.rand(10, 30), vy: U.rand(-40, -20), life: 0, max: U.rand(1, 2), size: U.rand(3, 6) });
      }
      for (const q of this.p) {
        q.life += dt; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.k === 'rock') q.vy += 600 * dt;
        if (q.k === 'smoke' || q.k === 'shadow') { q.vx *= 0.98; q.vy -= 10 * dt; }
      }
      this.p = this.p.filter((q) => q.life < q.max);
      if (this.bolt) { this.bolt.life -= dt; if (this.bolt.life <= 0) this.bolt = null; }
    }
    emit(el) {
      const m = this.mouth, a = this.angle + U.rand(-0.12, 0.12);
      const sp = U.rand(380, 560) * (this.range / 520);
      const base = { x: m.x + 6, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0 };
      const P = (o) => this.p.push({ ...base, ...o });
      switch (el) {
        case 'fire': P({ k: 'fire', max: U.rand(0.7, 1.0), size: U.rand(8, 14) }); if (Math.random() < 0.3) P({ k: 'smoke', max: 1.4, size: 10, vx: base.vx * 0.6, vy: base.vy * 0.6 - 30 }); break;
        case 'ice': P({ k: 'frost', max: U.rand(0.8, 1.1), size: U.rand(8, 14) }); if (Math.random() < 0.4) P({ k: 'shard', max: 0.9, size: U.rand(4, 9), r: Math.random() * 6 }); break;
        case 'water': P({ k: 'water', max: U.rand(0.6, 0.9), size: U.rand(5, 10) }); break;
        case 'earth': P({ k: 'dust', max: 1, size: U.rand(10, 16) }); if (Math.random() < 0.35) P({ k: 'rock', max: 1.2, size: U.rand(4, 9), vy: base.vy - 120, r: Math.random() * 6 }); break;
        case 'shadow': P({ k: 'shadow', max: U.rand(0.9, 1.3), size: U.rand(10, 16) }); break;
        case 'light': P({ k: 'light', max: U.rand(0.5, 0.8), size: U.rand(6, 12) }); break;
        case 'nature': P({ k: 'leaf', max: U.rand(0.9, 1.3), size: U.rand(4, 8), r: Math.random() * 6 }); P({ k: 'spore', max: 1, size: U.rand(6, 12) }); break;
        case 'storm':
          P({ k: 'spark', max: 0.5, size: U.rand(6, 12) });
          if (!this.bolt || Math.random() < 0.3) {
            const pts = []; const len = this.range * 0.95; const steps = 14;
            for (let i = 0; i <= steps; i++) {
              const f = i / steps; const jx = i === 0 ? 0 : U.rand(-22, 22);
              pts.push({ x: m.x + Math.cos(this.angle) * len * f - Math.sin(this.angle) * jx, y: m.y + Math.sin(this.angle) * len * f + Math.cos(this.angle) * jx });
            }
            this.bolt = { pts, life: 0.09 };
          }
          break;
      }
    }
    draw(ctx) {
      ctx.save();
      for (const q of this.p) {
        const f = q.life / q.max;
        const s = q.size * (1 + f * 3);
        switch (q.k) {
          case 'fire': {
            ctx.globalCompositeOperation = 'lighter';
            const h = 50 - f * 50;
            const gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, s);
            gr.addColorStop(0, U.hsl(h, 100, 75 - f * 30, 0.9 * (1 - f)));
            gr.addColorStop(1, U.hsl(h - 10, 100, 40, 0));
            ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, 7); ctx.fill(); break;
          }
          case 'ember':
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = U.hsl(30, 100, 60, 1 - f); ctx.beginPath(); ctx.arc(q.x, q.y, 1.6, 0, 7); ctx.fill(); break;
          case 'smoke': {
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = `rgba(60,55,55,${0.25 * (1 - f)})`; ctx.beginPath(); ctx.arc(q.x, q.y, s * 0.8, 0, 7); ctx.fill(); break;
          }
          case 'frost': case 'water': case 'spore': case 'spark': case 'light': {
            ctx.globalCompositeOperation = 'lighter';
            const col = { frost: [195, 90, 85], water: [190, 90, 55], spore: [95, 90, 55], spark: [265, 100, 75], light: [50, 100, 75] }[q.k];
            const gr = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, s);
            gr.addColorStop(0, U.hsl(col[0], col[1], col[2], 0.7 * (1 - f))); gr.addColorStop(1, U.hsl(col[0], col[1], col[2], 0));
            ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, 7); ctx.fill(); break;
          }
          case 'shard': case 'rock': case 'leaf': {
            ctx.globalCompositeOperation = 'source-over';
            ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.r + q.life * 8);
            ctx.fillStyle = q.k === 'shard' ? `rgba(220,245,255,${1 - f})` : q.k === 'rock' ? `rgba(90,70,50,${1 - f * 0.5})` : `rgba(80,170,60,${1 - f})`;
            ctx.beginPath();
            if (q.k === 'leaf') ctx.ellipse(0, 0, q.size, q.size * 0.45, 0, 0, 7);
            else { ctx.moveTo(-q.size, 0); ctx.lineTo(0, -q.size * 0.5); ctx.lineTo(q.size, 0); ctx.lineTo(0, q.size * 0.6); }
            ctx.fill(); ctx.restore(); break;
          }
          case 'dust': {
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = `rgba(150,120,80,${0.3 * (1 - f)})`; ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, 7); ctx.fill(); break;
          }
          case 'shadow': {
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = `rgba(30,0,40,${0.4 * (1 - f)})`; ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, 7); ctx.fill();
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(200,60,255,${0.12 * (1 - f)})`; ctx.beginPath(); ctx.arc(q.x, q.y, s * 0.6, 0, 7); ctx.fill(); break;
          }
        }
      }
      if (this.bolt) {
        ctx.globalCompositeOperation = 'lighter';
        for (const [w, c] of [[9, 'rgba(160,110,255,0.35)'], [3, 'rgba(220,210,255,0.95)']]) {
          ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineJoin = 'round';
          ctx.beginPath(); this.bolt.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
        }
      }
      if (this.breathing > 0 && this.el === 'light' && this.mouth) {
        ctx.globalCompositeOperation = 'lighter';
        const m = this.mouth, a = this.angle, L = this.range;
        const gr = ctx.createLinearGradient(m.x, m.y, m.x + Math.cos(a) * L, m.y + Math.sin(a) * L);
        gr.addColorStop(0, 'rgba(255,250,200,0.9)'); gr.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.strokeStyle = gr; ctx.lineWidth = 16 + Math.sin(performance.now() / 40) * 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x + Math.cos(a) * L, m.y + Math.sin(a) * L); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---- eggs ----
  function drawEgg(ctx, g, x, y, size, t, opts = {}) {
    const P = palette(g);
    const wob = opts.ready ? Math.sin(t * 9) * 0.08 * (Math.sin(t * 1.5) > 0.3 ? 1 : 0) : 0;
    ctx.save(); ctx.translate(x, y); ctx.rotate(wob);
    const w = size * 0.38, h = size * 0.5;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, w * 1.1, w * 0.28, 0, 0, 7); ctx.fill();
    const egg = new Path2D();
    egg.moveTo(0, -h * 2);
    egg.bezierCurveTo(w * 1.05, -h * 2, w * 1.25, -h * 0.4, w * 0.95, -h * 0.25);
    egg.bezierCurveTo(w * 0.8, 0, -w * 0.8, 0, -w * 0.95, -h * 0.25);
    egg.bezierCurveTo(-w * 1.25, -h * 0.4, -w * 1.05, -h * 2, 0, -h * 2);
    const gr = ctx.createRadialGradient(-w * 0.35, -h * 1.35, 2, 0, -h * 0.9, h * 1.4);
    gr.addColorStop(0, U.hslArr(P.belly, 10)); gr.addColorStop(0.45, U.hslArr(P.body, 6)); gr.addColorStop(1, U.hslArr(P.body, -18));
    ctx.fillStyle = gr; ctx.fill(egg);
    ctx.save(); ctx.clip(egg);
    const rng = U.seeded(g.seed);
    for (let i = 0; i < 26; i++) {
      const sx = (rng() - 0.5) * w * 2, sy = -rng() * h * 2, r = 1 + rng() * size * 0.04;
      ctx.fillStyle = U.hslArr(i % 3 ? P.mark : P.wing, 0, 0.7);
      ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.4, r, rng() * 3, 0, 7); ctx.fill();
    }
    // scale-like texture bands
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.ellipse(0, -h * 2 + i * h * 0.34, w * 1.1, h * 0.12, 0, 0.2, Math.PI - 0.2); ctx.stroke(); }
    if (g.pattern === 4 || opts.glow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = P.glow; ctx.globalAlpha = 0.5 + Math.sin(t * 3) * 0.3; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-w * 0.6, -h * 1.5); ctx.bezierCurveTo(0, -h * 1.2, w * 0.2, -h * 0.8, w * 0.7, -h * 0.6); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    // cracks
    const crack = opts.crack || 0;
    if (crack > 0) {
      ctx.strokeStyle = 'rgba(20,10,0,0.8)'; ctx.lineWidth = 1.4;
      ctx.shadowColor = ELEMENTS[g.e1].glow; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(-w * 0.9, -h * 1.05);
      const n = Math.ceil(8 * crack);
      for (let i = 1; i <= n; i++) ctx.lineTo(-w * 0.9 + i * w * 0.23, -h * 1.05 + (i % 2 ? -1 : 1) * h * 0.1);
      ctx.stroke();
    }
    // specular
    const sg = ctx.createRadialGradient(-w * 0.4, -h * 1.5, 1, -w * 0.4, -h * 1.5, w * 0.6);
    sg.addColorStop(0, 'rgba(255,255,255,0.45)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg; ctx.fillRect(-w * 2, -h * 3, w * 4, h * 4);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1; ctx.stroke(egg);
    ctx.restore();
  }

  // ---- cached sprites/portraits ----
  const cache = new Map();
  function portrait(dragon, w, h) {
    const key = `p_${dragon.id}_${dragon.stage}_${dragon.empower || 0}_${w}x${h}`;
    if (cache.has(key)) return cache.get(key);
    const c = document.createElement('canvas');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = w * dpr; c.height = h * dpr;
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    if (dragon.stage === 'egg') drawEgg(ctx, dragon.genes, w / 2, h * 0.9, h * 0.8, 0);
    else draw(ctx, dragon, { x: w * 0.56, y: h * 0.86, scale: Math.min(w / 640, h / 430), t: 0, snarl: true, shadow: true });
    cache.set(key, c);
    return c;
  }
  // small sprite frames for the island (fly cycle or idle)
  function sprite(dragon, frame, fly, flip) {
    const F = 12;
    const key = `s_${dragon.id}_${dragon.stage}_${frame % F}_${fly ? 1 : 0}_${flip ? 1 : 0}`;
    if (cache.has(key)) return cache.get(key);
    const W = 200, H = 160;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const t = fly ? (frame / F) * (Math.PI * 2 / 5.5) : (frame / F) * (Math.PI * 2 / 1.1);
    draw(ctx, dragon, { x: W * 0.55, y: H * 0.82, scale: 0.27, t, fly: fly ? 1 : 0, flip, shadow: false });
    cache.set(key, c);
    if (cache.size > 1500) { const first = cache.keys().next().value; cache.delete(first); }
    return c;
  }
  function clearCache(id) { for (const k of [...cache.keys()]) if (!id || k.includes(id)) cache.delete(k); }

  return { draw, drawEgg, FX, portrait, sprite, clearCache, palette };
})();
