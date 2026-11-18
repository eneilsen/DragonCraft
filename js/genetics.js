// ---------- Dragon genetics: creation, breeding, species, stats ----------
const Genetics = {
  jitterColor(c, dh = 10, ds = 8, dl = 6) {
    return [(c[0] + U.rand(-dh, dh) + 360) % 360, U.clamp(c[1] + U.rand(-ds, ds), 5, 95), U.clamp(c[2] + U.rand(-dl, dl), 6, 94)];
  },

  randomGenes(e1, e2) {
    e1 = e1 || U.pick(ELEMENT_KEYS);
    e2 = e2 || (U.chance(0.7) ? e1 : U.pick(ELEMENT_KEYS));
    const E = ELEMENTS[e1], E2 = ELEMENTS[e2];
    const mixC = (a, b, t) => [U.hueLerp(a[0], b[0], t), U.lerp(a[1], b[1], t), U.lerp(a[2], b[2], t)];
    return {
      seed: (Math.random() * 1e9) | 0,
      e1, e2,
      body: this.jitterColor(E.body),
      belly: this.jitterColor(mixC(E.belly, E2.belly, 0.3)),
      wing: this.jitterColor(mixC(E.wing, E2.wing, 0.45)),
      horn: this.jitterColor(E.horn, 6, 6, 8),
      eye: (ELEMENTS[e2].eye + U.rand(-15, 15) + 360) % 360,
      build: Math.random(),
      neck: Math.random(),
      tail: Math.random(),
      wingSpan: Math.random(),
      hornType: U.randi(0, HORN_TYPES.length - 1),
      hornLen: U.rand(0.3, 1),
      spikes: Math.random(),
      pattern: U.chance(0.04) ? 4 : U.randi(0, 3),
      frill: U.chance(0.4) ? 1 : 0,
      potential: this.randomPotential(),
    };
  },

  randomPotential() {
    const p = {};
    for (const k of Object.keys(STATS)) p[k] = U.clamp(1 + U.gauss() * 0.08, 0.82, 1.22);
    return p;
  },

  breed(a, b) {
    // a, b are parent gene objects
    let e1 = U.pick([a.e1, a.e2]);
    let e2 = U.pick([b.e1, b.e2]);
    if (U.chance(0.5)) [e1, e2] = [e2, e1];
    let mutated = false;
    if (U.chance(0.06)) { e2 = U.pick(ELEMENT_KEYS); mutated = true; }
    const pickC = (ca, cb) => {
      const t = U.rand(0.2, 0.8);
      return [U.hueLerp(ca[0], cb[0], t), U.lerp(ca[1], cb[1], t), U.lerp(ca[2], cb[2], t)];
    };
    const pullTo = (c, target, t) => [U.hueLerp(c[0], target[0], t), U.lerp(c[1], target[1], t), U.lerp(c[2], target[2], t)];
    const E = ELEMENTS[e1];
    const mixN = (x, y) => U.clamp(U.lerp(x, y, Math.random()) + U.gauss() * 0.08, 0, 1);
    const pot = {};
    for (const k of Object.keys(STATS)) pot[k] = U.clamp((a.potential[k] + b.potential[k]) / 2 + U.gauss() * 0.05 + 0.01, 0.82, 1.3);
    let pattern = U.pick([a.pattern, b.pattern]);
    if (U.chance(0.07)) pattern = U.randi(0, 3);
    if (U.chance(a.pattern === 4 || b.pattern === 4 ? 0.25 : 0.04)) pattern = 4;
    return {
      seed: (Math.random() * 1e9) | 0,
      e1, e2,
      body: this.jitterColor(pullTo(pickC(a.body, b.body), E.body, 0.35), 6, 5, 4),
      belly: this.jitterColor(pullTo(pickC(a.belly, b.belly), E.belly, 0.25), 6, 5, 4),
      wing: this.jitterColor(pullTo(pickC(a.wing, b.wing), ELEMENTS[e2].wing, 0.3), 6, 5, 4),
      horn: this.jitterColor(pickC(a.horn, b.horn), 4, 4, 4),
      eye: U.chance(0.5) ? a.eye : (U.chance(0.8) ? b.eye : ELEMENTS[e2].eye),
      build: mixN(a.build, b.build),
      neck: mixN(a.neck, b.neck),
      tail: mixN(a.tail, b.tail),
      wingSpan: mixN(a.wingSpan, b.wingSpan),
      hornType: U.chance(0.1) ? U.randi(0, HORN_TYPES.length - 1) : U.pick([a.hornType, b.hornType]),
      hornLen: mixN(a.hornLen, b.hornLen),
      spikes: mixN(a.spikes, b.spikes),
      pattern,
      frill: U.pick([a.frill, b.frill]),
      potential: pot,
      mutated,
    };
  },

  // Probabilities of offspring species for a pairing
  offspringOdds(a, b) {
    const odds = {};
    const add = (k, p) => { odds[k] = (odds[k] || 0) + p; };
    for (const x of [a.e1, a.e2]) for (const y of [b.e1, b.e2]) add(this.speciesKey(x, y), 0.25 * 0.94);
    for (const x of [a.e1, a.e2, b.e1, b.e2]) for (const m of ELEMENT_KEYS) add(this.speciesKey(x, m), 0.06 / 4 / ELEMENT_KEYS.length);
    return Object.entries(odds).sort((p, q) => q[1] - p[1]);
  },

  speciesKey(e1, e2) { return [e1, e2].sort().join('|'); },
  species(g) { return SPECIES[this.speciesKey(g.e1, g.e2)][0]; },
  speciesRarity(g) { return SPECIES[this.speciesKey(g.e1, g.e2)][1]; },
  rarity(g) {
    let r = RARITY_ORDER.indexOf(this.speciesRarity(g));
    if (g.pattern === 4) r = Math.min(3, r + 1);
    return RARITY_ORDER[r];
  },

  baseStats(g) {
    const s = {};
    const r = RARITY[this.rarity(g)].mult;
    for (const k of Object.keys(STATS)) {
      let v = 10 * (ELEMENTS[g.e1].stat[k] * 0.62 + ELEMENTS[g.e2].stat[k] * 0.38) * g.potential[k] * r;
      if (k === 'str' || k === 'vit') v *= 0.9 + g.build * 0.2;
      if (k === 'spd') v *= (1.1 - g.build * 0.2) * (0.92 + g.wingSpan * 0.16);
      if (k === 'agi') v *= 1.08 - g.build * 0.16;
      if (k === 'pow') v *= 0.95 + g.neck * 0.1;
      s[k] = v;
    }
    return s;
  },
};
