// ---------- Boot & main loop ----------
const Main = {
  started: false,
  boot() {
    if (Game.load()) this.startGame();
    else UI.startIntro();
    let last = performance.now(), frame = 0;
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; frame++;
      const t = now / 1000;
      try {
        if (this.started) {
          // island keeps animating behind panels, but at a lower rate when covered
          const covered = UI.screen && ['wide', 'battle'].includes(UI.screens[UI.screen].size);
          if (!covered || frame % 4 === 0) Island.draw(t, covered ? dt * 4 : dt);
        }
        UI.runAnims(t, dt);
      } catch (e) { console.error(e); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },
  startGame() {
    if (this.started) return;
    this.started = true;
    document.body.classList.add('playing');
    Island.init(document.getElementById('island'));
    UI.buildHUD();
    Game.tick();
    UI.updateHUD();
    setInterval(() => { try { Game.tick(); UI.updateHUD(); UI.tick(); } catch (e) { console.error(e); } }, 250);
    setInterval(() => Game.save(), 5000);
    window.addEventListener('beforeunload', () => Game.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) Game.save(); });
  },
};
window.addEventListener('load', () => Main.boot());
