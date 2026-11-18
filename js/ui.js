// ---------- User interface ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

const UI = {
  screen: null, params: {}, anims: [], sig: '',

  // ---------- panel management ----------
  open(name, params = {}) {
    const sc = this.screens[name]; if (!sc) return;
    this.anims = this.anims.filter((a) => a.persistent);
    this.screen = name; this.params = params;
    const wrap = $('#panelWrap'), panel = $('#panel');
    panel.className = 'panel ' + (sc.size || '');
    $('#panelTitle').innerHTML = typeof sc.title === 'function' ? sc.title(params) : sc.title;
    wrap.classList.remove('hidden');
    $('#panelClose').classList.toggle('hidden', !!sc.modal);
    this.render();
  },
  render() {
    const sc = this.screens[this.screen]; if (!sc) return;
    const body = $('#panelBody');
    this.anims = this.anims.filter((a) => a.persistent);
    sc.render(body, this.params);
    this.sig = sc.sig ? sc.sig(this.params) : '';
    this.paintPortraits(body);
  },
  close() {
    const sc = this.screens[this.screen];
    if (sc && sc.onClose) sc.onClose();
    this.screen = null; this.anims = this.anims.filter((a) => a.persistent);
    $('#panelWrap').classList.add('hidden');
    $('#panelBody').innerHTML = '';
  },
  tick() {
    if (!this.screen) return;
    const sc = this.screens[this.screen];
    if (sc.sig) { const s = sc.sig(this.params); if (s !== this.sig) { const st = $('#panelBody').scrollTop; this.render(); $('#panelBody').scrollTop = st; return; } }
    if (sc.tick) sc.tick($('#panelBody'), this.params);
  },
  anim(cv, fn, persistent) { this.anims.push({ cv, fn, persistent }); },
  runAnims(t, dt) {
    this.anims = this.anims.filter((a) => a.cv.isConnected);
    for (const a of this.anims) {
      const w = a.cv.clientWidth, h = a.cv.clientHeight; if (!w || !h) continue;
      const ctx = U.fitCanvas(a.cv, w, h);
      ctx.clearRect(0, 0, w, h);
      a.fn(ctx, t, dt, w, h);
    }
  },
  paintPortraits(root) {
    for (const cv of $$('canvas[data-portrait]', root)) {
      const d = Game.dragon(cv.dataset.portrait) || (this.tempDragons || {})[cv.dataset.portrait];
      if (!d) continue;
      const w = cv.clientWidth || +cv.getAttribute('width'), h = cv.clientHeight || +cv.getAttribute('height');
      const ctx = U.fitCanvas(cv, w, h);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(DragonArt.portrait(d, w, h), 0, 0, w, h);
    }
  },
  bind(root, actions) {
    root.onclick = (e) => {
      const el = e.target.closest('[data-act]');
      if (!el || !root.contains(el) || el.disabled) return;
      const fn = actions[el.dataset.act];
      if (fn) fn(el.dataset, el, e);
    };
  },

  // ---------- small helpers ----------
  bar(v, max, cls = '', label = '') {
    const p = U.clamp(v / max * 100, 0, 100);
    return `<div class="bar ${cls}"><div class="fill" style="width:${p}%"></div><span>${label}</span></div>`;
  },
  rarityTag(g) { const r = Genetics.rarity(g); return `<span class="rarity" style="--rc:${RARITY[r].color}">${RARITY[r].name}</span>`; },
  elTags(g) { return [...new Set([g.e1, g.e2])].map((e) => `<span class="el el-${e}">${ELEMENTS[e].icon} ${ELEMENTS[e].name}</span>`).join(''); },
  sexIcon(s) { return s === 'male' ? '<span class="sex m" title="Male">♂</span>' : '<span class="sex f" title="Female">♀</span>'; },
  matchupChart() {
    const cell = (v) => `<td class="${v > 1.05 ? 'good' : v < 0.95 ? 'bad' : ''}">${v === 1 ? '·' : '×' + v}</td>`;
    return `<table class="mchart"><tr><th></th>${ELEMENT_KEYS.map((e) => `<th title="${ELEMENTS[e].name}">${ELEMENTS[e].icon}</th>`).join('')}</tr>${ELEMENT_KEYS.map((a) => `<tr><th title="${ELEMENTS[a].name} breath">${ELEMENTS[a].icon}</th>${ELEMENT_KEYS.map((d) => cell(matchup(a, d))).join('')}</tr>`).join('')}</table>`;
  },
  busyText(d) {
    if (!d.busy) return '';
    const left = Math.max(0, (d.busy.until - Game.now()) / 1000);
    if (d.busy.type === 'train') return `🏋️ Training ${STATS[d.busy.stat].name} · ${U.fmtTime(left)}`;
    if (d.busy.type === 'breed') return `💞 In the Breeding Cave · ${U.fmtTime(left)}`;
    if (d.busy.type === 'explore') return left > 0 ? `🧭 On expedition · ${U.fmtTime(left)}` : '🧭 Returned — claim the expedition';
    if (d.busy.type === 'injured') return `🩹 Injured — resting · ${U.fmtTime(left)}`;
    return '';
  },
  dragonCard(d, opts = {}) {
    const sel = opts.selected ? ' selected' : '';
    const dis = opts.disabled ? ' disabled' : '';
    return `<div class="dcard${sel}${dis}" data-act="${opts.act || 'openDragon'}" data-id="${d.id}">
      <canvas data-portrait="${d.id}" width="200" height="130"></canvas>
      <div class="dc-name">${this.sexIcon(d.sex)} ${U.esc(d.name)}</div>
      <div class="dc-sub">${Genetics.species(d.genes)}</div>
      <div class="dc-meta">${this.rarityTag(d.genes)} <span>${STAGES[d.stage].name}</span> <span>Lv ${d.level}</span> <span title="Power">⚡${Game.power(d)}</span></div>
      ${d.busy ? `<div class="dc-busy">${this.busyText(d)}</div>` : ''}
      ${opts.extra || ''}
    </div>`;
  },
  confirm(html, yes, yesLabel = 'Confirm') {
    const m = $('#confirm');
    m.innerHTML = `<div class="confirm-box">${html}<div class="row end"><button class="btn ghost" data-c="no">Cancel</button><button class="btn gold" data-c="yes">${yesLabel}</button></div></div>`;
    m.classList.remove('hidden');
    m.onclick = (e) => {
      const b = e.target.closest('[data-c]'); if (!b && e.target !== m) return;
      m.classList.add('hidden');
      if (b && b.dataset.c === 'yes') yes();
    };
  },
  toast({ msg, type }) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.innerHTML = msg;
    $('#toasts').prepend(el);
    setTimeout(() => el.classList.add('out'), 4200);
    setTimeout(() => el.remove(), 4800);
    while ($('#toasts').children.length > 3) $('#toasts').lastChild.remove();
  },

  // ---------- HUD ----------
  buildHUD() {
    $('#res').innerHTML = Object.keys(RES).map((k) => `<div class="chip" title="${RES[k].name}"><b>${RES[k].icon}</b><span id="r-${k}">0</span><small id="rr-${k}"></small></div>`).join('');
    const dock = [
      ['build', '🏗️', 'Build'], ['dragons', '🐉', 'Dragons'], ['hatchery', '🥚', 'Hatchery'], ['breed', '💞', 'Breed'],
      ['train', '🏋️', 'Train'], ['explore', '🧭', 'Explore'], ['arena', '⚔️', 'Arena'], ['forge', '✨', 'Design'],
    ];
    $('#dock').innerHTML = dock.map(([id, ic, label]) => `<button class="dock-btn" data-open="${id}"><span class="ic">${ic}</span><span class="lb">${label}</span><i class="badge hidden" id="badge-${id}"></i></button>`).join('');
    $('#dock').onclick = (e) => { const b = e.target.closest('[data-open]'); if (b) this.open(b.dataset.open); };
    $('#hudKeeper').onclick = () => this.open('menu');
    $('#btnCollect').onclick = () => Game.collectAll();
    $('#btnQuests').onclick = () => this.open('quests');
    $('#btnMenu').onclick = () => this.open('menu');
    $('#modeCancel').onclick = () => Island.cancel();
    $('#panelClose').onclick = () => this.close();
    $('#panelWrap').onclick = (e) => { if (e.target.id === 'panelWrap' && !(this.screens[this.screen] || {}).modal) this.close(); };
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.screen && !(this.screens[this.screen] || {}).modal) this.close(); });
    Game.on('toast', (t) => this.toast(t));
    Game.on('mode', (m) => this.updateMode(m));
    Game.on('levelup', () => this.drawKeeper());
    this.drawKeeper();
  },
  drawKeeper() {
    const cv = $('#keeperPic'); const ctx = U.fitCanvas(cv, 46, 46);
    ctx.clearRect(0, 0, 46, 46);
    KeeperArt.draw(ctx, Game.s.keeper, -2, 2, 50);
  },
  rates() {
    const r = { gold: Game.dragonIncome(), food: 0, wood: 0, stone: 0, crystal: 0 };
    for (const b of Game.s.island.buildings) { const x = Game.rate(b); if (x) for (const [k, v] of Object.entries(x)) r[k] += v; }
    return r;
  },
  updateHUD() {
    const s = Game.s, rates = this.rates();
    for (const k of Object.keys(RES)) {
      $('#r-' + k).textContent = U.fmt(s.res[k]);
      $('#rr-' + k).textContent = rates[k] ? `+${U.fmt(rates[k])}/m` : '';
    }
    const k = s.keeper;
    $('#keeperName').textContent = k.name;
    $('#keeperLvl').textContent = 'Lv ' + k.level;
    $('#keeperXp').style.width = (k.xp / Game.xpNeed(k.level) * 100) + '%';
    const badge = (id, n) => { const b = $('#badge-' + id); b.textContent = n; b.classList.toggle('hidden', !n); };
    badge('hatchery', Game.incubating().filter((e) => Game.eggLeft(e) <= 0).length);
    badge('explore', s.expeditions.filter((x) => x.result).length);
    badge('breed', s.breeding && s.breeding.start + s.breeding.dur <= Game.now() ? 1 : 0);
    badge('dragons', s.dragons.filter((d) => d.hunger < 25).length);
    const qs = Game.activeQuests();
    $('#questTracker').innerHTML = qs.length ? `<div class="qt-title">📜 Quests</div>` + qs.map((q) => `<div class="qt-item">◆ ${q.text}<small>${Object.entries(q.reward).map(([k2, v]) => RES[k2].icon + v).join(' ')}</small></div>`).join('') : '';
  },
  updateMode(m) {
    const bar = $('#modeBar');
    if (m === 'view') { bar.classList.add('hidden'); return; }
    const txt = m === 'build' ? `Placing <b>${BUILDINGS[Island.st.buildType].name}</b> — click a green spot. ${BUILDINGS[Island.st.buildType].beauty ? 'Keep clicking to place more.' : ''}` :
      m === 'move' ? `Moving <b>${BUILDINGS[Island.st.moving.type].name}</b> — click its new location.` : 'Choose a highlighted plot of land to claim.';
    $('#modeText').innerHTML = txt;
    bar.classList.remove('hidden');
  },

  openDragon(id) { this.open('dragon', { id }); },
  buildingInfo(b) { this.open('building', { id: b.id }); },
  confirmExpand(e) {
    const { cost, lvl } = Game.expandCost();
    const locked = Game.s.keeper.level < lvl;
    this.confirm(`<h3>🗺️ Claim new land</h3><p>Expand your island by ${e.land} tiles of wild land.</p><p>${Game.costStr(cost)}</p>${locked ? `<p class="warn">Requires Keeper level ${lvl}</p>` : ''}`, () => {
      if (Game.expand(e.key)) { if (!Game.expandable().length) Island.cancel(); }
    }, 'Claim Land');
  },

  // ---------- reusable dragon forge (designer) ----------
  forgeHTML(intro) {
    const f = this.forge;
    const elBtns = (slot) => ELEMENT_KEYS.map((e) => `<button class="elbtn ${f.genes[slot] === e ? 'on' : ''}" data-fact="el" data-slot="${slot}" data-el="${e}" title="${ELEMENTS[e].name}">${ELEMENTS[e].icon}</button>`).join('');
    const rng = (key, label, min, max, step, val, cls = '') => `<label class="rng ${cls}"><span>${label}</span><input type="range" data-g="${key}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`;
    const g = f.genes;
    return `<div class="forge">
      <div class="forge-view">
        <canvas class="forge-canvas"></canvas>
        <div class="forge-species"><b id="fSpecies"></b> <span id="fRarity"></span></div>
        <div class="row center"><button class="btn" data-fact="roar">🔥 Roar</button><button class="btn" data-fact="random">🎲 Randomize</button><button class="btn" data-fact="stage">👁️ <span id="fStage">Adult</span></button></div>
      </div>
      <div class="forge-controls">
        <div class="frow"><label class="txt"><span>Name</span><input id="fName" maxlength="18" value="${U.esc(f.name)}"></label>
          <div class="seg"><button data-fact="sex" data-v="male" class="${f.sex === 'male' ? 'on' : ''}">♂ Male</button><button data-fact="sex" data-v="female" class="${f.sex === 'female' ? 'on' : ''}">♀ Female</button></div></div>
        <div class="fsec">Primary element <small>(body & breath)</small></div><div class="elrow">${elBtns('e1')}</div>
        <div class="fsec">Secondary element <small>(hybrid species)</small></div><div class="elrow">${elBtns('e2')}</div>
        <div class="fsec">Colors <button class="link" data-fact="elcolors">reset to element colors</button></div>
        <div class="grid2">
          ${rng('body.0', 'Scale hue', 0, 360, 1, g.body[0], 'hue')}${rng('body.2', 'Scale shade', 8, 80, 1, g.body[2], 'shade')}
          ${rng('belly.0', 'Belly hue', 0, 360, 1, g.belly[0], 'hue')}${rng('belly.2', 'Belly shade', 15, 92, 1, g.belly[2], 'shade')}
          ${rng('wing.0', 'Wing hue', 0, 360, 1, g.wing[0], 'hue')}${rng('wing.2', 'Wing shade', 8, 80, 1, g.wing[2], 'shade')}
          ${rng('horn.0', 'Horn hue', 0, 360, 1, g.horn[0], 'hue')}${rng('horn.2', 'Horn shade', 5, 95, 1, g.horn[2], 'shade')}
          ${rng('eye', 'Eye glow', 0, 360, 1, g.eye, 'hue')}${rng('body.1', 'Scale vividness', 5, 95, 1, g.body[1])}
        </div>
        <div class="fsec">Body</div>
        <div class="grid2">
          ${rng('build', 'Build (slim → bulky)', 0, 1, 0.01, g.build)}${rng('neck', 'Neck length', 0, 1, 0.01, g.neck)}
          ${rng('tail', 'Tail length', 0, 1, 0.01, g.tail)}${rng('wingSpan', 'Wingspan', 0, 1, 0.01, g.wingSpan)}
          ${rng('hornLen', 'Horn length', 0, 1, 0.01, g.hornLen)}${rng('spikes', 'Spikes', 0, 1, 0.01, g.spikes)}
        </div>
        <div class="grid2">
          <label class="sel"><span>Horns</span><select data-g="hornType">${HORN_TYPES.map((h, i) => `<option value="${i}" ${g.hornType === i ? 'selected' : ''}>${h}</option>`).join('')}</select></label>
          <label class="sel"><span>Markings</span><select data-g="pattern">${PATTERNS.map((p, i) => `<option value="${i}" ${g.pattern === i ? 'selected' : ''}>${p}${i === 4 ? (intro ? ' (locked)' : ' (+60 💎, rarer)') : ''}</option>`).join('')}</select></label>
          <label class="chk"><input type="checkbox" data-g="frill" ${g.frill ? 'checked' : ''}> Cheek frills</label>
        </div>
      </div>
    </div>`;
  },
  mountForge(root, intro) {
    const f = this.forge;
    const cv = $('.forge-canvas', root);
    const fx = new DragonArt.FX(f.genes.e1);
    f.fx = fx; f.roar = 0;
    const stages = ['adult', 'juvenile', 'hatchling'];
    f.stageIdx = f.stageIdx || 0;
    const upd = () => {
      $('#fSpecies', root).textContent = Genetics.species(f.genes);
      $('#fRarity', root).innerHTML = this.rarityTag(f.genes);
      fx.el = f.genes.e1;
      if (this.onForgeChange) this.onForgeChange();
    };
    upd();
    this.anim(cv, (ctx, t, dt, w, h) => {
      // backdrop
      const bg = ctx.createRadialGradient(w / 2, h * 0.7, 10, w / 2, h * 0.6, w * 0.7);
      bg.addColorStop(0, 'rgba(255,255,255,0.08)'); bg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      f.roar = Math.max(0, f.roar - dt * 0.6);
      fx.update(dt);
      const d = { id: 'forge', stage: stages[f.stageIdx], genes: f.genes, empower: 0 };
      DragonArt.draw(ctx, d, { x: w * 0.52, y: h * 0.86, scale: Math.min(w / 760, h / 600), t, roar: Math.min(1, f.roar * 1.5), snarl: true, fx });
    });
    root.addEventListener('input', (e) => {
      const el = e.target; if (!el.dataset.g) return;
      const path = el.dataset.g.split('.');
      let v = el.type === 'checkbox' ? (el.checked ? 1 : 0) : parseFloat(el.value);
      if (path[0] === 'pattern' && v === 4 && intro) { el.value = f.genes.pattern; this.toast({ msg: 'Glowing Veins can be summoned later at the Ritual Altar.', type: 'bad' }); return; }
      if (path.length === 2) f.genes[path[0]][+path[1]] = v; else f.genes[path[0]] = v;
      upd();
    });
    $('#fName', root).addEventListener('input', (e) => { f.name = e.target.value; });
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fact]'); if (!b) return;
      const a = b.dataset.fact;
      if (a === 'roar') { f.roar = 1.6; fx.breathe(1.6); }
      if (a === 'random') { const keep = { name: f.name, sex: f.sex }; f.genes = Genetics.randomGenes(); if (intro && f.genes.pattern === 4) f.genes.pattern = 1; Object.assign(f, keep); this.remountForge(root, intro); return; }
      if (a === 'stage') { f.stageIdx = (f.stageIdx + 1) % 3; $('#fStage', root).textContent = STAGES[stages[f.stageIdx]].name; }
      if (a === 'sex') { f.sex = b.dataset.v; $$('[data-fact="sex"]', root).forEach((x) => x.classList.toggle('on', x === b)); }
      if (a === 'el') {
        f.genes[b.dataset.slot] = b.dataset.el;
        if (b.dataset.slot === 'e1') this.applyElementColors(f.genes);
        this.remountForge(root, intro); return;
      }
      if (a === 'elcolors') { this.applyElementColors(f.genes); this.remountForge(root, intro); return; }
      upd();
    });
  },
  remountForge(root, intro) {
    const holder = $('.forge-holder', root) || root;
    const fresh = holder.cloneNode(false);
    holder.replaceWith(fresh);
    fresh.innerHTML = this.forgeHTML(intro);
    this.mountForge(fresh, intro);
    const sIdx = this.forge.stageIdx; $('#fStage', fresh).textContent = STAGES[['adult', 'juvenile', 'hatchling'][sIdx]].name;
  },
  applyElementColors(g) {
    const E = ELEMENTS[g.e1], E2 = ELEMENTS[g.e2];
    g.body = [...E.body]; g.belly = [...E.belly]; g.wing = [U.hueLerp(E.wing[0], E2.wing[0], 0.4), E.wing[1], E.wing[2]]; g.horn = [...E.horn]; g.eye = E2.eye;
  },

  // ---------- intro (keeper creation + first dragon) ----------
  startIntro() {
    const el = $('#intro'); el.classList.remove('hidden');
    const k = { name: '', gender: 'female', skin: 1, hair: 2, style: 1, eyes: 1, outfit: 0, beard: 0, scar: 0 };
    const sw = (key, arr) => arr.map((c, i) => `<button class="swatch ${k[key] === i ? 'on' : ''}" data-k="${key}" data-v="${i}" style="background:${c}"></button>`).join('');
    const render = () => {
      el.innerHTML = `<div class="intro-box">
        <div class="intro-hero"><h1>DragonCraft</h1><p>Every legend begins with a keeper.</p></div>
        <div class="intro-grid">
          <div class="keeper-preview"><canvas id="kp"></canvas></div>
          <div class="keeper-form">
            <h2>Create your Dragon Keeper</h2>
            <label class="txt"><span>Name</span><input id="kName" maxlength="16" placeholder="Your keeper's name" value="${U.esc(k.name)}"></label>
            <div class="seg big"><button data-k="gender" data-v="male" class="${k.gender === 'male' ? 'on' : ''}">♂ Male</button><button data-k="gender" data-v="female" class="${k.gender === 'female' ? 'on' : ''}">♀ Female</button></div>
            <div class="fsec">Skin tone</div><div class="swatches">${sw('skin', SKIN_TONES)}</div>
            <div class="fsec">Hair color</div><div class="swatches">${sw('hair', HAIR_COLORS)}</div>
            <div class="fsec">Hair style</div><div class="seg wrap">${HAIR_STYLES.map((h, i) => `<button data-k="style" data-v="${i}" class="${k.style === i ? 'on' : ''}">${h}</button>`).join('')}</div>
            <div class="fsec">Eyes</div><div class="swatches">${sw('eyes', EYE_COLORS)}</div>
            <div class="fsec">Outfit</div><div class="seg wrap">${OUTFITS.map((o, i) => `<button data-k="outfit" data-v="${i}" class="${k.outfit === i ? 'on' : ''}">${o.name}</button>`).join('')}</div>
            <div class="row">${k.gender === 'male' ? `<label class="chk"><input type="checkbox" data-k="beard" ${k.beard ? 'checked' : ''}> Beard</label>` : ''}<label class="chk"><input type="checkbox" data-k="scar" ${k.scar ? 'checked' : ''}> Battle scar</label></div>
            <div class="row end"><button class="btn gold big" id="kNext">Next: Design your dragon ➜</button></div>
          </div>
        </div></div>`;
      const cv = $('#kp');
      this.anim(cv, (ctx, t, dt, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h / 2, w * 0.7);
        g.addColorStop(0, 'rgba(255,190,110,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const s = Math.min(w, h) * 0.95;
        KeeperArt.draw(ctx, k, (w - s) / 2, (h - s) / 2 + 10, s, t);
      }, true);
      $('#kName').addEventListener('input', (e) => { k.name = e.target.value; });
      $('#kNext').onclick = () => {
        if (!k.name.trim()) { $('#kName').focus(); this.toast({ msg: 'Give your keeper a name!', type: 'bad' }); return; }
        k.name = k.name.trim();
        this.anims = [];
        this.introDragon(k);
      };
    };
    el.onclick = (e) => {
      const b = e.target.closest('[data-k]'); if (!b || b.tagName === 'INPUT') return;
      const key = b.dataset.k; k[key] = key === 'gender' ? b.dataset.v : +b.dataset.v;
      if (key === 'gender') { k.style = k.gender === 'male' ? 0 : 1; if (k.gender === 'female') k.beard = 0; }
      this.anims = []; render();
    };
    el.onchange = (e) => { const b = e.target; if (b.dataset.k && b.type === 'checkbox') { k[b.dataset.k] = b.checked ? 1 : 0; } };
    render();
  },
  introDragon(k) {
    const el = $('#intro');
    el.onclick = null; el.onchange = null;
    this.forge = { genes: Genetics.randomGenes('fire', 'fire'), name: randomDragonName(), sex: U.pick(['male', 'female']), stageIdx: 0 };
    if (this.forge.genes.pattern === 4) this.forge.genes.pattern = 1;
    el.innerHTML = `<div class="intro-box wide"><h2 class="center">Design your first dragon</h2><p class="center muted">Choose its element, colors and shape. It will hatch as your first companion, ${U.esc(k.name)}.</p>
      <div class="forge-holder"></div>
      <div class="row end"><button class="btn ghost" id="fBack">⬅ Back</button><button class="btn gold big" id="fDone">🥚 Hatch my dragon!</button></div></div>`;
    const holder = $('.forge-holder', el);
    holder.innerHTML = this.forgeHTML(true);
    this.mountForge(holder, true);
    $('#fBack').onclick = () => { this.anims = []; this.startIntro(); };
    $('#fDone').onclick = () => {
      const f = this.forge;
      Game.newGame(k, f.genes, (f.name || '').trim() || randomDragonName(), f.sex);
      this.anims = [];
      el.classList.add('hidden'); el.innerHTML = '';
      Main.startGame();
      setTimeout(() => {
        this.toast({ msg: `Welcome to your island, Keeper ${U.esc(k.name)}! Feed ${U.esc(Game.s.dragons[0].name)} to help it grow.`, type: 'quest' });
        this.open('help');
      }, 400);
    };
  },
};

// =============== SCREENS ===============
UI.screens = {};

// ---- Build menu ----
UI.screens.build = {
  title: '🏗️ Build',
  size: 'wide',
  sig: () => Game.s.keeper.level + '|' + Game.s.island.buildings.length + '|' + Object.values(Game.s.res).map((v) => Math.floor(v / 50)).join(','),
  render(body) {
    const { cost, lvl } = Game.expandCost();
    const canExp = Game.expandable().length > 0;
    body.innerHTML = `<p class="muted">Choose a building, then click a spot on your island. Drag to pan, scroll to zoom. Click trees and rocks to clear them for wood and stone.</p>
    <div class="bgrid">
      <div class="bcard expand ${!canExp || Game.s.keeper.level < lvl ? 'locked' : ''}" data-act="expand">
        <div class="bicon big">🗺️</div><div class="bname">Expand Island</div><div class="bdesc">Claim a new plot of wild land.</div>
        <div class="bcost">${Game.costStr(cost)}</div>${Game.s.keeper.level < lvl ? `<div class="block">🔒 Keeper level ${lvl}</div>` : !canExp ? '<div class="block">No land left</div>' : ''}
      </div>
      ${BUILD_ORDER.map((type) => {
        const B = BUILDINGS[type], lock = Game.buildLocked(type);
        return `<div class="bcard ${lock ? 'locked' : ''}" data-act="pick" data-type="${type}">
          <canvas class="bicon" data-bicon="${type}"></canvas>
          <div class="bname">${B.name}</div>
          <div class="bdesc">${B.desc}</div>
          <div class="bcost">${Game.costStr(Game.placeCost(type))}</div>
          <div class="bcount">${Game.count(type)}/${B.max}</div>
          ${lock ? `<div class="block">🔒 ${lock}</div>` : ''}
        </div>`;
      }).join('')}
    </div>`;
    for (const cv of $$('canvas[data-bicon]', body)) {
      const type = cv.dataset.bicon;
      UI.anim(cv, (ctx, t, dt, w, h) => Island.drawBuildingIcon(ctx, type, w, h, t));
    }
    UI.bind(body, {
      pick: ({ type }) => {
        const lock = Game.buildLocked(type); if (lock) { Game.toast(lock, 'bad'); return; }
        if (!Game.canAfford(Game.placeCost(type))) { Game.toast('Not enough resources: ' + Game.missing(Game.placeCost(type)), 'bad'); return; }
        UI.close(); Island.startBuild(type);
      },
      expand: () => {
        const { lvl: l } = Game.expandCost();
        if (Game.s.keeper.level < l) { Game.toast(`Requires Keeper level ${l}`, 'bad'); return; }
        if (!Game.expandable().length) return;
        UI.close(); Island.startExpand();
      },
    });
  },
};

// ---- Building info ----
UI.screens.building = {
  title: (p) => { const b = Game.s.island.buildings.find((x) => x.id === p.id); return b ? `${BUILDINGS[b.type].icon} ${BUILDINGS[b.type].name}` : ''; },
  size: 'narrow',
  sig: (p) => { const b = Game.s.island.buildings.find((x) => x.id === p.id); return b ? b.level + '|' + Game.canAfford(Game.upgradeCost(b)) : 'x'; },
  render(body, p) {
    const b = Game.s.island.buildings.find((x) => x.id === p.id); if (!b) { UI.close(); return; }
    const B = BUILDINGS[b.type];
    const lock = Game.upgradeLocked(b);
    const rate = Game.rate(b);
    const open = { hatchery: ['hatchery', '🥚 Open Hatchery'], breeding: ['breed', '💞 Breeding Cave'], training: ['train', '🏋️ Train Dragons'], tower: ['explore', '🧭 Expeditions'], arena: ['arena', '⚔️ Enter Arena'], altar: ['forge', '✨ Design a Dragon'], roost: ['dragons', '🐉 View Dragons'], lodge: ['menu', '🏠 Keeper Info'] }[b.type];
    let info = '';
    if (rate) {
      const k = Object.keys(rate)[0];
      info = `<div class="kv"><span>Production</span><b>${RES[k].icon} ${U.fmt(rate[k])} / min</b></div><div class="kv"><span>Stored</span><b id="bStored">${RES[k].icon} ${U.fmt(Game.stored(b)[k])} / ${U.fmt(rate[k] * 60)}</b></div>`;
    }
    if (b.type === 'roost') info = `<div class="kv"><span>Houses</span><b>${1 + b.level} dragons</b></div><div class="kv"><span>Total capacity</span><b>${Game.s.dragons.length} / ${Game.capacity()}</b></div>`;
    if (b.type === 'hatchery') info = `<div class="kv"><span>Egg slots</span><b>${b.level}</b></div>`;
    if (b.type === 'training') info = `<div class="kv"><span>Training slots</span><b>${b.level}</b></div><div class="kv"><span>Stat gain</span><b>+${2 + Math.floor(b.level / 2)}</b></div>`;
    if (b.type === 'tower') info = `<div class="kv"><span>Expedition parties</span><b>${1 + b.level}</b></div>`;
    if (b.type === 'breeding') info = `<div class="kv"><span>Breeding time</span><b>${Math.max(25, 75 - b.level * 8)}s</b></div>`;
    if (b.type === 'arena') info = `<div class="kv"><span>Prize bonus</span><b>+${(b.level - 1) * 15}%</b></div>`;
    if (b.type === 'lodge') info = `<div class="kv"><span>Max building level</span><b>${b.level}</b></div>`;
    if (B.beauty) info = `<div class="kv"><span>Beauty</span><b>+${B.beauty} (island total ${Game.beauty()})</b></div>`;
    body.innerHTML = `<div class="binfo"><canvas class="bpic"></canvas>
      <div class="lvl">Level ${b.level}${B.beauty ? '' : ' / ' + MAX_BUILDING_LEVEL}</div>
      <p class="muted">${B.desc}</p>${info}
      ${B.beauty ? '' : `<div class="upbox"><div class="kv"><span>Upgrade to Lv ${b.level + 1}</span><b>${lock ? '🔒 ' + lock : Game.costStr(Game.upgradeCost(b))}</b></div>
        <button class="btn gold full" data-act="up" ${lock ? 'disabled' : ''}>⬆ Upgrade</button></div>`}
      <div class="row">${open ? `<button class="btn" data-act="open" data-s="${open[0]}">${open[1]}</button>` : ''}<button class="btn ghost" data-act="move">✥ Move</button>${rate ? '<button class="btn ghost" data-act="collect">🧺 Collect</button>' : ''}</div></div>`;
    UI.anim($('.bpic', body), (ctx, t, dt, w, h) => Island.drawBuildingIcon(ctx, b.type, w, h, t));
    UI.bind(body, {
      up: () => { Game.upgrade(b); UI.render(); },
      open: ({ s }) => UI.open(s),
      move: () => { UI.close(); Island.startMove(b); },
      collect: () => { const n = Game.collect(b); Game.toast(n ? `Collected ${U.fmt(n)}` : 'Nothing to collect yet.'); },
    });
  },
  tick(body, p) {
    const b = Game.s.island.buildings.find((x) => x.id === p.id); const el = $('#bStored', body);
    if (b && el) { const r = Game.rate(b), k = Object.keys(r)[0]; el.innerHTML = `${RES[k].icon} ${U.fmt(Game.stored(b)[k])} / ${U.fmt(r[k] * 60)}`; }
  },
};

// ---- Dragons list ----
UI.screens.dragons = {
  title: '🐉 Your Dragons',
  size: 'wide',
  sig: () => Game.s.dragons.map((d) => d.id + d.stage + d.level + (d.busy ? 1 : 0) + d.name).join('|'),
  render(body) {
    const s = Game.s;
    body.innerHTML = `<div class="row spread"><p class="muted">Roost capacity: <b>${s.dragons.length} / ${Game.capacity()}</b> · Dragons earn you ${COIN.html} ${U.fmt(Game.dragonIncome())}/min in tribute.</p>
      <button class="btn" data-act="build">🪺 Build Roost</button></div>
      <div class="dgrid">${s.dragons.map((d) => UI.dragonCard(d, { extra: `<div class="mini-bars">${UI.bar(d.hunger, 100, 'hunger', '🍖')}${UI.bar(d.happy, 100, 'happy', '😊')}</div>` })).join('')}</div>`;
    UI.bind(body, { openDragon: ({ id }) => UI.openDragon(id), build: () => UI.open('build') });
  },
  tick(body) {
    for (const d of Game.s.dragons) {
      const card = $(`.dcard[data-id="${d.id}"]`, body); if (!card) continue;
      const bars = $$('.bar .fill', card); if (bars[0]) bars[0].style.width = d.hunger + '%'; if (bars[1]) bars[1].style.width = d.happy + '%';
      const busy = $('.dc-busy', card); if (busy) busy.textContent = UI.busyText(d);
    }
  },
};

// ---- Dragon detail ----
UI.screens.dragon = {
  title: (p) => { const d = Game.dragon(p.id); return d ? `${UI.sexIcon(d.sex)} ${U.esc(d.name)}` : ''; },
  size: 'wide',
  sig: (p) => { const d = Game.dragon(p.id); return d ? [d.stage, d.level, d.empower, d.name, !!d.busy, Game.away(d) && d.busy.until <= Game.now(), Game.canAfford(Game.feedCost(d))].join('|') : 'gone'; },
  render(body, p) {
    const d = Game.dragon(p.id); if (!d) { UI.open('dragons'); return; }
    $('#panelTitle').innerHTML = this.title(p);
    const g = d.genes, s = Game.stats(d);
    const maxStat = Math.max(40, ...Object.values(s));
    const all = Game.s.dragons, idx = all.indexOf(d);
    const away = Game.away(d), awayDis = away ? 'disabled title="Out exploring"' : '';
    if (!UI._dragonKeys) {
      UI._dragonKeys = true;
      window.addEventListener('keydown', (e) => {
        if (UI.screen !== 'dragon' || !['ArrowLeft', 'ArrowRight'].includes(e.key) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !$('#confirm').classList.contains('hidden')) return;
        UI.screens.dragon.step(e.key === 'ArrowRight' ? 1 : -1);
      });
    }
    body.innerHTML = `<div class="ddetail">
      <div class="dview"><canvas class="dcanvas"></canvas>
        <div class="dview-btns"><button class="btn" data-act="roar">🔥 Roar!</button><button class="btn ghost" data-act="fly">🪽 Fly</button></div>
        ${all.length > 1 ? `<button class="dnav prev" data-act="nav" data-dir="-1" title="Previous dragon (←)">‹</button><button class="dnav next" data-act="nav" data-dir="1" title="Next dragon (→)">›</button><div class="dcount">${idx + 1} / ${all.length}</div>` : ''}</div>
      <div class="dinfo">
        <div class="dhead"><div><div class="species">${Genetics.species(g)}</div><div class="tags">${UI.rarityTag(g)} ${UI.elTags(g)} <span class="tag">${STAGES[d.stage].name}</span>${d.empower ? `<span class="tag glow">✨ Tier ${d.empower}</span>` : ''}</div></div>
          <div class="power" title="Power">⚡ ${Game.power(d)}</div></div>
        <div class="kv"><span>Level ${d.level} / ${STAGES[d.stage].maxLevel}</span><span class="xpbar">${UI.bar(d.xp, Game.dXpNeed(d), 'xp', `${Math.floor(d.xp)} / ${Game.dXpNeed(d)} XP`)}</span></div>
        ${d.stage !== 'adult' ? `<div class="kv"><span>Growth</span><span class="xpbar" data-k="growth">${UI.bar(d.growth, 100, 'growth', `${Math.floor(d.growth)}% → ${d.growth < 35 ? 'Juvenile' : 'Adult'}`)}</span></div>` : ''}
        <div class="needs">
          <div class="need"><span>🍖 Hunger</span><span data-k="hunger">${UI.bar(d.hunger, 100, 'hunger')}</span></div>
          <div class="need"><span>😊 Happiness</span><span data-k="happy">${UI.bar(d.happy, 100, 'happy')}</span></div>
          <div class="need"><span>⚡ Energy</span><span data-k="energy">${UI.bar(d.energy, 100, 'energy')}</span></div>
        </div>
        <div class="stats">${Object.keys(STATS).map((k) => `<div class="stat"><span>${STATS[k].icon} ${STATS[k].name}</span>${UI.bar(s[k], maxStat, 'st', s[k] + (d.trained[k] ? ` <small>(+${d.trained[k]} trained)</small>` : ''))}</div>`).join('')}</div>
        <div class="busy" data-k="busy">${UI.busyText(d)}</div>
        ${d.busy && d.busy.type === 'injured' ? `<div class="row"><button class="btn" data-act="heal">💎 Heal now <small>${Game.costStr(Game.healCost(d))}</small></button><small class="muted">or let it rest — it heals by itself.</small></div>` : ''}
        ${away ? `<p class="warn">🧭 ${U.esc(d.name)} is ${d.busy.until > Game.now() ? 'out exploring' : 'back, but the expedition hasn\'t been claimed yet'} — you can feed, pet or treat it once you claim it on the 🧭 Expeditions screen.</p>` : ''}
        <div class="actions">
          <button class="btn gold" data-act="feed" ${awayDis}>🍖 Feed <small>${Game.costStr(Game.feedCost(d))}</small></button>
          <button class="btn" data-act="pet" ${awayDis}>🤚 Pet</button>
          <button class="btn" data-act="treat" ${awayDis}>🍬 Treat <small>${Game.costStr({ crystal: 3 })}</small></button>
          <button class="btn" data-act="train" ${d.stage === 'hatchling' ? 'disabled title="Too young"' : ''}>🏋️ Train</button>
          ${d.stage === 'adult' ? `<button class="btn" data-act="empower" ${d.empower >= 5 ? 'disabled' : ''}>✨ Empower <small>${d.empower >= 5 ? 'MAX' : Game.costStr(Game.empowerCost(d))}</small></button>` : ''}
        </div>
        <details class="genes"><summary>Genetics & traits</summary>
          <div class="kv"><span>Horns</span><b>${HORN_TYPES[g.hornType]}</b></div><div class="kv"><span>Markings</span><b>${PATTERNS[g.pattern]}</b></div>
          <div class="kv"><span>Build</span><b>${g.build < 0.33 ? 'Slender' : g.build < 0.66 ? 'Athletic' : 'Massive'}</b></div>
          <div class="kv"><span>Wingspan</span><b>${g.wingSpan < 0.33 ? 'Short' : g.wingSpan < 0.66 ? 'Broad' : 'Vast'}</b></div>
          <div class="kv"><span>Potential</span><b>${Object.keys(STATS).map((k) => `${STATS[k].icon}${Math.round(g.potential[k] * 100)}%`).join(' ')}</b></div>
          <div class="kv"><span>Arena wins</span><b>${d.wins || 0}</b></div>
        </details>
        <div class="row end"><button class="btn ghost" data-act="rename">✏️ Rename</button><button class="btn ghost danger" data-act="release">🕊️ Release</button></div>
      </div></div>`;
    const fx = new DragonArt.FX(g.e1);
    const view = { roar: 0, fly: 0, flyT: 0 };
    UI.anim($('.dcanvas', body), (ctx, t, dt, w, h) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#22344a'); sky.addColorStop(0.7, '#3c4a52'); sky.addColorStop(0.71, '#4a5240'); sky.addColorStop(1, '#2a3024');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      // distant mountains
      ctx.fillStyle = 'rgba(20,30,45,0.6)'; ctx.beginPath(); ctx.moveTo(0, h * 0.71);
      for (let i = 0; i <= 10; i++) ctx.lineTo(i * w / 10, h * (0.5 + ((i * 37) % 10) / 60)); ctx.lineTo(w, h * 0.71); ctx.fill();
      view.roar = Math.max(0, view.roar - dt * 0.6);
      if (view.flyT > 0) view.flyT -= dt;
      view.fly += ((view.flyT > 0 ? 1 : 0) - view.fly) * Math.min(1, dt * 3);
      fx.update(dt);
      const lift = view.fly * h * 0.18;
      DragonArt.draw(ctx, d, { x: w * 0.56, y: h * 0.88 - lift, scale: Math.min(w / 880, h / 640) * (d.stage === 'adult' ? 1 : 1.25), t, roar: Math.min(1, view.roar * 1.5), fly: view.fly > 0.5 ? 1 : 0, snarl: true, fx });
    });
    UI.bind(body, {
      roar: () => { view.roar = 1.6; fx.breathe(1.5); },
      fly: () => { view.flyT = 4; },
      nav: ({ dir }) => this.step(+dir),
      heal: () => { if (Game.healNow(d)) UI.render(); },
      feed: () => { if (Game.feed(d)) { view.roar = 0.5; UI.render(); } },
      pet: () => { if (Game.pet(d)) Game.toast(`${d.name} rumbles contentedly. 😊`); UI.tick(); },
      treat: () => { if (Game.treat(d)) UI.render(); },
      train: () => UI.open('train', { sel: d.id }),
      empower: () => { Game.empower(d); UI.render(); },
      rename: () => {
        UI.confirm(`<h3>Rename dragon</h3><input id="renameIn" class="full" maxlength="18" value="${U.esc(d.name)}">`, () => { Game.rename(d, $('#renameIn').value); UI.render(); }, 'Rename');
        setTimeout(() => $('#renameIn') && $('#renameIn').select(), 50);
      },
      release: () => {
        const v = Game.releaseValue(d);
        UI.confirm(`<h3>Release ${U.esc(d.name)}?</h3><p>Your dragon will return to the wild forever. The wild spirits reward you with ${Game.costStr(v)}.</p>`, () => { Game.release(d); UI.open('dragons'); }, 'Release');
      },
    });
  },
  step(dir) {
    const all = Game.s.dragons; if (all.length < 2) return;
    const i = all.findIndex((x) => x.id === UI.params.id);
    UI.open('dragon', { id: all[(i + dir + all.length) % all.length].id });
  },
  tick(body, p) {
    const d = Game.dragon(p.id); if (!d) return;
    for (const k of ['hunger', 'happy', 'energy']) { const el = $(`[data-k="${k}"] .fill`, body); if (el) el.style.width = d[k] + '%'; }
    const gEl = $('[data-k="growth"]', body); if (gEl) { $('.fill', gEl).style.width = d.growth + '%'; $('span', gEl).textContent = `${Math.floor(d.growth)}% → ${d.growth < 35 ? 'Juvenile' : 'Adult'}`; }
    const b = $('[data-k="busy"]', body); if (b) b.textContent = UI.busyText(d);
  },
};

// ---- Hatchery ----
UI.screens.hatchery = {
  title: '🥚 Hatchery',
  size: 'wide',
  sig: () => Game.s.eggs.map((e) => e.id + (e.incubating ? 1 : 0) + (Game.eggLeft(e) <= 0 ? 'r' : '')).join('|') + Game.hatcherySlots() + '|' + Game.capacity() + Game.s.dragons.length,
  render(body) {
    const slots = Game.hatcherySlots(), inc = Game.incubating(), nest = Game.s.eggs.filter((e) => !e.incubating);
    if (!Game.count('hatchery')) { body.innerHTML = `<p>You need a Hatchery to incubate eggs.</p><button class="btn gold" data-act="build">Build a Hatchery</button>`; UI.bind(body, { build: () => UI.open('build') }); return; }
    const eggName = (e) => e.origin === 'wild' ? `Wild ${ELEMENTS[e.genes.e1].name} Egg` : e.origin === 'ritual' ? `Summoned ${Genetics.species(e.genes)}` : `${Genetics.species(e.genes)} Egg`;
    const eggSub = (e) => e.origin === 'wild' ? '<span class="muted">Species unknown until it hatches…</span>' : UI.rarityTag(e.genes);
    const full = Game.s.dragons.length >= Game.capacity();
    body.innerHTML = `<p class="muted">Eggs incubate in the warm sands. Hatchery slots: <b>${inc.length} / ${slots}</b> · Roost space: <b>${Game.s.dragons.length} / ${Game.capacity()}</b>${full ? ' <span class="warn">— roosts full! Build another Dragon Roost.</span>' : ''}</p>
      <div class="egg-grid">
        ${inc.map((e) => `<div class="eggcard" data-id="${e.id}"><canvas class="eggcv" data-egg="${e.id}"></canvas>
          <div class="ename">${eggName(e)}</div><div>${eggSub(e)}</div>
          <div class="eprog">${UI.bar(e.dur - Game.eggLeft(e) * 1000, e.dur, 'growth', '')}</div>
          <div class="etime">${Game.eggLeft(e) > 0 ? U.fmtTime(Game.eggLeft(e)) : 'Ready!'}</div>
          ${Game.eggLeft(e) > 0 ? `<button class="btn" data-act="rush" data-id="${e.id}">⚡ Rush <small>${Game.costStr(Game.rushCost(e))}</small></button>` : `<button class="btn gold" data-act="hatch" data-id="${e.id}">🐣 Hatch!</button>`}
        </div>`).join('')}
        ${[...Array(Math.max(0, slots - inc.length))].map(() => '<div class="eggcard empty"><div class="emptyslot">Empty slot</div><p class="muted">Find eggs on expeditions, or breed dragons.</p></div>').join('')}
      </div>
      ${nest.length ? `<h3>Nest (waiting)</h3><div class="egg-grid">${nest.map((e) => `<div class="eggcard"><canvas class="eggcv" data-egg="${e.id}"></canvas><div class="ename">${eggName(e)}</div><div>${eggSub(e)}</div>
        <button class="btn" data-act="inc" data-id="${e.id}" ${inc.length >= slots ? 'disabled' : ''}>Incubate</button></div>`).join('')}</div>` : ''}
      <div class="row"><button class="btn ghost" data-act="upg">⬆ Upgrade Hatchery for more slots</button></div>`;
    for (const cv of $$('canvas[data-egg]', body)) {
      const e = Game.s.eggs.find((x) => x.id === cv.dataset.egg);
      UI.anim(cv, (ctx, t, dt, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h * 0.85, 4, w / 2, h * 0.8, w * 0.6);
        g.addColorStop(0, e.incubating ? 'rgba(255,140,40,0.45)' : 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        const prog = e.incubating ? 1 - Game.eggLeft(e) * 1000 / e.dur : 0;
        DragonArt.drawEgg(ctx, e.genes, w / 2, h * 0.88, h * 0.75, t, { ready: e.incubating && prog >= 1, crack: prog > 0.6 ? (prog - 0.6) / 0.4 : 0 });
      });
    }
    UI.bind(body, {
      rush: ({ id }) => { Game.rush(Game.s.eggs.find((x) => x.id === id)); },
      inc: ({ id }) => Game.incubate(id),
      hatch: ({ id }) => {
        const e = Game.s.eggs.find((x) => x.id === id);
        const egg = { ...e };
        const d = Game.hatch(id);
        if (d) { if (egg.name) d.name = egg.name; if (egg.sex) d.sex = egg.sex; UI.open('reveal', { id: d.id, egg }); }
      },
      upg: () => { const b = Game.s.island.buildings.find((x) => x.type === 'hatchery'); UI.buildingInfo(b); },
    });
  },
  tick(body) {
    for (const card of $$('.eggcard[data-id]', body)) {
      const e = Game.s.eggs.find((x) => x.id === card.dataset.id); if (!e) continue;
      $('.etime', card).textContent = Game.eggLeft(e) > 0 ? U.fmtTime(Game.eggLeft(e)) : 'Ready!';
      $('.fill', card).style.width = (100 - Game.eggLeft(e) * 1000 / e.dur * 100) + '%';
    }
  },
};

// ---- Hatch reveal ----
UI.screens.reveal = {
  title: '🐣 A dragon is born!',
  size: 'mid',
  modal: true,
  render(body, p) {
    const d = Game.dragon(p.id);
    body.innerHTML = `<div class="reveal"><canvas class="revcv"></canvas>
      <div class="center"><div class="species big">${Genetics.species(d.genes)}</div><div class="tags">${UI.rarityTag(d.genes)} ${UI.elTags(d.genes)} ${UI.sexIcon(d.sex)}</div></div>
      <label class="txt center"><span>Name your hatchling</span><input id="revName" maxlength="18" value="${U.esc(d.name)}"></label>
      <div class="row center"><button class="btn gold big" data-act="ok">Welcome to the island!</button></div></div>`;
    const t0 = performance.now() / 1000;
    const fx = new DragonArt.FX(d.genes.e1); fx.smoke = false;
    UI.anim($('.revcv', body), (ctx, t, dt, w, h) => {
      const el = performance.now() / 1000 - t0;
      const g = ctx.createRadialGradient(w / 2, h * 0.65, 5, w / 2, h * 0.6, w * 0.6);
      g.addColorStop(0, ELEMENTS[d.genes.e1].glow + '55'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      if (el < 1.6) {
        DragonArt.drawEgg(ctx, d.genes, w / 2 + Math.sin(el * 40) * el * 3, h * 0.88, h * 0.6, el * 3, { ready: true, crack: Math.min(1, el / 1.2) });
      } else {
        const k = Math.min(1, (el - 1.6) * 2.5);
        if (el < 2.2) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,240,200,${(1 - k) * 0.9})`; ctx.fillRect(0, 0, w, h); ctx.restore(); }
        fx.update(dt);
        DragonArt.draw(ctx, d, { x: w * 0.52, y: h * 0.9, scale: Math.min(w / 420, h / 330) * (0.6 + k * 0.4), t, snarl: true, fx });
      }
    });
    UI.bind(body, { ok: () => { Game.rename(d, $('#revName').value); UI.open('dragon', { id: d.id }); } });
  },
};

// ---- Breeding ----
UI.screens.breed = {
  title: '💞 Breeding Cave',
  size: 'wide',
  sig: (p) => [!!Game.s.breeding, Game.count('breeding'), p.a, p.b, Game.s.dragons.filter((d) => d.stage === 'adult' && !d.busy).length].join('|'),
  render(body, p) {
    if (!Game.count('breeding')) {
      body.innerHTML = `<div class="empty-state"><div class="big-ic">💞</div><p>Build a <b>Breeding Cave</b> (unlocks at Keeper level ${BUILDINGS.breeding.unlock}) to pair adult dragons and create new species.</p><p class="muted">Pair different elements to discover hybrids — Steam Wyrms, Aurora Dragons, even the legendary Eclipse Dragon.</p><button class="btn gold" data-act="build">Go to Build menu</button></div>`;
      UI.bind(body, { build: () => UI.open('build') }); return;
    }
    const br = Game.s.breeding;
    if (br) {
      const a = Game.dragon(br.a), b = Game.dragon(br.b);
      body.innerHTML = `<div class="breed-progress"><div class="pair">${a ? UI.dragonCard(a, { act: 'none' }) : ''}<div class="heart">💞</div>${b ? UI.dragonCard(b, { act: 'none' }) : ''}</div>
        <p class="center">The pair is nesting deep in the cave…</p><div class="center" id="brTime"></div>${UI.bar(0, 1, 'growth')}</div>`;
      this.tick(body); return;
    }
    const adults = Game.s.dragons.filter((d) => d.stage === 'adult');
    const males = adults.filter((d) => d.sex === 'male'), females = adults.filter((d) => d.sex === 'female');
    const A = Game.dragon(p.a), B = Game.dragon(p.b);
    let preview = '<p class="muted center">Select a male and a female adult dragon.</p>';
    if (A && B) {
      const odds = Genetics.offspringOdds(A.genes, B.genes).slice(0, 6);
      const err = Game.canBreed(A, B);
      preview = `<div class="odds"><div class="fsec">Possible offspring</div>${odds.map(([k, pr]) => { const [n, r] = SPECIES[k]; return `<div class="kv"><span>${n} <span class="rarity sm" style="--rc:${RARITY[r].color}">${RARITY[r].name}</span></span><b>${Math.round(pr * 100) || '<1'}%</b></div>`; }).join('')}
        <p class="muted small">Colors, shape, horns and potential are inherited from both parents — with a chance of mutations and rare Glowing Veins.</p>
        <div class="kv"><span>Cost</span><b>${Game.costStr(Game.breedCost())}</b></div>
        ${err ? `<p class="warn">${err}</p>` : ''}
        <button class="btn gold full big" data-act="breed" ${err ? 'disabled' : ''}>💞 Breed</button></div>`;
    }
    const col = (list, key, title) => `<div class="bcol"><h3>${title}</h3>${list.length ? list.map((d) => UI.dragonCard(d, { act: 'sel', selected: p[key] === d.id, disabled: !!d.busy, extra: `<input type="hidden" data-key="${key}">` })).join('') : '<p class="muted">No adult dragons here yet. Raise hatchlings by feeding them!</p>'}</div>`;
    body.innerHTML = `<div class="breed-grid">${col(males, 'a', '♂ Males')}<div class="bmid">${A && B ? `<div class="pairmini"><canvas data-portrait="${A.id}" width="150" height="100"></canvas><span class="heart">💞</span><canvas data-portrait="${B.id}" width="150" height="100"></canvas></div>` : ''}${preview}</div>${col(females, 'b', '♀ Females')}</div>`;
    UI.bind(body, {
      sel: ({ id }, el) => {
        const d = Game.dragon(id); if (!d || d.busy) return;
        const key = d.sex === 'male' ? 'a' : 'b';
        p[key] = p[key] === id ? null : id; UI.render();
      },
      breed: () => { if (Game.breed(A, B)) { p.a = p.b = null; UI.render(); } },
    });
  },
  tick(body) {
    const br = Game.s.breeding; if (!br) return;
    const left = Math.max(0, (br.start + br.dur - Game.now()) / 1000);
    const el = $('#brTime', body); if (el) el.textContent = `Egg expected in ${U.fmtTime(left)}`;
    const f = $('.breed-progress .fill', body); if (f) f.style.width = (100 - left * 1000 / br.dur * 100) + '%';
  },
};

// ---- Training ----
UI.screens.train = {
  title: '🏋️ Training Grounds',
  size: 'wide',
  sig: (p) => [p.sel, Game.count('training'), Game.inTraining(), ...Game.s.dragons.map((d) => d.id + d.level + d.stage + (d.busy ? d.busy.type : '') + d.empower + (d.hunger < 20 ? 'h' : '') + (d.energy < 15 ? 't' : ''))].join('|'),
  render(body, p) {
    const list = Game.s.dragons.filter((d) => d.stage !== 'hatchling');
    if (!p.sel || !Game.dragon(p.sel) || Game.dragon(p.sel).stage === 'hatchling') p.sel = (list.find((d) => !d.busy) || list[0] || {}).id;
    const d = Game.dragon(p.sel);
    const has = Game.count('training');
    let right = '';
    if (!list.length) right = '<div class="empty-state"><div class="big-ic">🐣</div><p>Your dragons are still hatchlings. Feed them so they grow into juveniles — then they can train.</p></div>';
    else if (d) {
      const s = Game.stats(d), maxStat = Math.max(40, ...Object.values(s));
      const cost = Game.trainCost(d), dur = Game.trainDur(d) / 1000;
      const hungry = d.hunger < 20, tired = d.energy < 15;
      const tl = has ? Math.max(...Game.s.island.buildings.filter((b) => b.type === 'training').map((b) => b.level)) : 1;
      // suggest the dragon's natural attack stat plus Vitality
      const atk = s.pow >= s.str ? 'pow' : 'str';
      const picks = { vit: 'Every dragon benefits from more HP.', [atk]: `${d.name}'s ${STATS[atk].name} is higher than its ${STATS[atk === 'pow' ? 'str' : 'pow'].name}, so it gets the most out of this.` };
      right = `<div class="tdragon"><canvas data-portrait="${d.id}" width="220" height="140"></canvas><div><h3>${UI.sexIcon(d.sex)} ${U.esc(d.name)}</h3><div class="tags">${UI.rarityTag(d.genes)} <span class="tag">Lv ${d.level}</span> <span class="tag">⚡ ${Game.power(d)}</span></div>
        <div class="need"><span>⚡ Energy</span>${UI.bar(d.energy, 100, 'energy')}</div><div class="need"><span>🍖 Hunger</span>${UI.bar(d.hunger, 100, 'hunger')}</div>
        <div class="busy" id="tBusy">${UI.busyText(d)}</div>
        <div class="row tquick"><button class="btn ${hungry && !Game.away(d) ? 'gold' : ''}" data-act="feed" ${Game.away(d) ? 'disabled title="Out exploring"' : d.hunger >= 95 ? 'disabled title="Full!"' : ''}>🍖 Feed <small>${Game.costStr(Game.feedCost(d))}</small></button><button class="btn ghost" data-act="open">🐉 Dragon page</button></div></div></div>
        ${!d.busy && (hungry || tired) ? `<p class="warn">${hungry ? `🍖 ${U.esc(d.name)} is too hungry to train — feed it first.` : `⚡ ${U.esc(d.name)} is too tired to train — let it rest a little (energy refills over time).`}</p>` : ''}
        ${!has ? `<p class="warn">Build Training Grounds (unlocks at Keeper level ${BUILDINGS.training.unlock}) to train.</p>` : ''}
        <p class="muted">Training slots in use: ${Game.inTraining()} / ${Game.trainingSlots()} · Each session costs ${Game.costStr(cost)} · ${dur}s · 15 energy</p>
        <p class="tip">💡 Every stat point also raises ⚡ Power, which brings back better loot and more eggs from expeditions. For arena battles, see what each stat does below.</p>
        <div class="trainings">${Object.keys(TRAININGS).map((k) => `<div class="trow"><div class="tname">${STATS[k].icon} <b>${TRAININGS[k].name}</b> <span class="tstatname">${STATS[k].name}</span>${picks[k] ? `<span class="pick" title="${picks[k]}">⭐ Good pick</span>` : ''}<small class="thelp">${TRAININGS[k].helps}</small></div>
          <div class="tstat">${UI.bar(s[k], maxStat, 'st', `${STATS[k].name} ${s[k]}`)}</div><div class="tgain">+${2 + Math.floor(tl / 2)}</div>
          <button class="btn" data-act="train" data-stat="${k}" ${!has || d.busy || hungry || tired ? 'disabled' : ''}>Train</button></div>`).join('')}</div>
        ${d.stage === 'adult' ? `<div class="empower"><div><b>✨ Elemental Empowerment</b> — Tier ${d.empower}/5<br><small class="muted">Infuse crystals to boost all stats by 10% per tier and awaken a glowing aura.</small></div>
          <button class="btn gold" data-act="emp" ${d.empower >= 5 ? 'disabled' : ''}>${d.empower >= 5 ? 'MAX' : 'Empower ' + Game.costStr(Game.empowerCost(d))}</button></div>` : '<p class="muted">Adults can be empowered with crystals.</p>'}`;
    }
    body.innerHTML = `<div class="train-grid"><div class="tlist">${list.map((x) => `<div class="trow-d ${x.id === p.sel ? 'on' : ''}" data-act="sel" data-id="${x.id}"><canvas data-portrait="${x.id}" width="80" height="52"></canvas><div><b>${U.esc(x.name)}</b><small>Lv ${x.level} · ⚡${Game.power(x)}${x.busy ? ' · busy' : x.hunger < 20 ? ' · <span class="bad">hungry</span>' : ''}</small></div></div>`).join('')}</div><div class="tright">${right}</div></div>`;
    UI.bind(body, {
      sel: ({ id }) => { p.sel = id; UI.render(); },
      train: ({ stat }) => { if (Game.train(d, stat)) UI.render(); },
      emp: () => { Game.empower(d); UI.render(); },
      feed: () => { if (Game.feed(d)) { Game.toast(`🍖 ${d.name} gobbles it down!`, 'good'); UI.render(); } },
      open: () => UI.openDragon(d.id),
    });
  },
  tick(body, p) { const d = Game.dragon(p.sel); const el = $('#tBusy', body); if (d && el) el.textContent = UI.busyText(d); },
};

// ---- Explore ----
UI.screens.explore = {
  title: '🧭 Expeditions',
  size: 'wide',
  sig: (p) => [Game.s.expeditions.map((x) => x.id + (x.result ? 1 : 0)).join(','), Game.s.keeper.level, p.escort, Game.expeditionSlots(), Game.s.dragons.map((d) => d.busy ? 1 : 0).join('')].join('|'),
  render(body, p) {
    const avail = Game.s.dragons.filter((d) => d.stage !== 'hatchling' && !d.busy && d.energy >= 20);
    if (p.escort && !avail.find((d) => d.id === p.escort)) p.escort = '';
    const ex = Game.s.expeditions;
    body.innerHTML = `<p class="muted">Send search parties across the world to find wild dragon eggs, wild dragons and resources. A dragon escort improves the loot and your chance of finding eggs.</p>
      <div class="exp-top"><div><b>Parties:</b> ${ex.length} / ${Game.expeditionSlots()} ${Game.count('tower') ? '' : '<small class="muted">(build a Lookout Tower for more)</small>'}</div>
        <label class="sel inline"><span>Escort dragon</span><select id="escort"><option value="">— None —</option>${avail.map((d) => `<option value="${d.id}" ${p.escort === d.id ? 'selected' : ''}>${U.esc(d.name)} (⚡${Game.power(d)})</option>`).join('')}</select></label></div>
      ${ex.length ? `<div class="exp-active">${ex.map((x) => { const r = REGIONS.find((q) => q.id === x.region), d = x.dragonId && Game.dragon(x.dragonId); return `<div class="exp-row" data-id="${x.id}"><span class="el el-${r.el}">${ELEMENTS[r.el].icon}</span><b>${r.name}</b>${d ? `<small>with ${U.esc(d.name)}</small>` : ''}
        ${x.result ? `<button class="btn gold" data-act="claim" data-id="${x.id}">🎁 See results</button>` : `<div class="exp-bar">${UI.bar(0, 1, 'growth', '')}</div><span class="exp-time"></span>`}</div>`; }).join('')}</div>` : ''}
      <div class="regions">${REGIONS.map((r) => {
        const lock = Game.regionLocked(r);
        return `<div class="region rg-${r.el} ${lock ? 'locked' : ''}"><div class="rg-ic">${ELEMENTS[r.el].icon}</div><div class="rg-name">${r.name}</div><div class="rg-desc">${r.desc}</div>
          <div class="rg-meta"><span>⏱ ${U.fmtTime(r.dur)}</span><span>🥚 ${Math.round(r.egg * 100)}%+</span>${r.power ? `<span title="Recommended escort power">⚡ ${r.power}</span>` : '<span>Safe</span>'}</div>
          <div class="rg-loot">Finds: ${Object.keys(r.loot).map((k) => RES[k].icon).join(' ')} · ${ELEMENTS[r.el].name} eggs</div>
          ${lock ? `<div class="block">🔒 ${lock}</div>` : `<button class="btn full" data-act="send" data-r="${r.id}">Send party <small>${Game.costStr({ food: 30 + r.lvl * 25 })}</small></button>`}</div>`;
      }).join('')}</div>`;
    $('#escort', body).onchange = (e) => { p.escort = e.target.value; };
    UI.bind(body, {
      send: ({ r }) => { if (Game.sendExpedition(r, p.escort || null)) { p.escort = ''; UI.render(); } },
      claim: ({ id }) => {
        const x = Game.s.expeditions.find((q) => q.id === id);
        const region = REGIONS.find((q) => q.id === x.region), dName = x.dragonId && Game.dragon(x.dragonId) ? Game.dragon(x.dragonId).name : null;
        const res = Game.claimExpedition(id);
        if (res) UI.open('expResult', { res, region, dName });
      },
    });
    this.tick(body);
  },
  tick(body) {
    for (const row of $$('.exp-row', body)) {
      const x = Game.s.expeditions.find((q) => q.id === row.dataset.id); if (!x || x.result) continue;
      const left = Math.max(0, (x.start + x.dur - Game.now()) / 1000);
      const f = $('.fill', row); if (f) f.style.width = (100 - left * 1000 / x.dur * 100) + '%';
      const tEl = $('.exp-time', row); if (tEl) tEl.textContent = U.fmtTime(left);
    }
  },
};

UI.screens.expResult = {
  title: (p) => `🧭 Back from ${p.region.name}`,
  size: 'mid',
  render(body, p) {
    const r = p.res;
    UI.tempDragons = {};
    let wild = '';
    if (r.wild && !p.wildDone) {
      const w = r.wild;
      const tmp = { id: 'wild_' + w.genes.seed, stage: w.stage, genes: w.genes, empower: 0 };
      UI.tempDragons[tmp.id] = tmp;
      wild = `<div class="wild"><h3>🐉 A wild ${Genetics.species(w.genes)} appeared!</h3>
        <canvas class="wildcv"></canvas>
        <div class="tags center">${UI.rarityTag(w.genes)} ${UI.elTags(w.genes)} <span class="tag">${STAGES[w.stage].name}</span> <span class="tag">Lv ${w.level}</span></div>
        <p class="center">Offer food to tame it? Chance: <b>${Math.round(Game.tameChance(w) * 100)}%</b></p>
        <div class="row center"><button class="btn gold" data-act="tame">🍖 Tame ${Game.costStr(Game.tameCost(w))}</button><button class="btn ghost" data-act="leave">Let it go</button></div></div>`;
    }
    body.innerHTML = `<p class="story">“${r.story}”</p>
      <div class="loot">${Object.entries(r.loot).map(([k, v]) => `<div class="lootchip">${RES[k].icon} +${U.fmt(v)}</div>`).join('')}${p.dName ? `<div class="lootchip">🐉 ${U.esc(p.dName)} +${r.dragonXP} XP</div>` : ''}</div>
      ${r.egg ? `<div class="found-egg"><canvas class="eggcv big"></canvas><div><h3>🥚 You found a ${ELEMENTS[r.egg.e1].name} dragon egg!</h3><p class="muted">It has been placed in your hatchery${Game.incubating().length >= Game.hatcherySlots() ? ' nest (all slots are busy)' : ''}.</p></div></div>` : '<p class="muted">No eggs this time. Keep searching!</p>'}
      ${wild}
      <div class="row end"><button class="btn" data-act="again">🧭 Expeditions</button>${r.egg ? '<button class="btn gold" data-act="hatch">🥚 Hatchery</button>' : ''}</div>`;
    if (r.egg) UI.anim($('.eggcv', body), (ctx, t, dt, w, h) => DragonArt.drawEgg(ctx, r.egg, w / 2, h * 0.9, h * 0.8, t, {}));
    if (r.wild && !p.wildDone) {
      const fx = new DragonArt.FX(r.wild.genes.e1);
      const tmp = { id: 'wildview', stage: r.wild.stage, genes: r.wild.genes, empower: 0 };
      let roar = 1.2; fx.breathe(1);
      UI.anim($('.wildcv', body), (ctx, t, dt, w, h) => { roar = Math.max(0, roar - dt * 0.5); fx.update(dt); DragonArt.draw(ctx, tmp, { x: w * 0.55, y: h * 0.9, scale: Math.min(w / 800, h / 560), t, roar: Math.min(1, roar), snarl: true, fx }); });
    }
    UI.bind(body, {
      again: () => UI.open('explore'), hatch: () => UI.open('hatchery'),
      tame: () => {
        const d = Game.tame(r.wild);
        if (d === null) return;
        p.wildDone = true;
        if (d) { Game.toast(`🎉 ${Genetics.species(d.genes)} tamed! Welcome, ${d.name}.`, 'good'); UI.open('dragon', { id: d.id }); }
        else UI.render();
      },
      leave: () => { p.wildDone = true; UI.render(); },
    });
  },
};

// ---- Arena ----
UI.screens.arena = {
  title: '⚔️ Battle Arena',
  size: 'wide',
  sig: (p) => [p.sel, Game.count('arena'), Game.s.keeper.level, Game.s.dragons.map((d) => d.id + d.level + (d.busy ? 1 : 0) + Math.floor(d.energy / 25)).join('')].join('|'),
  render(body, p) {
    if (!Game.count('arena')) {
      body.innerHTML = `<div class="empty-state"><div class="big-ic">⚔️</div><p>Build the <b>Battle Arena</b> (unlocks at Keeper level ${BUILDINGS.arena.unlock}) to fight rival keepers for gold and crystals.</p><button class="btn gold" data-act="build">Go to Build menu</button></div>`;
      UI.bind(body, { build: () => UI.open('build') }); return;
    }
    const ok = (d) => d.stage !== 'hatchling' && !d.busy && d.energy >= 25;
    const fighters = Game.s.dragons.filter((d) => d.stage !== 'hatchling');
    if (!p.sel || !Game.dragon(p.sel) || !ok(Game.dragon(p.sel))) p.sel = (fighters.find(ok) || {}).id;
    const me = Game.dragon(p.sel);
    UI.tempDragons = {};
    body.innerHTML = `<h3>Choose your champion</h3>
      <div class="dgrid small">${fighters.map((d) => UI.dragonCard(d, { act: 'sel', selected: d.id === p.sel, disabled: !ok(d), extra: `<div class="mini-bars">${UI.bar(d.energy, 100, 'energy', '⚡ ' + Math.floor(d.energy))}</div>` })).join('') || '<p class="muted">You need a juvenile or adult dragon.</p>'}</div>
      <div class="tiers">${ARENA_TIERS.map((tier) => {
        const lock = Game.s.keeper.level < tier.keeperLvl;
        const opps = lock ? [] : Battle.opponents(tier);
        opps.forEach((o) => { UI.tempDragons[o.dragon.id] = o.dragon; });
        return `<div class="tier ${lock ? 'locked' : ''}"><div class="tier-head"><b>${tier.name}</b><span>Rival levels ${tier.lvl[0]}–${tier.lvl[1]} · Prize ${Game.costStr(tier.reward)}</span>${lock ? `<span class="block">🔒 Keeper level ${tier.keeperLvl}</span>` : ''}</div>
          <div class="opps">${opps.map((o, i) => `<div class="opp"><canvas data-portrait="${o.dragon.id}" width="180" height="110"></canvas><div class="dc-name">${U.esc(o.keeper)}</div><div class="dc-sub">${U.esc(o.dragon.name)} · ${Genetics.species(o.dragon.genes)}</div>
            <div class="dc-meta">${UI.rarityTag(o.dragon.genes)} <span>Lv ${o.dragon.level}</span> <span>⚡${Game.power(o.dragon)}</span></div>
            ${me ? (() => { const mine = Battle.bestBreath({ d: me }, o.dragon), theirs = Battle.bestBreath({ d: o.dragon }, me); const c = (v) => (v > 1.05 ? 'good' : v < 0.95 ? 'bad' : ''); return `<div class="mu"><span>Your breath <b class="${c(mine)}">×${Math.round(mine * 100) / 100}</b></span><span>Theirs <b class="${c(2 - theirs)}">×${Math.round(theirs * 100) / 100}</b></span></div>`; })() : ''}
            <button class="btn ${me && Game.power(me) >= Game.power(o.dragon) ? 'gold' : ''}" data-act="fight" data-tier="${tier.id}" data-i="${i}" ${me ? '' : 'disabled'}>⚔️ Fight</button></div>`).join('')}</div></div>`;
      }).join('')}</div>`;
    UI.bind(body, {
      sel: ({ id }) => { const d = Game.dragon(id); if (d && ok(d)) { p.sel = id; UI.render(); } },
      fight: ({ tier, i }) => {
        const T = ARENA_TIERS.find((x) => x.id === tier);
        UI.open('battle', { me: p.sel, tier: T, opp: Battle.opponents(T)[+i] });
      },
    });
  },
};

// ---- Battle ----
UI.screens.battle = {
  title: '⚔️ Battle!',
  size: 'battle',
  modal: true,
  render(body, p) {
    const me = Battle.fighter(Game.dragon(p.me)), foe = Battle.fighter(p.opp.dragon);
    const B = { me, foe, busy: false, over: false, floats: [], round: 1, intent: null, usage: {}, log: [`${p.opp.keeper} sends out ${p.opp.dragon.name}!`, 'Watch what it plans to do next, then pick your counter.'] };
    this.B = B;
    const hud = (f, side, sub) => `<div class="bhud ${side}"><div class="bn">${U.esc(f.d.name)} <small>${sub}</small></div><div class="hp">${UI.bar(1, 1, 'hp', '')}</div><div class="sub2"><span class="stam">${UI.bar(0, 1, 'stam', '')}</span><span class="fury">${UI.bar(0, 1, 'fury', '')}</span></div><div class="bstatus"></div>${side === 'right' ? '<div class="bintent"></div>' : ''}</div>`;
    body.innerHTML = `<div class="battle">
      <canvas class="bcv"></canvas>
      ${hud(me, 'left', `Lv ${me.d.level}`)}
      ${hud(foe, 'right', `Lv ${foe.d.level} · ${U.esc(p.opp.keeper)}`)}
      <div class="blog" id="blog"></div>
      <div class="bmoves" id="bmoves"></div>
      <div class="bresult hidden" id="bresult"></div>
    </div>`;
    const movesEl = $('#bmoves', body);
    const renderMoves = () => {
      movesEl.innerHTML = Battle.moves(me).map((m, i) => {
        const dis = B.busy || B.over || !Battle.usable(me, m);
        const adv = m.el ? Battle.advantage(m.el, foe.d) : 1;
        let sub = '';
        if (m.id === 'breath') { const L = Battle.advLabel(adv); sub = `<small class="${L.cls}">${L.text}</small><small>${m.cost} stamina · ${m.effect.short}</small>`; }
        else if (m.id === 'guard') sub = me.guardCd ? '<small class="bad">Recovering</small>' : '<small>Goes first · Blocks &amp; counters</small>';
        else if (m.id === 'claw') { const dc = Battle.doubleChance(me, foe); sub = `<small>Ignores elements</small><small>+10 stamina${dc > 0.04 ? ` · ${Math.round(dc * 100)}% double` : ''}</small>`; }
        else if (m.id === 'roar') sub = '<small>+30 Fury · +15 stamina</small>';
        else if (m.fury) sub = `<small>${me.fury >= 100 ? 'Ready!' : Math.floor(me.fury) + ' / 100'}</small>`;
        return `<button class="mvbtn ${m.fury ? 'fury' : ''}" data-i="${i}" ${dis ? 'disabled' : ''} title="${m.desc}"><span>${m.icon}</span>${m.name}${sub}</button>`;
      }).join('') + `<button class="mvbtn ghost" data-flee="1"><span>🏳️</span>Forfeit</button>`;
    };
    const statusChips = (f) => Object.entries(f.status).map(([k, n]) => { const ef = Battle.effectById(k); return `<span class="schip ${Battle.BAD.includes(k) ? 'bad' : 'good'}" title="${ef.desc}">${ef.icon} ${ef.name} <b>${n}</b></span>`; }).join('')
      + (f.guardCd ? '<span class="schip" title="Guard can\'t be used two rounds in a row.">🛡️ Recovering</span>' : '');
    const updHud = () => {
      if (!$('.bhud.left', body) || UI.screens.battle.B !== B) return;
      const set = (side, f) => {
        const h = $(`.bhud.${side}`, body);
        $('.hp .fill', h).style.width = (f.hp / f.max * 100) + '%'; $('.hp span', h).textContent = `${f.hp} / ${f.max}`;
        $('.stam .fill', h).style.width = f.stamina + '%'; $('.stam span', h).textContent = `Stamina ${Math.floor(f.stamina)}`;
        $('.fury .fill', h).style.width = f.fury + '%'; $('.fury span', h).textContent = f.fury >= 100 ? 'FURY READY' : `Fury ${Math.floor(f.fury)}`;
        $('.bstatus', h).innerHTML = statusChips(f);
      };
      set('left', me); set('right', foe);
      const it = $('.bintent', body);
      let vs = '';
      if (B.intent && B.intent.id === 'breath') { const L = Battle.advLabel(Battle.advantage(B.intent.el, me.d)); vs = ` <em class="${L.cls === 'good' ? 'bad' : L.cls === 'bad' ? 'good' : ''}">${L.text.replace(/ ×.*/, '')} vs you</em>`; }
      it.innerHTML = B.intent && !B.over ? `<small>Next move</small> ${Battle.intentText(B.intent)}${vs}` : '';
      it.className = 'bintent' + (B.intent && !B.over ? ' ' + B.intent.id : '');
      const lg = $('#blog', body);
      lg.textContent = B.log.slice(-3).join('\n');
      lg.style.top = Math.max(...['left', 'right'].map((sd) => { const h = $(`.bhud.${sd}`, body); return h.offsetTop + h.offsetHeight; })) + 10 + 'px';
    };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const layout = {};
    const say = (...lines) => { B.log.push(...lines.filter(Boolean)); updHud(); };
    const float = (side, text, color) => { const pos = layout[side]; if (pos) B.floats.push({ x: pos.x, y: pos.y - 120, text, life: 0, color }); };
    const act = async (att, def, mv, side) => {
      att.anim = { type: mv.id, t0: performance.now() / 1000 };
      if ((mv.id === 'breath' && att.stamina >= 30) || mv.id === 'fury') { att.fx.el = mv.el || att.d.genes.e1; att.fx.breathe(mv.id === 'fury' ? 1.4 : 1.0); }
      await sleep(mv.id === 'guard' || mv.id === 'roar' ? 300 : mv.id === 'claw' ? 320 : 650);
      if (UI.screens.battle.B !== B) return;
      const r = Battle.resolve(att, def, mv);
      const other = side === 'me' ? 'foe' : 'me';
      // track which stats the player's dragon leaned on (a win strengthens that stat)
      const use = (k, n = 1) => { B.usage[k] = (B.usage[k] || 0) + n; };
      if (side === 'me') {
        if (mv.id === 'claw') use('str'); else if (mv.id === 'breath' && !r.fizzle) use('pow');
        else if (mv.id === 'fury') use(me.s.pow >= me.s.str ? 'pow' : 'str');
      } else {
        if (r.miss && !r.fizzle && mv.id !== 'guard') use('agi', 1.5);
        if (me.guard && r.dmg) use('vit', 1.5);
      }
      if (r.dmg) def.hit = performance.now() / 1000;
      if (mv.id === 'guard') float(side, '🛡️', '#9ad8ff');
      else if (mv.id === 'roar') float(side, '📣', '#ffb040');
      else float(other, r.fizzle ? 'FIZZLE' : r.miss ? 'MISS' : `-${r.dmg}${r.double ? ' ×2' : ''}${r.crit ? '!' : ''}`, r.miss ? '#ddd' : r.adv > 1.01 ? '#ffcf40' : '#ff6a5a');
      if (r.counter) { att.hit = performance.now() / 1000; setTimeout(() => float(side, `-${r.counter}`, '#9ad8ff'), 250); }
      say(r.text, ...r.notes);
      await sleep(r.notes.length ? 950 : 650);
    };
    const newRound = () => { B.intent = Battle.ai(foe, me); B.busy = false; renderMoves(); updHud(); };
    const finish = async (win, forfeit) => {
      if (B.over) return;
      B.over = true; B.intent = null; renderMoves(); updHud();
      await sleep(700);
      const out = Game.arenaReward(p.tier, win, me.d, { usage: B.usage, forfeit });
      delete Battle.rivals[p.tier.id];
      const res = $('#bresult', body);
      const nm = U.esc(me.d.name);
      const chips = Object.entries(out.res).filter(([, v]) => v).map(([k, v]) => `<div class="lootchip">${RES[k].icon} +${U.fmt(v)}</div>`).join('')
        + `<div class="lootchip">🐉 +${out.xp} XP${out.levelUp ? ` · Level ${out.levelUp}!` : ''}</div>`
        + (out.bonus ? `<div class="lootchip good">${STATS[out.bonus.stat].icon} +${out.bonus.pts} ${STATS[out.bonus.stat].name}</div>` : '');
      const note = win
        ? `<p class="muted">Battle-hardened! ${nm} leaned on its ${STATS[out.bonus.stat].name} in this fight, and it grew permanently stronger.</p>`
        : `<p class="warn">🩹 ${nm} is injured and must rest for <b>${out.injured} minutes</b> before it can fight, train, breed or explore again.</p>`;
      const heal = () => (me.d.busy && me.d.busy.type === 'injured' ? `<button class="btn" data-r="heal">💎 Heal now · ${Game.costStr(Game.healCost(me.d))}</button>` : '');
      res.innerHTML = `<h2>${win ? '🏆 Victory!' : forfeit ? '🏳️ Retreat' : '💀 Defeat'}</h2><p>${win ? `${nm} triumphs over ${U.esc(foe.d.name)}!` : forfeit ? `${nm} limps away from the fight.` : `${U.esc(foe.d.name)} was too strong this time. Train harder!`}</p>
        <div class="loot">${chips}</div>${note}
        <div class="row center"><button class="btn gold" data-r="arena">Back to Arena</button>${win ? '<button class="btn" data-r="train">🏋️ Train</button>' : ''}<span class="healslot">${heal()}</span></div>`;
      res.classList.remove('hidden');
      res.onclick = (e) => {
        const b = e.target.closest('[data-r]'); if (!b) return;
        if (b.dataset.r === 'heal') { if (Game.healNow(me.d)) { $('.healslot', res).innerHTML = ''; $('.warn', res).textContent = `🩹 ${me.d.name} is healed and ready to fight again.`; } return; }
        UI.open(b.dataset.r, b.dataset.r === 'train' ? { sel: me.d.id } : {});
      };
      if (win) me.anim = { type: 'win', t0: performance.now() / 1000 };
    };
    B.finish = finish;
    movesEl.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled || B.busy || B.over) return;
      if (b.dataset.flee) { UI.confirm('<h3>Forfeit the battle?</h3><p>You will receive the consolation prize only, and ${U.esc(me.d.name)} will need ${Game.FORFEIT_MIN} minutes to recover. (A defeat means ${Game.INJURY_MIN} minutes.)</p>', () => finish(false, true), 'Forfeit'); return; }
      const mv = Battle.moves(me)[+b.dataset.i];
      if (!Battle.usable(me, mv)) return;
      B.busy = true; renderMoves();
      const fm = B.intent || Battle.ai(foe, me);
      const order = Battle.meFirst(me, mv, foe, fm) ? [[me, foe, mv, 'me'], [foe, me, fm, 'foe']] : [[foe, me, fm, 'foe'], [me, foe, mv, 'me']];
      if (order[0][3] === 'me' && mv.id !== 'guard' && fm.id !== 'guard') B.usage.spd = (B.usage.spd || 0) + 0.6;
      for (const [a, d, m, side] of order) {
        if (a.hp <= 0 || d.hp <= 0) break;
        await act(a, d, m, side);
        if (UI.screens.battle.B !== B) return;
      }
      if (me.hp > 0 && foe.hp > 0) {
        const ticks = [...Battle.endRound(me), ...Battle.endRound(foe)];
        if (ticks.length) { say(...ticks); await sleep(700); }
      }
      if (UI.screens.battle.B !== B) return;
      updHud();
      if (foe.hp <= 0) return finish(true);
      if (me.hp <= 0) return finish(false);
      B.round++;
      newRound();
    };
    newRound();
    // render loop
    UI.anim($('.bcv', body), (ctx, t, dt, w, h) => {
      // arena backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
      sky.addColorStop(0, '#f2a65a'); sky.addColorStop(1, '#7a4a5a');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#5a4a48'; ctx.fillRect(0, h * 0.32, w, h * 0.3);
      for (let i = 0; i < 26; i++) { const x = i * w / 25; ctx.fillStyle = 'rgba(30,20,20,0.6)'; ctx.beginPath(); ctx.moveTo(x - 10, h * 0.62); ctx.lineTo(x - 10, h * 0.4); ctx.arc(x, h * 0.4, 10, Math.PI, 0); ctx.lineTo(x + 10, h * 0.62); ctx.fill(); }
      for (let i = 0; i < 160; i++) { const x = (i * 97) % w, y = h * 0.34 + ((i * 53) % 30); ctx.fillStyle = `hsl(${(i * 47) % 360},40%,${40 + Math.sin(t * 6 + i) * 8}%)`; ctx.beginPath(); ctx.arc(x, y + Math.sin(t * 8 + i) * 1.5, 3, 0, 7); ctx.fill(); }
      const fl = ctx.createLinearGradient(0, h * 0.6, 0, h);
      fl.addColorStop(0, '#c9a670'); fl.addColorStop(1, '#8a6a40');
      ctx.fillStyle = fl; ctx.fillRect(0, h * 0.6, w, h * 0.4);
      const sc = Math.min(w / 1700, h / 820);
      const now = performance.now() / 1000;
      const drawF = (f, side) => {
        const flip = side === 'foe';
        let x = side === 'me' ? w * 0.26 : w * 0.74, y = h * 0.9;
        let roar = 0;
        const a = f.anim, el = a ? now - a.t0 : 99;
        if (a && a.type === 'claw' && el < 0.7) x += (flip ? -1 : 1) * Math.sin(Math.min(1, el / 0.7) * Math.PI) * w * 0.22;
        if (a && (a.type === 'breath' || a.type === 'fury') && el < 1.5) roar = Math.min(1, el * 4) * (el < 1.2 ? 1 : 1 - (el - 1.2) / 0.3);
        if (a && a.type === 'fury' && el < 0.9) x += (flip ? -1 : 1) * Math.sin(Math.min(1, el / 0.9) * Math.PI) * w * 0.15;
        if (a && a.type === 'win') roar = el < 2 ? 1 : 0;
        if (a && a.type === 'roar' && el < 1.1) roar = Math.min(1, el * 5) * (el < 0.8 ? 1 : (1.1 - el) / 0.3);
        if (f.hit && now - f.hit < 0.4) x += Math.sin((now - f.hit) * 60) * 8;
        if (f.hp <= 0) y += Math.min(30, (now - (f.hit || now)) * 40);
        const dist = (w * 0.48) / (sc * STAGES[f.d.stage].size);
        f.fx.range = dist * 0.85; f.fx.target = { x: dist, y: -40 };
        f.fx.update(dt);
        layout[side] = { x, y };
        ctx.save();
        if (f.hp <= 0) ctx.globalAlpha = Math.max(0.35, 1 - (now - (f.hit || now)));
        DragonArt.draw(ctx, f.d, { x, y, scale: sc, flip, t: t + (flip ? 3 : 0), roar, snarl: true, fx: f.fx });
        ctx.restore();
        if (f.hit && now - f.hit < 0.25) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,230,200,${0.6 * (0.25 - (now - f.hit))})`; ctx.beginPath(); ctx.arc(x, y - 110 * sc * 2, 110 * sc * 2, 0, 7); ctx.fill(); ctx.restore(); }
        const aura = { burn: '255,120,30', chill: '140,220,255', drench: '60,150,255', fear: '150,60,220', armor: '200,160,100' };
        for (const k of Object.keys(f.status)) {
          if (!aura[k]) continue;
          const pulse = 0.18 + Math.sin(now * (k === 'burn' ? 9 : 3) + x) * 0.07;
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(x, y - 80 * sc * 2, 10, x, y - 80 * sc * 2, 220 * sc * 2);
          g.addColorStop(0, `rgba(${aura[k]},${pulse})`); g.addColorStop(1, `rgba(${aura[k]},0)`);
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y - 80 * sc * 2, 240 * sc * 2, 160 * sc * 2, 0, 0, 7); ctx.fill(); ctx.restore();
        }
        if (f.guard) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(120,200,255,0.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y - 90 * sc * 2, 230 * sc * 2, 150 * sc * 2, 0, 0, 7); ctx.stroke(); ctx.restore(); }
      };
      drawF(me, 'me'); drawF(foe, 'foe');
      for (const fl2 of B.floats) { fl2.life += dt; fl2.y -= dt * 40; }
      B.floats = B.floats.filter((q) => q.life < 1.4);
      ctx.textAlign = 'center'; ctx.font = 'bold 34px Cinzel, Georgia, serif';
      for (const q of B.floats) { ctx.globalAlpha = 1 - q.life / 1.4; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(q.text, q.x, q.y); ctx.fillStyle = q.color; ctx.fillText(q.text, q.x, q.y); }
      ctx.globalAlpha = 1;
    });
  },
};

// ---- Forge / Ritual Altar ----
UI.screens.forge = {
  title: '✨ Ritual Altar — Design a Dragon',
  size: 'wide',
  render(body) {
    if (!Game.count('altar')) {
      body.innerHTML = `<div class="empty-state"><div class="big-ic">✨</div><p>Build the <b>Ritual Altar</b> (unlocks at Keeper level ${BUILDINGS.altar.unlock}) to design and summon dragons of your own creation.</p><p class="muted">You can still play with the designer below — summoning requires the altar.</p><button class="btn gold" data-act="build">Go to Build menu</button></div><div class="forge-holder"></div><div class="row end" id="forgeFoot"></div>`;
    } else body.innerHTML = `<div class="forge-holder"></div><div class="row end" id="forgeFoot"></div>`;
    if (!UI.forge || UI.forge.intro) UI.forge = { genes: Genetics.randomGenes(), name: randomDragonName(), sex: 'female', stageIdx: 0 };
    const holder = $('.forge-holder', body);
    holder.innerHTML = UI.forgeHTML(false);
    UI.mountForge(holder, false);
    const foot = () => {
      const c = Game.designCost(UI.forge.genes);
      $('#forgeFoot', body).innerHTML = `<span class="muted">Summoning cost: ${Game.costStr(c)}</span><button class="btn gold big" data-act="summon" ${Game.count('altar') ? '' : 'disabled'}>✨ Summon egg</button>`;
    };
    UI.onForgeChange = foot; foot();
    UI.bind(body, {
      build: () => UI.open('build'),
      summon: () => {
        const f = UI.forge;
        if (Game.s.dragons.length + Game.s.eggs.length >= Game.capacity() + Game.hatcherySlots() + 2) { Game.toast('Make room first — your roosts and hatchery are full.', 'bad'); return; }
        if (Game.summonDesign(JSON.parse(JSON.stringify({ ...f.genes, seed: (Math.random() * 1e9) | 0 })), (f.name || '').trim(), f.sex)) UI.open('hatchery');
      },
    });
  },
  onClose() { UI.onForgeChange = null; },
};

// ---- Quests ----
UI.screens.quests = {
  title: '📜 Quests',
  size: 'mid',
  render(body) {
    const done = new Set(Game.s.quests), active = new Set(Game.activeQuests().map((q) => q.id));
    body.innerHTML = `<div class="qlist">${QUESTS.map((q) => `<div class="q ${done.has(q.id) ? 'done' : active.has(q.id) ? 'active' : 'future'}"><span>${done.has(q.id) ? '✅' : active.has(q.id) ? '◆' : '🔒'}</span><div>${done.has(q.id) || active.has(q.id) ? q.text : '???'}</div><small>${Object.entries(q.reward).map(([k, v]) => RES[k].icon + ' ' + v).join(' ')}</small></div>`).join('')}</div>`;
  },
};

// ---- Help ----
UI.screens.help = {
  title: '🐉 How to be a Dragon Keeper',
  size: 'mid',
  render(body) {
    body.innerHTML = `<div class="help">
      <div class="hrow"><b>🏝️ Your island</b><p>Drag to pan, scroll to zoom. Click buildings to collect resources and upgrade them. Click trees 🌳 and rocks 🪨 to harvest wood and stone.</p></div>
      <div class="hrow"><b>🍖 Raise</b><p>Hatchlings grow when fed and happy. Feed and pet them — they become juveniles, then fearsome adults.</p></div>
      <div class="hrow"><b>🧭 Search</b><p>Send expeditions to find wild eggs, tame wild dragons, and gather loot. Higher keeper levels unlock new regions.</p></div>
      <div class="hrow"><b>🏋️ Train</b><p>Train stats at the Training Grounds and empower adults with crystals. ❤️ Vitality adds HP and armor, 💪 Strength powers claws, 🔥 Breath powers breath attacks, 🌀 Agility helps you dodge, and 💨 Speed lets you act first and sometimes strike twice with claws.</p></div>
      <div class="hrow"><b>⚔️ Battle</b><p>Your rival shows its <b>next move</b> — counter it! 🛡️ Guard always goes first, blocks half the damage and all breath effects, and counter-attacks (hardest against claws), but can't be used two rounds in a row. 📣 Roar builds Fury — perfect while the rival is guarding. Each element's breath has an effect: 🔥 burn, ❄️ chill (acts last, can't dodge), ⚡ shock (drains stamina), 💧 drench (weakens breath), 🪨 stoneskin, 🌿 regrowth, 🌑 terror (may miss), ☀️ radiance (heals and cleanses). Shock a rival below 30 stamina and its breath fizzles! Win and your dragon earns XP plus a permanent boost to the stat it used most. Lose and it's injured for 20 minutes (10 if you forfeit) — heal it early with crystals.</p></div>
      <div class="hrow"><b>🔥 Element matchups</b><p>Breath damage depends on elements — read across: your breath (left) against their element (top). Elements resist their own breath, and some matchups are lopsided (Earth shrugs off Storm, Light scorches Shadow). 🗡️ Claws ignore elements, so claw a rival that resists your breath. Dual-element dragons multiply both.</p>${UI.matchupChart()}</div>
      <div class="hrow"><b>💞 Breed</b><p>Pair a male and female adult in the Breeding Cave. Mixing elements creates hybrid species — 36 in total!</p></div>
      <div class="hrow"><b>✨ Design</b><p>At the Ritual Altar you can design a dragon from scratch and summon it.</p></div>
      <div class="row end"><button class="btn gold" data-act="ok">Let's go!</button></div></div>`;
    UI.bind(body, { ok: () => UI.close() });
  },
};

// ---- Menu / keeper ----
UI.screens.menu = {
  title: '🏠 Keeper',
  size: 'mid',
  render(body) {
    const s = Game.s, k = s.keeper;
    const species = new Set(s.dragons.map((d) => Genetics.species(d.genes)));
    body.innerHTML = `<div class="keeper-card"><canvas class="kcv"></canvas><div>
      <h2>${U.esc(k.name)}</h2><div class="tags"><span class="tag">${k.gender === 'male' ? '♂ Male' : '♀ Female'} Keeper</span><span class="tag">Level ${k.level}</span></div>
      ${UI.bar(k.xp, Game.xpNeed(k.level), 'xp', `${Math.floor(k.xp)} / ${Game.xpNeed(k.level)} XP`)}
      <div class="kv"><span>Dragons</span><b>${s.dragons.length}</b></div><div class="kv"><span>Species discovered</span><b>${species.size} / ${Object.keys(SPECIES).length}</b></div>
      <div class="kv"><span>Eggs hatched</span><b>${s.stats.hatched}</b></div><div class="kv"><span>Arena wins</span><b>${s.stats.wins}</b></div>
      <div class="kv"><span>Island beauty</span><b>${Game.beauty()}</b></div></div></div>
      <div class="row"><button class="btn" data-act="help">❓ How to play</button><button class="btn" data-act="quests">📜 Quests</button><button class="btn" data-act="save">💾 Save now</button><button class="btn ghost danger" data-act="reset">🗑️ Start over</button></div>
      <p class="muted small">Your progress saves automatically in this browser.</p>`;
    UI.anim($('.kcv', body), (ctx, t, dt, w, h) => { const sz = Math.min(w, h); KeeperArt.draw(ctx, k, (w - sz) / 2, (h - sz) / 2, sz, t); });
    UI.bind(body, {
      help: () => UI.open('help'), quests: () => UI.open('quests'),
      save: () => { Game.save(); Game.toast('Game saved.', 'good'); },
      reset: () => UI.confirm('<h3>Start a new game?</h3><p>This permanently erases your island, dragons and keeper.</p>', () => Game.reset(), 'Erase & restart'),
    });
  },
};
