// ---------- Arena battles ----------
const Battle = {
  rivals: {},

  // Generate rival keepers for a tier (cached until a fight happens)
  opponents(tier) {
    if (this.rivals[tier.id]) return this.rivals[tier.id];
    const list = [];
    for (let i = 0; i < 3; i++) {
      const lvl = U.randi(tier.lvl[0], tier.lvl[1]);
      const g = Genetics.randomGenes();
      const stage = lvl <= 4 && U.chance(0.5) ? 'juvenile' : 'adult';
      const d = Game.makeDragon(g, stage);
      d.level = Math.min(lvl, STAGES[stage].maxLevel);
      const pts = Math.round(lvl * 2.2);
      for (let k = 0; k < pts; k++) d.trained[U.pick(Object.keys(STATS))] += 1;
      if (lvl > 20) d.empower = Math.min(5, Math.floor((lvl - 18) / 4));
      d.id = 'rival_' + U.uid();
      list.push({ keeper: U.pick(RIVAL_NAMES), dragon: d });
    }
    this.rivals[tier.id] = list;
    return list;
  },

  // ----- Status effects: each element's breath leaves its mark -----
  // turns count down at the end of every round, so 3 = the rest of this round + 2 more
  EFFECTS: {
    fire:   { id: 'burn',     icon: '🔥', name: 'Burn',      short: 'Burns',          turns: 3, on: 'foe',  desc: 'Loses 5% max HP each round.' },
    ice:    { id: 'chill',    icon: '❄️', name: 'Chilled',   short: 'Chills',         turns: 3, on: 'foe',  desc: 'Always acts last and cannot dodge.' },
    storm:  { id: 'shock',    icon: '⚡', name: 'Shock',     short: 'Drains stamina', turns: 0, on: 'foe',  desc: 'Loses 35 stamina at once.' },
    water:  { id: 'drench',   icon: '💧', name: 'Drenched',  short: 'Weakens breath', turns: 3, on: 'foe',  desc: 'Breath and Fury deal 35% less damage.' },
    earth:  { id: 'armor',    icon: '🪨', name: 'Stoneskin', short: 'Armors you',     turns: 3, on: 'self', desc: 'Takes 25% less damage.' },
    nature: { id: 'regrow',   icon: '🌿', name: 'Regrowth',  short: 'Heals you',      turns: 0, on: 'self', desc: 'Heals 35% of the damage dealt.' },
    shadow: { id: 'fear',     icon: '🌑', name: 'Terrified', short: 'Terrifies',      turns: 3, on: 'foe',  desc: '30% chance to miss attacks.' },
    light:  { id: 'radiance', icon: '☀️', name: 'Radiance',  short: 'Cleanses you',   turns: 0, on: 'self', desc: 'Heals 5% max HP and removes bad effects.' },
  },
  BAD: ['burn', 'chill', 'drench', 'fear'],
  effectById(id) { return Object.values(this.EFFECTS).find((e) => e.id === id); },

  fighter(d) {
    const s = Game.stats(d);
    const max = Math.round(40 + s.vit * 6 + d.level * 4);
    return { d, s, hp: max, max, stamina: 50, fury: 0, guard: false, guardCd: 0, status: {}, fx: new DragonArt.FX(d.genes.e1), roar: 0, lunge: 0, shake: 0, flash: 0 };
  },

  // breath multiplier against a dragon (both of its elements count); claws ignore elements
  advantage(atkEl, defD) {
    let m = 1;
    for (const e of new Set([defD.genes.e1, defD.genes.e2])) m *= matchup(atkEl, e);
    return U.clamp(m, 0.25, 2.2);
  },
  advLabel(m) {
    const x = '×' + (Math.round(m * 100) / 100);
    if (m >= 1.45) return { cls: 'good', text: `Super effective ${x}` };
    if (m > 1.05) return { cls: 'good', text: `Strong ${x}` };
    if (m <= 0.45) return { cls: 'bad', text: `Barely works ${x}` };
    if (m < 0.95) return { cls: 'bad', text: `Resisted ${x}` };
    return { cls: '', text: 'Normal ×1' };
  },
  bestBreath(f, foe) { return Math.max(...[...new Set([f.d.genes.e1, f.d.genes.e2])].map((e) => this.advantage(e, foe.d || foe))); },

  // chance that a Claw Strike lands a second, quicker slash (faster dragons only)
  doubleChance(att, def) { return U.clamp((att.s.spd / Math.max(1, def.s.spd) - 1) * 0.8, 0, 0.35); },

  moves(f) {
    const g = f.d.genes;
    const m = [{ id: 'claw', name: 'Claw Strike', icon: '🗡️', desc: 'Physical attack (Strength). +10 stamina. Faster dragons may strike twice.' }];
    for (const el of [...new Set([g.e1, g.e2])]) {
      const ef = this.EFFECTS[el];
      m.push({ id: 'breath', el, name: `${ELEMENTS[el].name} Breath`, icon: ELEMENTS[el].icon, cost: 30, effect: ef, desc: `Elemental attack (Breath). Costs 30 stamina. ${ef.name}: ${ef.desc}` });
    }
    m.push({ id: 'roar', name: 'Roar', icon: '📣', desc: 'Build up: +30 Fury and +15 stamina. Best while the rival is guarding.' });
    m.push({ id: 'guard', name: 'Guard', icon: '🛡️', desc: 'Always goes first. Blocks half the damage you take this round and blocks breath effects. Counter-attacks whatever hits you, hardest against claws. A successful block also restores stamina and a little HP. Can\'t be used two rounds in a row.' });
    m.push({ id: 'fury', name: 'Fury', icon: '💥', desc: 'Devastating attack. Requires a full Fury meter.', fury: true });
    return m;
  },
  usable(f, m) {
    if (m.cost && f.stamina < m.cost) return false;
    if (m.fury && f.fury < 100) return false;
    if (m.id === 'guard' && f.guardCd) return false;
    return true;
  },

  // who acts first this round: Guard always first, a chilled dragon always last, otherwise Speed
  meFirst(me, mv, foe, fm) {
    const pri = (f, m) => (m.id === 'guard' ? 2 : 0) - (f.status.chill ? 1 : 0);
    const a = pri(me, mv), b = pri(foe, fm);
    if (a !== b) return a > b;
    return me.s.spd * U.rand(0.9, 1.1) >= foe.s.spd * U.rand(0.9, 1.1);
  },

  resolve(att, def, mv) {
    const r = { mv, dmg: 0, miss: false, text: '', adv: 1, notes: [] };
    if (mv.id === 'guard') {
      att.guard = true; att.stamina = Math.min(100, att.stamina + 10);
      r.text = `${att.d.name} braces for impact.`;
      return r;
    }
    if (mv.id === 'roar') {
      att.fury = Math.min(100, att.fury + 30); att.stamina = Math.min(100, att.stamina + 15);
      r.text = `${att.d.name} lets out a thunderous roar, building its fury!`;
      return r;
    }
    if (mv.id === 'breath' && att.stamina < 30) {
      r.miss = true; r.fizzle = true;
      r.text = `${att.d.name} is too drained — the ${ELEMENTS[mv.el].name.toLowerCase()} breath fizzles out!`;
      return r;
    }
    let dodge = U.clamp(0.06 + (def.s.agi - att.s.agi) * 0.006, 0.03, 0.28);
    if (def.status.chill) dodge = 0;
    if (att.status.fear && mv.id !== 'fury' && U.chance(0.3)) {
      r.miss = true; r.text = `${att.d.name} hesitates in fear and misses!`;
      if (mv.id === 'claw') att.stamina = Math.min(100, att.stamina + 10);
      if (mv.id === 'breath') att.stamina -= 30;
      return r;
    }
    let dmg;
    if (mv.id === 'claw') {
      att.stamina = Math.min(100, att.stamina + 10);
      if (U.chance(dodge)) { r.miss = true; r.text = `${def.d.name} dodged ${att.d.name}'s claws!`; return r; }
      const hit = () => att.s.str * U.rand(0.85, 1.15) * 1.45 - def.s.vit * 0.2;
      dmg = hit();
      if (U.chance(this.doubleChance(att, def))) { dmg += hit() * 0.5; r.double = true; }
    } else if (mv.id === 'breath') {
      att.stamina -= 30;
      if (U.chance(dodge * 0.6)) { r.miss = true; r.text = `${def.d.name} evaded the ${ELEMENTS[mv.el].name.toLowerCase()} blast!`; return r; }
      r.adv = this.advantage(mv.el, def.d);
      dmg = att.s.pow * U.rand(0.9, 1.15) * 1.6 * r.adv - def.s.vit * 0.15;
      if (att.status.drench) dmg *= 0.65;
    } else if (mv.id === 'fury') {
      att.fury = 0;
      dmg = Math.max(att.s.str, att.s.pow) * 2.6 * U.rand(0.95, 1.1);
      if (att.status.drench) dmg *= 0.65;
    }
    if (U.chance(0.08)) { dmg *= 1.5; r.crit = true; }
    const guarded = def.guard;
    if (guarded) dmg *= 0.5;
    if (def.status.armor) dmg *= 0.75;
    dmg = Math.max(1, Math.round(dmg));
    def.hp = Math.max(0, def.hp - dmg);
    att.fury = Math.min(100, att.fury + 14); def.fury = Math.min(100, def.fury + 20);
    r.dmg = dmg;
    r.text = `${att.d.name} used ${mv.name}${r.double ? ' and struck twice' : ''} for ${dmg} damage${r.crit ? ' — CRITICAL HIT!' : '.'}` + (r.adv > 1.01 ? ' It\'s super effective!' : r.adv < 0.99 ? ' Not very effective...' : '');
    if (guarded) {
      // a successful block pays off: stamina and a little healing on top of the counter
      const heal = Math.round(def.max * 0.06); def.hp = Math.min(def.max, def.hp + heal); def.stamina = Math.min(100, def.stamina + 15);
      r.notes.push(`${def.d.name}'s guard absorbs half the blow (+${heal} HP).`);
    }
    // a guarded hit is answered with a counter-attack (hardest against claws, which come in close)
    if (guarded && def.hp > 0) {
      const c = Math.max(1, Math.round(Math.max(def.s.str, def.s.pow) * U.rand(0.85, 1.1) * (mv.id === 'claw' ? 0.9 : 0.55) - att.s.vit * 0.2));
      att.hp = Math.max(0, att.hp - c); def.fury = Math.min(100, def.fury + 10);
      r.counter = c; r.notes.push(`${def.d.name} counters for ${c} damage!`);
    }
    // breath side effects (a guard deflects them)
    if (mv.id === 'breath') {
      const ef = this.EFFECTS[mv.el];
      if (guarded && ef.on === 'foe') r.notes.push(`The guard shrugs off the ${ELEMENTS[mv.el].name.toLowerCase()} breath's effect.`);
      else r.notes.push(this.applyEffect(ef, att, def, dmg));
    }
    return r;
  },

  applyEffect(ef, att, def, dmg) {
    switch (ef.id) {
      case 'shock': { const lost = Math.min(def.stamina, 35); def.stamina -= lost; return `⚡ ${def.d.name} is shocked and loses ${lost} stamina!`; }
      case 'regrow': { const h = Math.round(dmg * 0.35); att.hp = Math.min(att.max, att.hp + h); return `🌿 ${att.d.name} regrows ${h} HP.`; }
      case 'radiance': {
        const h = Math.round(att.max * 0.05); att.hp = Math.min(att.max, att.hp + h);
        const had = this.BAD.filter((k) => att.status[k]); had.forEach((k) => delete att.status[k]);
        return `☀️ ${att.d.name} glows and heals ${h} HP${had.length ? ', shaking off every bad effect' : ''}.`;
      }
      case 'armor': att.status.armor = ef.turns; return `🪨 ${att.d.name}'s hide hardens into stone!`;
      default: def.status[ef.id] = ef.turns; return `${ef.icon} ${def.d.name} is ${ef.id === 'burn' ? 'burning' : ef.name.toLowerCase()}!`;
    }
  },

  // end of a round: burns tick, effects count down, guards drop
  endRound(f) {
    const out = [];
    if (f.status.burn && f.hp > 0) {
      const b = Math.max(1, Math.round(f.max * 0.05)); f.hp = Math.max(0, f.hp - b);
      out.push(`🔥 ${f.d.name} takes ${b} burn damage.`);
    }
    for (const k of Object.keys(f.status)) { if (--f.status[k] <= 0) delete f.status[k]; }
    f.guardCd = f.guard ? 1 : 0;
    f.guard = false;
    f.stamina = Math.min(100, f.stamina + 5);
    return out;
  },

  // The rival plans its move at the start of each round, and the plan is shown to the player.
  ai(f, foe) {
    const mv = this.moves(f).filter((m) => this.usable(f, m));
    const pick = (id) => mv.find((m) => m.id === id);
    // save the big hit for when the opponent can't guard
    if (pick('fury') && (foe.guardCd || U.chance(0.35))) return pick('fury');
    // expecting a big hit? brace for it
    if (pick('guard') && foe.fury >= 100 && U.chance(0.6)) return pick('guard');
    if (pick('guard') && !foe.guardCd && U.chance(0.12)) return pick('guard');
    const br = mv.filter((m) => m.id === 'breath').sort((a, b) => this.advantage(b.el, foe.d) - this.advantage(a.el, foe.d));
    const best = br[0];
    if (best) {
      const adv = this.advantage(best.el, foe.d), ef = best.effect;
      const fresh = ef.on === 'self' || !foe.status[ef.id] || ef.turns === 0;
      // a resisted breath isn't worth the stamina: claw instead most of the time
      if (adv < 0.8 && U.chance(0.75)) return pick('claw');
      if (foe.guardCd || adv > 1.01 || (fresh && U.chance(0.5)) || U.chance(0.2)) return best;
    }
    if (pick('guard') && f.hp < f.max * 0.35 && U.chance(0.35)) return pick('guard');
    if (pick('guard') && f.stamina < 30 && U.chance(0.3)) return pick('guard');
    if (f.fury >= 50 && U.chance(0.2)) return pick('roar');
    return pick('claw');
  },
  intentText(m) {
    switch (m.id) {
      case 'claw': return '🗡️ Sharpening its claws';
      case 'breath': return `${m.icon} Drawing in a ${ELEMENTS[m.el].name.toLowerCase()} breath`;
      case 'guard': return '🛡️ Bracing to guard';
      case 'roar': return '📣 Gathering itself to roar';
      case 'fury': return '💥 Unleashing its FURY!';
    }
    return '';
  },
};
