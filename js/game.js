// ---------- Game state & rules ----------
const SAVE_KEY = 'dragoncraft_save_v1';
const N = 20, PLOT = 5;

const Game = {
  s: null,
  terrain: null,
  listeners: {},
  on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
  emit(ev, d) { (this.listeners[ev] || []).forEach((f) => f(d)); },
  toast(msg, type = 'info') { this.emit('toast', { msg, type }); },
  now: () => Date.now(),

  // ---------- terrain ----------
  genTerrain(seed) {
    const r = U.seeded(seed);
    const harm = [...Array(5)].map((_, i) => ({ k: i + 2, ph: r() * 6.28, amp: (0.07 + r() * 0.05) / (1 + i * 0.4) }));
    const land = [];
    for (let y = 0; y < N; y++) {
      land.push([]);
      for (let x = 0; x < N; x++) {
        const dx = (x + 0.5 - N / 2) / (N / 2), dy = (y + 0.5 - N / 2) / (N / 2);
        const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        let n = 0; for (const h of harm) n += Math.sin(a * h.k + h.ph) * h.amp;
        let isLand = d < 0.9 + n;
        if (x >= 4 && x <= 15 && y >= 4 && y <= 15) isLand = true;
        if (x === 0 || y === 0 || x === N - 1 || y === N - 1) isLand = false;
        land[y].push(isLand);
      }
    }
    // tile variation for drawing
    const vary = [];
    for (let y = 0; y < N; y++) { vary.push([]); for (let x = 0; x < N; x++) vary[y].push(r()); }
    return { land, vary };
  },
  isLand(x, y) { return x >= 0 && y >= 0 && x < N && y < N && this.terrain.land[y][x]; },
  plotOf(x, y) { return Math.floor(x / PLOT) + ',' + Math.floor(y / PLOT); },
  isOwned(x, y) { return this.isLand(x, y) && this.s.island.plots.includes(this.plotOf(x, y)); },

  // ---------- new / save / load ----------
  newGame(keeper, firstDragonGenes, dragonName, sex) {
    const seed = (Math.random() * 1e9) | 0;
    const now = this.now();
    const s = {
      version: 1, created: now, lastTick: now,
      keeper: { ...keeper, level: 1, xp: 0 },
      res: { gold: 800, food: 400, wood: 250, stone: 150, crystal: 15 },
      dragons: [], eggs: [], expeditions: [], breeding: null,
      island: { seed, plots: ['1,1', '2,1', '1,2', '2,2'], buildings: [], obstacles: {} },
      stats: { fed: 0, collected: 0, cleared: 0, expeditions: 0, hatched: 0, trained: 0, wins: 0, bred: 0, expanded: 0, designed: 0, battles: 0 },
      quests: [],
      nextTree: now + 60000,
    };
    this.s = s;
    this.terrain = this.genTerrain(seed);
    const add = (type, x, y, level = 1) => s.island.buildings.push({ id: U.uid(), type, x, y, level, last: now });
    add('lodge', 9, 8); add('farm', 6, 6); add('hatchery', 12, 6); add('roost', 6, 11);
    const r = U.seeded(seed + 1);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!this.isLand(x, y) || this.buildingAt(x, y)) continue;
      if (x >= 8 && x <= 12 && y >= 7 && y <= 11) continue;
      const v = r();
      if (v < 0.13) s.island.obstacles[x + ',' + y] = v < 0.04 ? 'pine' : 'tree';
      else if (v < 0.19) s.island.obstacles[x + ',' + y] = 'rock';
    }
    const d = this.makeDragon(firstDragonGenes, 'hatchling', dragonName, sex);
    d.growth = 10;
    s.dragons.push(d);
    // a mysterious egg washed ashore
    const egg = this.makeEgg(Genetics.randomGenes(U.pick(['earth', 'nature', 'fire', 'water'])), 'wild');
    s.eggs.push(egg);
    this.incubate(egg.id, true);
    this.save();
  },

  makeDragon(genes, stage = 'hatchling', name, sex) {
    return {
      id: U.uid(), name: name || randomDragonName(), sex: sex || U.pick(['male', 'female']),
      stage, genes, level: 1, xp: 0, growth: stage === 'adult' ? 100 : stage === 'juvenile' ? 40 : 0,
      hunger: 70, happy: 80, energy: 100, trained: { str: 0, spd: 0, agi: 0, pow: 0, vit: 0 },
      empower: 0, busy: null, born: this.now(), petAt: 0, wins: 0,
    };
  },
  makeEgg(genes, origin) {
    return { id: U.uid(), genes, origin, incubating: false, start: 0, dur: RARITY[Genetics.rarity(genes)].hatch * 1000 };
  },

  save() { if (this.s) try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.s)); } catch (e) { console.warn(e); } },
  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      this.s = JSON.parse(raw);
      this.terrain = this.genTerrain(this.s.island.seed);
      return true;
    } catch (e) { console.warn(e); return false; }
  },
  reset() { localStorage.removeItem(SAVE_KEY); location.reload(); },

  // ---------- resources ----------
  canAfford(cost) { return Object.entries(cost).every(([k, v]) => (this.s.res[k] || 0) >= v); },
  pay(cost) {
    if (!this.canAfford(cost)) { this.toast('Not enough resources: ' + this.missing(cost), 'bad'); return false; }
    for (const [k, v] of Object.entries(cost)) this.s.res[k] -= v;
    this.emit('res'); return true;
  },
  missing(cost) {
    return Object.entries(cost).filter(([k, v]) => (this.s.res[k] || 0) < v).map(([k, v]) => `${U.fmt(v - this.s.res[k])} ${RES[k].icon}`).join(' ');
  },
  gain(res, mult = 1) {
    for (const [k, v] of Object.entries(res)) this.s.res[k] = (this.s.res[k] || 0) + Math.round(v * mult);
    this.emit('res');
  },
  costStr(cost) { return Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => `<span class="cost ${(this.s.res[k] || 0) < v ? 'short' : ''}">${RES[k].icon} ${U.fmt(v)}</span>`).join(' '); },

  // ---------- keeper ----------
  xpNeed(l) { return Math.round(80 * Math.pow(l, 1.55)); },
  addXP(n) {
    const k = this.s.keeper; k.xp += n;
    while (k.xp >= this.xpNeed(k.level)) {
      k.xp -= this.xpNeed(k.level); k.level++;
      this.toast(`⭐ Keeper level ${k.level}! New buildings and regions may be unlocked.`, 'good');
      this.gain({ gold: 100 * k.level, crystal: 2 });
      this.emit('levelup', k.level);
    }
  },

  // ---------- buildings ----------
  buildingAt(x, y) {
    return this.s.island.buildings.find((b) => { const z = BUILDINGS[b.type].size; return x >= b.x && x < b.x + z && y >= b.y && y < b.y + z; });
  },
  count(type) { return this.s.island.buildings.filter((b) => b.type === type).length; },
  lodge() { return this.s.island.buildings.find((b) => b.type === 'lodge'); },
  placeCost(type) {
    const n = this.count(type), out = {};
    for (const [k, v] of Object.entries(BUILDINGS[type].cost)) out[k] = Math.round(v * Math.pow(1.45, n));
    return out;
  },
  canPlace(type, x, y, ignoreId) {
    const z = BUILDINGS[type].size;
    for (let j = 0; j < z; j++) for (let i = 0; i < z; i++) {
      const tx = x + i, ty = y + j;
      if (!this.isOwned(tx, ty)) return false;
      const b = this.buildingAt(tx, ty); if (b && b.id !== ignoreId) return false;
      if (this.s.island.obstacles[tx + ',' + ty]) return false;
    }
    return true;
  },
  buildLocked(type) {
    const B = BUILDINGS[type];
    if (this.s.keeper.level < B.unlock) return `Requires Keeper level ${B.unlock}`;
    if (this.count(type) >= B.max) return `Maximum ${B.max} built`;
    return null;
  },
  place(type, x, y) {
    const lock = this.buildLocked(type); if (lock) { this.toast(lock, 'bad'); return false; }
    if (!this.canPlace(type, x, y)) { this.toast("Can't build there.", 'bad'); return false; }
    if (!this.pay(this.placeCost(type))) return false;
    this.s.island.buildings.push({ id: U.uid(), type, x, y, level: 1, last: this.now() });
    this.addXP(20);
    this.toast(`${BUILDINGS[type].icon} Built ${BUILDINGS[type].name}!`, 'good');
    this.emit('change'); return true;
  },
  move(b, x, y) {
    if (!this.canPlace(b.type, x, y, b.id)) { this.toast("Can't move there.", 'bad'); return false; }
    b.x = x; b.y = y; this.emit('change'); return true;
  },
  upgradeCost(b) {
    const base = b.type === 'lodge' ? { gold: 600, wood: 300, stone: 300 } : { ...BUILDINGS[b.type].cost };
    if (!base.gold) base.gold = 100;
    const out = {};
    for (const [k, v] of Object.entries(base)) out[k] = Math.round(v * Math.pow(1.75, b.level));
    if (!out.stone) out.stone = 40 * b.level;
    if (b.level >= 4) out.crystal = (out.crystal || 0) + (b.level - 3) * 5;
    return out;
  },
  upgradeLocked(b) {
    if (b.level >= MAX_BUILDING_LEVEL) return 'Max level';
    if (BUILDINGS[b.type].beauty) return 'Decorations cannot be upgraded';
    if (b.type === 'lodge') { if (this.s.keeper.level < b.level * 2) return `Requires Keeper level ${b.level * 2}`; }
    else if (b.level >= this.lodge().level) return `Upgrade your Lodge first (Lv ${this.lodge().level})`;
    return null;
  },
  upgrade(b) {
    const lock = this.upgradeLocked(b); if (lock) { this.toast(lock, 'bad'); return false; }
    if (!this.pay(this.upgradeCost(b))) return false;
    this.collect(b, true);
    b.level++;
    if (b.type === 'hatchery') for (const e of this.s.eggs) if (!e.incubating) this.incubate(e.id, true);
    this.addXP(30 + b.level * 10);
    this.toast(`${BUILDINGS[b.type].icon} ${BUILDINGS[b.type].name} upgraded to level ${b.level}!`, 'good');
    this.emit('change'); return true;
  },
  rate(b) { // per minute
    const p = BUILDINGS[b.type].prod; if (!p) return null;
    const out = {}; for (const [k, v] of Object.entries(p)) out[k] = v * b.level * (1 + (b.level - 1) * 0.1);
    return out;
  },
  stored(b) {
    const r = this.rate(b); if (!r) return null;
    const mins = Math.min(60, (this.now() - b.last) / 60000);
    const out = {}; for (const [k, v] of Object.entries(r)) out[k] = Math.floor(v * mins);
    return out;
  },
  collect(b, silent) {
    const st = this.stored(b); if (!st) return 0;
    const total = Object.values(st).reduce((a, c) => a + c, 0);
    b.last = this.now();
    if (total <= 0) return 0;
    this.gain(st);
    if (!silent) { this.s.stats.collected++; this.addXP(2); this.emit('collect', { b, st }); }
    return total;
  },
  collectAll() {
    let n = 0; const sum = {};
    for (const b of this.s.island.buildings) {
      const st = this.stored(b); if (!st) continue;
      for (const [k, v] of Object.entries(st)) sum[k] = (sum[k] || 0) + v;
      if (this.collect(b)) n++;
    }
    if (n) this.toast('Collected ' + Object.entries(sum).filter(([, v]) => v).map(([k, v]) => `${RES[k].icon} ${U.fmt(v)}`).join('  '), 'good');
    else this.toast('Nothing ready to collect yet.');
  },
  beauty() { return this.s.island.buildings.reduce((a, b) => a + (BUILDINGS[b.type].beauty || 0), 0); },
  capacity() { return this.s.island.buildings.filter((b) => b.type === 'roost').reduce((a, b) => a + 1 + b.level, 0); },
  hatcherySlots() { return this.s.island.buildings.filter((b) => b.type === 'hatchery').reduce((a, b) => a + b.level, 0); },
  trainingSlots() { return this.s.island.buildings.filter((b) => b.type === 'training').reduce((a, b) => a + b.level, 0); },
  expeditionSlots() { const t = this.s.island.buildings.find((b) => b.type === 'tower'); return 1 + (t ? t.level : 0); },

  clearObstacle(x, y) {
    const key = x + ',' + y, o = this.s.island.obstacles[key];
    if (!o) return;
    if (!this.isOwned(x, y)) { this.toast('Expand your island to reach this land.', 'bad'); return; }
    const cost = o === 'rock' ? { gold: 20 } : { gold: 10 };
    if (!this.pay(cost)) return;
    delete this.s.island.obstacles[key];
    const loot = o === 'rock' ? { stone: U.randi(25, 45) } : { wood: U.randi(25, 45) };
    if (U.chance(0.05)) loot.crystal = 1;
    this.gain(loot);
    this.s.stats.cleared++; this.addXP(3);
    this.emit('cleared', { x, y, loot });
  },

  // ---------- expansion ----------
  expandable() {
    const owned = new Set(this.s.island.plots), out = [];
    const P = N / PLOT;
    for (let py = 0; py < P; py++) for (let px = 0; px < P; px++) {
      const k = px + ',' + py; if (owned.has(k)) continue;
      const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => owned.has(px + dx + ',' + (py + dy)));
      if (!adj) continue;
      let landN = 0; for (let y = py * PLOT; y < py * PLOT + PLOT; y++) for (let x = px * PLOT; x < px * PLOT + PLOT; x++) if (this.isLand(x, y)) landN++;
      if (landN >= 5) out.push({ px, py, key: k, land: landN });
    }
    return out;
  },
  expandCost() {
    const n = this.s.island.plots.length - 4;
    return { cost: { gold: Math.round(800 * Math.pow(1.6, n)), wood: 150 * (n + 1), stone: 150 * (n + 1) }, lvl: 2 + n };
  },
  expand(key) {
    const { cost, lvl } = this.expandCost();
    if (this.s.keeper.level < lvl) { this.toast(`Requires Keeper level ${lvl}`, 'bad'); return false; }
    if (!this.pay(cost)) return false;
    this.s.island.plots.push(key);
    this.s.stats.expanded++; this.addXP(50);
    this.toast('🗺️ Your island grows! New land claimed.', 'good');
    this.emit('change'); return true;
  },

  // ---------- dragons ----------
  dragon(id) { return this.s.dragons.find((d) => d.id === id); },
  stats(d) {
    const base = Genetics.baseStats(d.genes), st = STAGES[d.stage], out = {};
    for (const k of Object.keys(STATS)) out[k] = Math.round((base[k] * (1 + (d.level - 1) * 0.09) + d.trained[k]) * st.mult * (1 + 0.1 * d.empower));
    return out;
  },
  power(d) { const s = this.stats(d); return Math.round(s.str + s.spd + s.agi + s.pow * 1.2 + s.vit); },
  dXpNeed(d) { return Math.round(40 * Math.pow(d.level, 1.45)); },
  dragonXP(d, n) {
    d.xp += n;
    const cap = STAGES[d.stage].maxLevel;
    while (d.level < cap && d.xp >= this.dXpNeed(d)) {
      d.xp -= this.dXpNeed(d); d.level++;
      this.toast(`🐉 ${d.name} reached level ${d.level}!`, 'good');
    }
    if (d.level >= cap) d.xp = Math.min(d.xp, this.dXpNeed(d));
  },
  setGrowth(d, g) {
    d.growth = U.clamp(g, 0, 100);
    const ns = d.growth >= 100 ? 'adult' : d.growth >= 35 ? 'juvenile' : 'hatchling';
    if (ns !== d.stage) {
      d.stage = ns;
      DragonArt.clearCache(d.id);
      this.toast(`🎉 ${d.name} has grown into ${ns === 'adult' ? 'a fearsome adult' : 'a juvenile'}!`, 'good');
      this.addXP(ns === 'adult' ? 60 : 25);
      this.emit('grow', d);
    }
  },
  feedCost(d) { return { food: { hatchling: 25, juvenile: 60, adult: 120 }[d.stage] }; },
  away(d) { return !!(d.busy && d.busy.type === 'explore'); },
  awayMsg(d) { return d.busy.until > this.now() ? `${d.name} is out exploring — care for it when it gets back.` : `${d.name} is back — claim the expedition first.`; },
  feed(d) {
    if (this.away(d)) { this.toast(this.awayMsg(d), 'bad'); return false; }
    if (d.hunger >= 95) { this.toast(`${d.name} is full!`); return false; }
    if (!this.pay(this.feedCost(d))) return false;
    d.hunger = Math.min(100, d.hunger + 30); d.happy = Math.min(100, d.happy + 3);
    if (d.stage !== 'adult') this.setGrowth(d, d.growth + 8);
    this.dragonXP(d, 8); this.s.stats.fed++; this.addXP(3);
    this.emit('change'); return true;
  },
  pet(d) {
    if (this.away(d)) { this.toast(this.awayMsg(d), 'bad'); return false; }
    const left = 20000 - (this.now() - d.petAt);
    if (left > 0) { this.toast(`${d.name} wants a break (${U.fmtTime(left / 1000)}).`); return false; }
    d.petAt = this.now(); d.happy = Math.min(100, d.happy + 20); this.dragonXP(d, 3); this.addXP(1);
    this.emit('change'); return true;
  },
  treat(d) {
    if (this.away(d)) { this.toast(this.awayMsg(d), 'bad'); return false; }
    if (!this.pay({ crystal: 3 })) return false;
    d.hunger = Math.min(100, d.hunger + 20); d.happy = Math.min(100, d.happy + 20);
    if (d.stage !== 'adult') this.setGrowth(d, d.growth + 20);
    else this.dragonXP(d, 40);
    this.emit('change'); return true;
  },
  rename(d, name) { name = String(name || '').trim().slice(0, 18); if (name) { d.name = name; this.emit('change'); } },
  releaseValue(d) {
    const r = Genetics.rarity(d.genes), i = RARITY_ORDER.indexOf(r);
    return { gold: Math.round(RARITY[r].sell * (1 + d.level * 0.1) * STAGES[d.stage].mult), crystal: i * 3 + d.empower * 5 };
  },
  release(d) {
    if (d.busy) { this.toast(`${d.name} is busy.`, 'bad'); return; }
    if (this.s.dragons.length <= 1) { this.toast("You can't release your last dragon!", 'bad'); return; }
    this.gain(this.releaseValue(d));
    this.s.dragons = this.s.dragons.filter((x) => x !== d);
    this.toast(`${d.name} flies off into the wild. Farewell!`);
    this.emit('change');
  },
  empowerCost(d) { return { crystal: 20 * Math.pow(d.empower + 1, 2), gold: 1000 * (d.empower + 1) }; },
  empower(d) {
    if (d.stage !== 'adult') { this.toast('Only adults can be empowered.', 'bad'); return; }
    if (d.empower >= 5) { this.toast('Already at maximum power!'); return; }
    if (!this.pay(this.empowerCost(d))) return;
    d.empower++; DragonArt.clearCache(d.id); this.addXP(40);
    this.toast(`✨ ${d.name} surges with elemental power! (Tier ${d.empower})`, 'good');
    this.emit('change');
  },
  available(d) { return !d.busy; },

  // ---------- eggs & hatching ----------
  incubating() { return this.s.eggs.filter((e) => e.incubating); },
  incubate(id, silent) {
    const e = this.s.eggs.find((x) => x.id === id); if (!e || e.incubating) return;
    if (this.incubating().length >= this.hatcherySlots()) { if (!silent) this.toast('All hatchery slots are full. Upgrade your Hatchery!', 'bad'); return; }
    e.incubating = true; e.start = this.now();
    this.emit('change');
  },
  eggLeft(e) { return Math.max(0, (e.start + e.dur - this.now()) / 1000); },
  rushCost(e) { return { crystal: Math.max(1, Math.ceil(this.eggLeft(e) / 20)) }; },
  rush(e) { if (!this.pay(this.rushCost(e))) return; e.start = this.now() - e.dur; this.emit('change'); },
  hatch(id) {
    const e = this.s.eggs.find((x) => x.id === id);
    if (!e || !e.incubating || this.eggLeft(e) > 0) return null;
    if (this.s.dragons.length >= this.capacity()) { this.toast('Your roosts are full! Build or upgrade a Dragon Roost.', 'bad'); return null; }
    this.s.eggs = this.s.eggs.filter((x) => x !== e);
    const d = this.makeDragon(e.genes, 'hatchling');
    this.s.dragons.push(d);
    this.s.stats.hatched++; this.addXP(25);
    // auto-move nest eggs into free slots
    for (const n of this.s.eggs) if (!n.incubating) this.incubate(n.id, true);
    this.emit('change');
    return d;
  },
  addEgg(genes, origin) {
    const e = this.makeEgg(genes, origin);
    if (origin === 'ritual') e.dur = 20000;
    this.s.eggs.push(e);
    this.incubate(e.id, true);
    return e;
  },

  // ---------- breeding ----------
  breedCost() { return { gold: 300 + 50 * this.s.stats.bred, food: 250 }; },
  canBreed(a, b) {
    if (!this.count('breeding')) return 'Build a Breeding Cave first.';
    if (this.s.breeding) return 'The Breeding Cave is occupied.';
    if (!a || !b) return 'Choose two dragons.';
    if (a.stage !== 'adult' || b.stage !== 'adult') return 'Both dragons must be adults.';
    if (a.sex === b.sex) return 'You need one male and one female.';
    if (a.busy || b.busy) return 'One of the dragons is busy.';
    return null;
  },
  breed(a, b) {
    const err = this.canBreed(a, b); if (err) { this.toast(err, 'bad'); return false; }
    if (!this.pay(this.breedCost())) return false;
    const cave = this.s.island.buildings.find((x) => x.type === 'breeding');
    const dur = Math.max(25, 75 - cave.level * 8) * 1000;
    const genes = Genetics.breed(a.genes, b.genes);
    const until = this.now() + dur;
    this.s.breeding = { a: a.id, b: b.id, start: this.now(), dur, genes };
    a.busy = { type: 'breed', until }; b.busy = { type: 'breed', until };
    this.toast(`💞 ${a.name} and ${b.name} retreat into the Breeding Cave...`);
    this.emit('change'); return true;
  },

  // ---------- training ----------
  trainCost(d) { return { food: 30 + 12 * d.level, gold: 25 + 18 * d.level }; },
  trainDur(d) { return (12 + 2 * d.level) * 1000; },
  inTraining() { return this.s.dragons.filter((d) => d.busy && d.busy.type === 'train').length; },
  train(d, stat) {
    if (!this.count('training')) { this.toast('Build Training Grounds first.', 'bad'); return false; }
    if (d.stage === 'hatchling') { this.toast('Hatchlings are too young to train. Feed them to help them grow!', 'bad'); return false; }
    if (d.busy) { this.toast(`${d.name} is busy.`, 'bad'); return false; }
    if (d.energy < 15) { this.toast(`${d.name} is too tired to train.`, 'bad'); return false; }
    if (d.hunger < 20) { this.toast(`${d.name} is too hungry to train.`, 'bad'); return false; }
    if (this.inTraining() >= this.trainingSlots()) { this.toast('All training slots are in use. Upgrade Training Grounds!', 'bad'); return false; }
    if (!this.pay(this.trainCost(d))) return false;
    const tl = Math.max(...this.s.island.buildings.filter((b) => b.type === 'training').map((b) => b.level));
    d.energy -= 15; d.hunger = Math.max(0, d.hunger - 8);
    d.busy = { type: 'train', stat, until: this.now() + this.trainDur(d), gain: 2 + Math.floor(tl / 2) + (U.chance(0.4) ? 1 : 0) };
    this.emit('change'); return true;
  },

  // ---------- expeditions ----------
  regionLocked(r) { return this.s.keeper.level < r.lvl ? `Requires Keeper level ${r.lvl}` : null; },
  sendExpedition(regionId, dragonId) {
    const r = REGIONS.find((x) => x.id === regionId);
    const lock = this.regionLocked(r); if (lock) { this.toast(lock, 'bad'); return false; }
    const active = this.s.expeditions.length;
    if (active >= this.expeditionSlots()) { this.toast('No free expedition parties. Build or upgrade a Lookout Tower.', 'bad'); return false; }
    const cost = { food: 30 + r.lvl * 25 };
    let d = null;
    if (dragonId) {
      d = this.dragon(dragonId);
      if (!d || d.busy || d.stage === 'hatchling') { this.toast('That dragon cannot join.', 'bad'); return false; }
      if (d.energy < 20) { this.toast(`${d.name} is too tired.`, 'bad'); return false; }
    }
    if (!this.pay(cost)) return false;
    const dur = r.dur * 1000;
    if (d) { d.energy -= 20; d.busy = { type: 'explore', until: this.now() + dur }; }
    this.s.expeditions.push({ id: U.uid(), region: r.id, dragonId: d ? d.id : null, start: this.now(), dur, result: null });
    this.s.stats.expeditions++; this.addXP(10);
    this.emit('change'); return true;
  },
  rollExpedition(x) {
    const r = REGIONS.find((q) => q.id === x.region);
    const d = x.dragonId ? this.dragon(x.dragonId) : null;
    const pw = d ? this.power(d) : 0;
    const ratio = r.power ? pw / r.power : (d ? 1.5 : 1);
    let mult = d ? 1 + Math.min(1.2, ratio) * 0.5 : 1;
    let eggP = r.egg + (d ? 0.12 : 0) + (ratio >= 1 ? 0.08 : 0);
    if (r.power && !d) { mult *= 0.6; eggP *= 0.6; }
    if (r.power && d && ratio < 0.6) { mult *= 0.8; eggP *= 0.8; }
    const loot = {};
    for (const [k, [a, b]] of Object.entries(r.loot)) loot[k] = Math.round(U.randi(a, b) * mult);
    const res = { loot, egg: null, wild: null, dragonXP: d ? 20 + r.lvl * 12 : 0, story: null };
    if (U.chance(eggP)) res.egg = Genetics.randomGenes(r.el, U.chance(0.75) ? r.el : U.pick(ELEMENT_KEYS));
    if (U.chance(0.12 + (d ? 0.06 : 0))) res.wild = { genes: Genetics.randomGenes(r.el), stage: U.chance(0.7) ? 'juvenile' : 'adult', level: U.randi(1, 3 + r.lvl * 2) };
    const stories = {
      nature: ['Your party followed claw marks through ferns taller than a house.', 'Ancient trees groaned as something huge moved between them.'],
      earth: ['A rockslide revealed a hidden nesting ledge.', 'Your party found scorched bones in a canyon hollow.'],
      fire: ['Lava rivers glowed as your party crept past sleeping drakes.', 'Ash rained from the sky while you searched the caldera.'],
      water: ['Waves crashed against black sand as something surfaced offshore.', 'Tidepools glittered with shed scales.'],
      ice: ['A blizzard swept in, hiding a crevasse full of frozen eggs.', 'Something huge moved beneath the ice.'],
      storm: ['Lightning struck the spires a dozen times in a single breath.', 'Thunder answered your call from the clouds.'],
      shadow: ['Glowing eyes watched your party from the drowned trees.', 'The marsh went silent... then something roared.'],
      light: ['Golden wings blazed against the sun above the cliffs.', 'A radiant nest glimmered atop the highest spire.'],
    };
    res.story = U.pick(stories[r.el]);
    return res;
  },
  claimExpedition(id) {
    const x = this.s.expeditions.find((e) => e.id === id); if (!x || !x.result) return null;
    const res = x.result;
    this.gain(res.loot);
    const d = x.dragonId ? this.dragon(x.dragonId) : null;
    if (d) { d.busy = null; this.dragonXP(d, res.dragonXP); }
    if (res.egg) this.addEgg(res.egg, 'wild');
    this.s.expeditions = this.s.expeditions.filter((e) => e !== x);
    this.addXP(15);
    this.emit('change');
    return res;
  },
  tameCost(w) { return { food: 150 + w.level * 30 }; },
  tameChance(w) { return U.clamp(0.75 - w.level * 0.025 + (w.stage === 'juvenile' ? 0.1 : 0), 0.3, 0.9); },
  tame(w) {
    if (this.s.dragons.length >= this.capacity()) { this.toast('Your roosts are full!', 'bad'); return null; }
    if (!this.pay(this.tameCost(w))) return null;
    if (!U.chance(this.tameChance(w))) { this.toast('The wild dragon snapped at the offering and flew away...', 'bad'); return false; }
    const d = this.makeDragon(w.genes, w.stage);
    d.level = Math.min(w.level, STAGES[w.stage].maxLevel); d.happy = 50; d.hunger = 40;
    this.s.dragons.push(d); this.addXP(40);
    this.emit('change');
    return d;
  },

  // ---------- design / ritual ----------
  designCost(genes) {
    const c = { gold: 2000, crystal: 40 };
    if (genes.pattern === 4) c.crystal += 60;
    return c;
  },
  summonDesign(genes, name, sex) {
    if (!this.count('altar')) { this.toast('Build a Ritual Altar first.', 'bad'); return false; }
    if (!this.pay(this.designCost(genes))) return false;
    const e = this.addEgg(genes, 'ritual');
    e.name = name; e.sex = sex;
    this.s.stats.designed++; this.addXP(50);
    this.toast('✨ The altar blazes... a new egg appears in your hatchery!', 'good');
    this.emit('change'); return true;
  },

  // ---------- arena ----------
  // Battle outcome. A win grants XP and permanent "battle-hardened" stat points in the stat the
  // dragon relied on most; a loss leaves it injured (20 min, or 10 min after a forfeit).
  INJURY_MIN: 20, FORFEIT_MIN: 10,
  arenaReward(tier, win, d, info = {}) {
    const arena = this.s.island.buildings.find((b) => b.type === 'arena');
    const m = (1 + 0.15 * ((arena ? arena.level : 1) - 1)) * (win ? 1 : 0.12);
    const res = {}; for (const [k, v] of Object.entries(tier.reward)) res[k] = Math.max(win ? 1 : 0, Math.round(v * m));
    this.gain(res);
    const lvl0 = d.level, xp = win ? 30 + d.level * 6 : 10;
    this.dragonXP(d, xp);
    d.energy = Math.max(0, d.energy - 25);
    this.s.stats.battles++;
    const out = { res, xp, levelUp: d.level > lvl0 ? d.level : 0 };
    if (win) {
      this.s.stats.wins++; d.wins = (d.wins || 0) + 1; this.addXP(20);
      const usage = info.usage || {};
      const keys = Object.keys(STATS);
      const top = Math.max(0, ...keys.map((k) => usage[k] || 0));
      const stat = top > 0 ? U.pick(keys.filter((k) => (usage[k] || 0) === top)) : U.pick(keys);
      const pts = 1 + Math.floor(ARENA_TIERS.indexOf(tier) / 2);
      d.trained[stat] += pts;
      out.bonus = { stat, pts };
    } else {
      const mins = info.forfeit ? this.FORFEIT_MIN : this.INJURY_MIN;
      d.busy = { type: 'injured', until: this.now() + mins * 60000 };
      out.injured = mins;
    }
    this.emit('change');
    return out;
  },
  healCost(d) { return { crystal: Math.max(1, Math.ceil((d.busy.until - this.now()) / 300000)) }; },
  healNow(d) {
    if (!d.busy || d.busy.type !== 'injured') return false;
    if (!this.pay(this.healCost(d))) return false;
    d.busy = null; this.toast(`🩹 ${d.name} is patched up and ready to fight!`, 'good'); this.emit('change');
    return true;
  },

  // ---------- quests ----------
  activeQuests() { return QUESTS.filter((q) => !this.s.quests.includes(q.id)).slice(0, 3); },
  checkQuests() {
    for (const q of this.activeQuests()) {
      if (q.check(this.s)) {
        this.s.quests.push(q.id);
        this.gain(q.reward); this.addXP(25);
        this.toast(`📜 Quest complete: ${q.text}! Reward: ${Object.entries(q.reward).map(([k, v]) => RES[k].icon + ' ' + v).join(' ')}`, 'quest');
      }
    }
  },

  // ---------- passive income ----------
  dragonIncome() { return this.s.dragons.reduce((a, d) => a + (d.stage === 'adult' ? 4 : d.stage === 'juvenile' ? 2 : 1) * (1 + d.level * 0.15), 0); },

  // ---------- main tick ----------
  tick() {
    const s = this.s, now = this.now();
    const dt = Math.min(8 * 3600 * 1000, now - s.lastTick);
    if (dt <= 0) return;
    s.lastTick = now;
    const sec = dt / 1000;
    const beautyF = 1 / (1 + this.beauty() * 0.04);
    for (const d of s.dragons) {
      d.hunger = Math.max(0, d.hunger - sec / 8);
      d.happy = Math.max(0, d.happy - (sec / 12) * beautyF * (d.hunger < 20 ? 2 : 1));
      d.energy = Math.min(100, d.energy + sec / 4);
      if (d.stage !== 'adult' && d.hunger > 35 && d.happy > 35) this.setGrowth(d, d.growth + sec / 12);
      if (d.busy && d.busy.until <= now) {
        if (d.busy.type === 'train') {
          d.trained[d.busy.stat] += d.busy.gain;
          this.dragonXP(d, 25 + d.level * 4);
          s.stats.trained++; this.addXP(8);
          this.toast(`🏋️ ${d.name} finished ${TRAININGS[d.busy.stat].name}: +${d.busy.gain} ${STATS[d.busy.stat].name}`, 'good');
          d.busy = null;
        } else if (d.busy.type === 'breed' && !s.breeding) d.busy = null;
        else if (d.busy.type === 'injured') { d.busy = null; this.toast(`🩹 ${d.name} has healed and is ready to fight again!`, 'good'); }
      }
    }
    s.res.gold += this.dragonIncome() * sec / 60;
    // breeding completion
    if (s.breeding && s.breeding.start + s.breeding.dur <= now) {
      const br = s.breeding; s.breeding = null;
      for (const id of [br.a, br.b]) { const d = this.dragon(id); if (d) d.busy = null; }
      this.addEgg(br.genes, 'bred');
      s.stats.bred++; this.addXP(40);
      this.toast(`🥚 A new egg! ${Genetics.species(br.genes)} (${RARITY[Genetics.rarity(br.genes)].name}) — check your Hatchery.`, 'good');
      this.emit('change');
    }
    // expedition completion
    for (const x of s.expeditions) {
      if (!x.result && x.start + x.dur <= now) {
        x.result = this.rollExpedition(x);
        const r = REGIONS.find((q) => q.id === x.region);
        this.toast(`🧭 Your expedition returned from ${r.name}!${x.result.egg ? ' They found an egg!' : ''}`, 'good');
        this.emit('change');
      }
    }
    // trees regrow
    if (now > s.nextTree) {
      s.nextTree = now + U.rand(60000, 120000);
      const treeN = Object.values(s.island.obstacles).filter((o) => o !== 'rock').length;
      if (treeN < 40) {
        for (let tries = 0; tries < 20; tries++) {
          const x = U.randi(0, N - 1), y = U.randi(0, N - 1);
          if (this.isLand(x, y) && !this.buildingAt(x, y) && !s.island.obstacles[x + ',' + y]) { s.island.obstacles[x + ',' + y] = U.chance(0.3) ? 'pine' : 'tree'; break; }
        }
      }
    }
    this.checkQuests();
  },
};
