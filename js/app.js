// MeLab — точка входа. Защищённый запуск: ничего не зависает, ошибки видны на экране.
import { initStore, Bus } from './store.js';
import { Covers } from './covers.js';
import { Files } from './files.js';
import { Player } from './audio.js';
import { UI } from './ui.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

async function boot(){
  try {
    initStore();
    await Promise.race([Covers.loadCustom(), wait(2500)]);
    await Promise.race([Files.init(), wait(3000)]);
    Files.repairCovers().catch(() => {});
    Player.init();
    UI.init();
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      try { UI.tick(dt) } catch (e) { console.error(e) }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    if (!localStorage.getItem('melab.hello')) {
      localStorage.setItem('melab.hello', '1');
      setTimeout(() => Bus.emit('toast', { msg: 'Добро пожаловать в MeLab! Подключи свои папки в Настройках.', type: 'info' }), 900);
    }
  } catch (e) {
    console.error(e);
    window.__melabFatal && window.__melabFatal(e.stack || e.message || e);
  }
}
boot();