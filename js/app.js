// MeLab — точка входа. Защищённый запуск: ничего не зависает, ошибки видны на экране.
import { initStore, Bus , save } from './store.js';
import * as Store from './store.js';
import { Covers } from './covers.js';
import { Files } from './files.js';
import { Player } from './audio.js';
import { UI } from './ui/index.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

async function boot(){
  try {
    await initStore();
    // пользовательские обложки живут файлами в MeLab/covers; IndexedDB мигрирует один раз и удаляется
    const coverApi = {
      async list(){ try { const r = await fetch('/api/coverlist'); return r.ok ? await r.json() : {} } catch { return {} } },
      async put(id, blob){ const r = await fetch('/api/coverput?id=' + encodeURIComponent(id), { method: 'POST', headers: { 'Content-Type': blob.type || 'image/jpeg' }, body: blob }); if (!r.ok) throw 0; return (await r.json()).url },
      async del(id){ try { await fetch('/api/coverdel?id=' + encodeURIComponent(id), { method: 'POST' }) } catch {} }
    };
    Covers.loadCustom = async () => {
      if (!Store.DB.settings.coversMigrated) {
        try {
          const old = await new Promise(res => { const rq = indexedDB.open('melab-covers', 1);
            rq.onupgradeneeded = () => rq.result.createObjectStore('covers');
            rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null) });
          if (old) {
            const entries = await new Promise(res => { const out = []; const tx = old.transaction('covers', 'readonly').openCursor();
              tx.onsuccess = e => { const c = e.target.result; if (c) { out.push([c.key, c.value]); c.continue() } else res(out) };
              tx.onerror = () => res(out) });
            for (const [id, blob] of entries) { try { await coverApi.put(id, blob) } catch {} }
            old.close(); try { indexedDB.deleteDatabase('melab-covers') } catch {}
          }
        } catch {}
        Store.DB.settings.coversMigrated = true;
        Store.save();
      }
      const list = await coverApi.list();
      Covers.custom.clear();
      for (const id in list) Covers.custom.set(id, list[id]);
    };
    Covers.setCustom = async (id, blob) => {
      if (blob) { try { Covers.custom.set(id, await coverApi.put(id, blob)) } catch { Store.Bus.emit('toast', { msg: 'Не удалось сохранить обложку на сервере', type: 'err' }); return } }
      else { await coverApi.del(id); Covers.custom.delete(id) }
      Store.Bus.emit('change');
    };
    await Promise.race([Covers.loadCustom(), wait(2500)]);
    await Promise.race([Files.init(), wait(3000)]);
    Files.repairCovers().catch(() => {});
    (async () => {
      try {
        const paths = [];
        for (const arr of [Store.DB.tracks, Store.DB.movies, Store.DB.photos, Store.DB.games])
          for (const it of arr) if (it.mode === 'server' && it.path) paths.push(it.path);
        if (!paths.length) return;
        const r = await fetch('/api/missing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paths }) });
        if (!r.ok) return;
        const missing = await r.json();
        if (Store.pruneMissingPaths(missing)) Store.Bus.emit('change');
      } catch {}
    })();
    Player.init();
    UI.init();
    fetch('/api/version').then(r => r.ok ? r.json() : null).then(v => {
      if (!v) return;
      window.__melabVerText = 'v' + v.version + (v.build ? '.' + v.build : '') + (v.hash ? ' · ' + v.hash : '') + (v.dirty ? '*' : '') + ' · порт ' + (v.port || location.port);
      const sv = document.getElementById('srv-ver'); if (sv) sv.textContent = 'Сервер: ' + window.__melabVerText;
      const el = document.querySelector('.side-foot .side-ver'); if (!el) return;
      el.textContent = 'MeLab v' + v.version + (v.build ? '.' + v.build : '');
    }).catch(() => {});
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