// MeLab — глобальные события: делегированные клики, ввод, drag&drop, клавиатура.
import { DB, save, Bus, byId, fmt, rate, setRatingQuiet, toggleTag, delTag, createPl, plTracks, plName, removeFromPl, reorderPl, toggleFav, startSession, stopSession, delPl, delAlbum, delMovie, resetLibrary, setArtistBio, setGameBio, setGameField, albumOf, artistOf } from '../store.js';
import { Player } from '../audio.js';
import { Files } from '../files.js';
import { Covers } from '../covers.js';
import { $ } from './helpers.js';

export const events = {
  bindGlobal(){
    document.addEventListener('mousedown', e => { if (e.target.closest?.('[data-bio-cmd],[data-bio-color]')) e.preventDefault(); });
    document.addEventListener('paste', e => {
      const ar = document.getElementById('bio-area');
      if (!ar || !ar.contains(e.target)) return;
      e.preventDefault();
      const txt = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, txt);
      this._bioDraft = ar.innerHTML;
    });
    document.addEventListener('click', e => {
      const c = e.target.closest?.('[data-bio-cmd]'); if (c) { e.preventDefault(); this.bioCmd(c.dataset.bioCmd); return; }
      const sw = e.target.closest?.('[data-bio-color]'); if (sw) { e.preventDefault(); this.bioCmd('foreColor', sw.dataset.bioColor); return; }
    });
    document.addEventListener('selectionchange', () => {
      const ar = document.getElementById('bio-area'); const s = window.getSelection();
      if (ar && s && s.anchorNode && ar.contains(s.anchorNode)) { this._bioRange = s.rangeCount ? s.getRangeAt(0).cloneRange() : null; this.bioBar(); }
    });
    document.addEventListener('error', e => {
      const el = e.target;
      if (el && el.tagName === 'IMG' && !el.dataset.fb) { el.dataset.fb = 1; el.src = Covers.album(7, 'MeLab') }
    }, true);
    document.addEventListener('click', e => {
      if (!(e.target instanceof Element)) return;
      const t = e.target.closest?.('[data-act]');
      if (e.target.matches('[data-sel]')) return;
      const rz = e.target.closest?.('.t-rate');
      if (rz && (!t || !rz.contains(t))) return;
      if (t && t.dataset.act === 'play-track') {
        const cell = t.querySelector('.t-rate');
        if (cell) {
          const cr = cell.getBoundingClientRect(), rr = t.getBoundingClientRect();
          if (e.clientX >= cr.left && e.clientX <= cr.right && e.clientY >= rr.top && e.clientY <= rr.bottom) return;
        }
      }
      if (!t) { if (!e.target.closest?.('.omni')) $('#omni-results').classList.remove('open'); return }
      const act = t.dataset.act, id = t.dataset.id;
      const stop = () => { e.stopPropagation(); e.preventDefault() };
      switch (act) {
        case 'nav': case 'goto': stop(); location.hash = t.dataset.h; this.closeDrawer(); break;
        case 'tag-page': stop(); location.hash = '#/tag/' + id; this.closeDrawer(); break;
        case 'edit-track': { stop(); this.editTrack(id); break }
        case 'track-video': { stop(); this.openVideo(id); break }
        case 'yt-close': { stop(); this.closeVideo(); break }
        case 'play-track': { stop(); const tr = byId('tracks', id); if (!tr) break;
          const lp = t.dataset.list || '';
          if (lp.startsWith('pl:')) { const pl = byId('playlists', lp.slice(3)); const list = plTracks(pl);
            Player.shuffle = false; Player.playList(list, Math.max(0, list.findIndex(x => x.id === id))); Player.queueSource = pl.id; this.updatePlayer(); break }
          const alb = t.dataset.album; const list = alb ? DB.tracks.filter(x => x.album === alb).sort((a, b) => { const d = t => { const dir = String(t.path || '').replace(/\\/g, '/').split('/').slice(-2, -1)[0] || ''; const m = dir.match(/^(?:cd|disc|disk|диск)\s*(\d+)$/i) || dir.match(/^(\d+)$/); if (m) return +m[1]; if (/bonus|бонус/i.test(dir)) return 900; if (/^(album|main|основн)/i.test(dir)) return 0; return 1; }; return (d(a) - d(b)) || ((a.no || 0) - (b.no || 0)); }) : DB.tracks;
          Player.playList(list, Math.max(0, list.findIndex(x => x.id === id))); break }
        case 'omni-play': { stop(); const tr = byId('tracks', id); if (tr) Player.playTrack(tr); $('#omni-results').classList.remove('open'); $('#omni').value = ''; break }
        case 'play-album': stop(); Player.playAlbum(id); break;
        case 'play-artist': { stop(); const list = DB.tracks.filter(x => x.artist === id); Player.playList(list, 0); break }
        case 'queue-album': stop(); DB.tracks.filter(x => x.album === id).forEach(x => Player.addQueue(x.id)); this.toast('Альбом добавлен в очередь', 'ok'); break;
        case 'queue-artist': stop(); DB.tracks.filter(x => x.artist === id).forEach(x => Player.addQueue(x.id)); this.toast('Все треки в очереди', 'ok'); break;
        case 'play-next': stop(); Player.playNext(id); this.toast('Будет играть следующим', 'ok'); break;
        case 'queue-add': stop(); Player.addQueue(id); this.toast('Добавлено в очередь', 'ok'); break;
        case 'toggle': stop(); Player.toggle(); break;
        case 'prev': stop(); Player.prev(); break;
        case 'next': stop(); Player.next(); break;
        case 'shuffle': stop(); Player.shuffle = !Player.shuffle; this.updatePlayer(); break;
        case 'repeat': stop(); Player.repeat = (Player.repeat + 1) % 3; this.updatePlayer();
          this.toast(['Повтор выключен', 'Повтор очереди', 'Повтор трека'][Player.repeat], 'info'); break;
        case 'mute': stop(); Player.mute(); break;
        case 'fav': stop(); if (Player.current) { toggleFav(Player.current.id); this.updatePlayer() } break;
        case 'np-open': stop(); this.openNP(); break;
        case 'pb-album': { stop(); const cur = Player.current; if (cur) { location.hash = '#/album/' + cur.album; this.closeDrawer(); } break }
        case 'bio-edit': { stop(); this._bioKind = t.dataset.kind || 'artist'; this._bioEdit = id; this._bioDraft = byId(this._bioKind === 'game' ? 'games' : 'artists', id)?.bio || ''; this.render();
          setTimeout(() => { const ar = $('#bio-area'); if (ar) { ar.focus(); const r = document.createRange(); r.selectNodeContents(ar); r.collapse(false);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r); this._bioRange = r.cloneRange(); this.bioBar(); } }, 0); break }
        case 'bio-cancel': stop(); this._bioEdit = null; this._bioDraft = ''; this.render(); break;
        case 'bio-save': { stop(); const ar = $('#bio-area'); const html = this.bioClean(ar ? ar.innerHTML : (this._bioDraft || ''));
          this._bioEdit = null; this._bioDraft = ''; (this._bioKind === 'game' ? setGameBio : setArtistBio)(id, html); this.toast('Описание сохранено', 'ok'); break }
        case 'bio-toggle': { stop();
          const v = $('#bio-view'), b = $('#bio-more');
          if (!v || !b) { this._bioOpen = this._bioOpen === id ? null : id; this.render(); break }
          const open = this._bioOpen !== id; this._bioOpen = open ? id : null;
          b.textContent = open ? '−' : '+';
          const from = v.getBoundingClientRect().height;
          const to = open ? v.scrollHeight : 133;
          v.classList.toggle('open', open); v.classList.toggle('clamped', !open);
          v.style.maxHeight = from + 'px'; void v.offsetHeight;
          v.style.maxHeight = to + 'px';
          clearTimeout(this._bioT);
          this._bioT = setTimeout(() => { v.style.maxHeight = this._bioOpen === id ? 'none' : ''; }, 340);
          this.bioFit();
          break }
        case 'np-close': stop(); this.closeNP(); break;
        case 'np-goto-album': stop(); if (t.dataset.id) { this.closeNP(); location.hash = '#/album/' + t.dataset.id } break;
        case 'q-play': stop(); Player.playTrack(Player.queue[+t.dataset.i], null, +t.dataset.i); break;
        case 'q-remove': stop(); Player.removeQueue(+t.dataset.i); break;
        case 'rate': stop(); rate(id, +t.dataset.n); break;
        case 'game-fav': stop(); toggleFav(id); this.render(); break;
        case 'shot-add': stop(); this._shotGame = id; document.getElementById('shotfile').click(); break;
        case 'shot-del': { stop(); const g = byId('games', id); const sh = [...(g.shots || [])]; sh.splice(+t.dataset.i, 1); setGameField(id, { shots: sh }); break }
        case 'shot-open': { stop(); const g = byId('games', id); const sh = g.shots || []; if (!sh.length) break;
          this.lb = { photos: sh.map(d => ({ src: 'shot', data: d, name: 'Скриншот' })), i: +t.dataset.i, scale: 1, tx: 0, ty: 0 };
          document.getElementById('lightbox').classList.remove('hidden'); this.lbShow(); break }
        case 'bg-pick': stop(); this.bgEditor(id); break;
        case 'gmenu': stop(); this.gMenu(id, t); break;
        case 'game-new': stop(); this.gameModal(); break;
        case 'bg-del': stop(); this.closeBgEditor(); setGameField(id, { bg: '' }); this.toast('Фон удалён — снова обложка', 'info'); break;
        case 'tag-edit': stop(); this.tagEditModal(id); break;
        case 'fchip': { stop(); const k = t.dataset.key;
          this.f[k] = this.f[k] === id ? '' : id; this.render(); break }
        case 'drawer': stop(); this.drawer(t.dataset.kind, id); break;
        case 'drawer-close': stop(); this.closeDrawer(); break;
        case 'modal-close': stop(); this.closeModal(); break;
        case 'pl-create': stop(); this.plModal(); break;
        case 'pl-edit-rules': stop(); this.plModal(byId('playlists', id)); break;
        case 'rule-tag': { stop(); const wrap = t.closest('[data-pl]'); const p = byId('playlists', wrap.dataset.pl);
          p.rules = p.rules || {}; const a = p.rules.tags = p.rules.tags || [];
          const i = a.indexOf(id); i >= 0 ? a.splice(i, 1) : a.push(id);
          save(); Bus.emit('change'); break }
        case 'pl-shuffle': { stop(); const p = byId('playlists', id);
          if (!plTracks(p).length) { this.toast('Плейлист пуст — нечего перемешивать', 'info'); break }
          if (p.type === 'manual') {
            this.undoable('Порядок треков перемешан', () => {
              for (let i = p.trackIds.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [p.trackIds[i], p.trackIds[j]] = [p.trackIds[j], p.trackIds[i]] }
              save(); Bus.emit('change');
            });
          } else {
            p.mixSeed = Math.floor(Math.random() * 1e9);
            save(); Bus.emit('change');
            this.toast('Порядок умного плейлиста перемешан', 'ok');
          }
          const list = plTracks(p);
          if (Player.queueSource === id) {
            Player.queue = list; Player.qi = Math.max(0, list.findIndex(t => t.id === Player.current?.id));
            Player.shuffle = false; Bus.emit('queue'); Bus.emit('track');
          }
          break }
        case 'pl-play': { stop(); const p = byId('playlists', id); Player.shuffle = false; Player.playList(plTracks(p), 0); Player.queueSource = id; this.updatePlayer(); break }
        case 'pl-queue': stop(); plTracks(byId('playlists', id)).forEach(x => Player.addQueue(x.id)); this.toast('Плейлист в очереди', 'ok'); break;
        case 'pl-del': stop(); this.confirm(`Удалить плейлист «${plName(byId('playlists', id))}»?`, () =>
          this.undoable('Плейлист удалён', () => delPl(id))); break;
        case 'pl-remove': stop(); removeFromPl(t.dataset.pl, +t.dataset.idx); break;
        case 'track-pl': stop(); this.plPickModal([id]); break;
        case 'album-pl': stop(); this.plPickModal(DB.tracks.filter(x => x.album === id).map(x => x.id)); break;
        case 'open-folder': { stop();
          const list = DB.tracks.filter(x => x.album === id);
          const p = list[0]?.path || '';
          if (!p) { this.toast('У альбома нет пути к файлу', 'info'); break }
          fetch('/api/open-folder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: p }) })
            .then(async r => { if (!r.ok) { const j = await r.json().catch(() => ({})); this.toast('Не удалось открыть папку: ' + (j.error || r.status), 'err'); } })
            .catch(() => this.toast('Сервер не отвечает — запусти start.bat', 'err'));
          break }
        case 'album-writetags': { stop(); const list = DB.tracks.filter(x => x.album === id && Files.canWriteTags(x.fid));
          if (!list.length) { this.toast('Нет треков для записи', 'info'); break }
          this.toast(`Записываю теги в ${list.length} файлов…`, 'info');
          (async () => { let ok = 0, err = 0;
            for (const tr of list) {
              const al = albumOf(tr), ar = al && artistOf(al);
              try { await Files.writeTags(tr.fid, { title: tr.title, no: tr.no, year: tr.year, genre: tr.genre, album: al?.title, artist: ar?.name }); ok++ }
              catch { err++ }
            }
            this.toast(`Готово: ${ok} записано` + (err ? `, ${err} с ошибками` : ''), ok ? 'ok' : 'err');
          })(); break }
        case 'album-del': stop(); this.confirm('Удалить альбом из библиотеки? (файлы на диске не трогаются)', () =>
          this.undoable('Альбом удалён', () => delAlbum(id))); break;
        case 'bulk-clear': stop(); this.sel.clear(); this.render(); break;
        case 'bulk-pl': stop(); this.plPickModal([...this.sel]); break;
        case 'bulk-queue': stop(); [...this.sel].forEach(x => Player.addQueue(x)); this.sel.clear(); this.render(); this.toast('Треки в очереди', 'ok'); break;
        case 'bulk-tag': stop(); this.tagEditModal([...this.sel][0], [...this.sel]); break;
        case 'tag-create': stop(); this.tagModal(); break;
        case 'tag-edit-modal': stop(); this.tagModal(byId('tags', id)); break;
        case 'tag-del': stop(); this.confirm(`Удалить тег «${byId('tags', id).name}»?`, () =>
          this.undoable('Тег удалён', () => delTag(id))); break;
        case 'tag-smart': stop(); { const p = createPl(byId('tags', id).name + ' — микс', 'smart',
          { tags: [id], genre: '', y0: '', y1: '', minRating: '', fmt: '', sort: 'random' });
          location.hash = '#/playlist/' + p.id; break }
        case 'game-play': { stop();
          const proceed = () => {
            startSession(id); this.closeDrawer(); this.toast('Сессия началась — время пошло', 'ok');
            const g = byId('games', id); const gp = g && (g.exe || g.path);
            if (!gp) { this.toast('Укажи путь к exe в карточке игры (карандаш)', 'err'); return; }
            fetch('/api/play', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: gp, game: true }) })
              .then(r => r.json()).then(j => { if (j && j.error) this.toast('Игра не запустилась: ' + j.error, 'err') })
              .catch(() => this.toast('Сервер недоступен — запусти start.bat', 'err'));
          };
          if (DB.session) {
            fetch('/api/session').then(r => r.ok ? r.json() : null).then(j => {
              if (j && j.running) { this.toast('Сначала заверши текущую сессию', 'info'); return; }
              stopSession(); proceed();
            }).catch(() => this.toast('Сначала заверши текущую сессию', 'info'));
          } else proceed();
          break }
        case 'game-stop': stop(); { const sec = stopSession(); fetch('/api/session-stop', { method: 'POST' }).catch(() => {}); this.toast(`Сессия завершена: +${fmt(sec)}`, 'ok'); break }
        case 'game-add': stop(); this.gameModal(); break;
        case 'game-edit': stop(); this.gameModal(byId('games', id)); break;

        case 'copy-track': { stop(); const tr = byId('tracks', id); if (!tr) break;
          const al = albumOf(tr), ar = al && artistOf(al);
          const txt = tr.title + ' — ' + (ar?.name || '');
          navigator.clipboard.writeText(txt).then(() => this.toast('Скопировано: ' + txt, 'ok')).catch(() => this.toast('Не удалось скопировать', 'err'));
          break }
        case 'copy-exe': stop(); navigator.clipboard.writeText(byId('games', id).exe || '').then(() => this.toast('Путь скопирован', 'ok')); break;
        case 'copy-path': stop(); navigator.clipboard.writeText(byId('movies', id).path || byId('movies', id).title || '').then(() => this.toast('Путь скопирован — вставь в MPC-HC (Ctrl+O)', 'ok')); break;
        case 'movie-add': stop(); this.movieModal(); break;
        case 'movie-edit': stop(); this.movieModal(byId('movies', id)); break;
        case 'movie-del': stop(); this.confirm('Удалить фильм из библиотеки?', () =>
          this.undoable('Фильм удалён', () => { delMovie(id); this.closeDrawer() })); break;
        case 'cine-open': { stop(); this.closeDrawer(); const m = byId('movies', id);
          if (m && m.playable === false && m.path) {
            fetch('/api/play', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: m.path, exe: DB.settings.mpcExe || '' }) })
              .then(r => r.json())
              .then(d => this.toast(d.ok ? 'Открыто: ' + (d.player === 'mpc' ? 'MPC-HC' : 'системный плеер') : 'Не удалось: ' + (d.error || ''), d.ok ? 'ok' : 'err'))
              .catch(() => this.toast('Сервер не отвечает. Запусти start.bat', 'err'));
            break }
          this.openCine(id); break }
        case 'cine-close': stop(); this.closeCine(); break;
        case 'cine-toggle': stop(); if (!this.cine) break;
          if (this.cine.m.src === 'file') { const v = $('#cine-video'); v.paused ? v.play() : v.pause() }
          else { this.cine.playing = !this.cine.playing;
            if (this.cine.playing) Player.startScore(this.cine.m.seed + this.cine.m.audioIdx * 17); else Player.stopScore() }
          $('#cine-play').innerHTML = this.cine.playing ? '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>'; break;
        case 'lb-open': stop(); this.openLB(t.dataset.alb, +t.dataset.idx); break;
        case 'lb-close': stop(); this.closeLB(); break;
        case 'lb-prev': stop(); this.lbNav(-1); break;
        case 'lb-next': stop(); this.lbNav(1); break;
        case 'ss-start': stop(); this.ssStart(id); break;
        case 'ss-close': stop(); this.closeSS(); break;
        case 'ss-prev': stop(); if (this.ss) { this.ss.i = (this.ss.i - 1 + this.ss.photos.length) % this.ss.photos.length; this.ssShow() } break;
        case 'ss-next': stop(); if (this.ss) { this.ss.i = (this.ss.i + 1) % this.ss.photos.length; this.ssShow() } break;
        case 'ss-toggle': stop(); if (this.ss) { this.ss.playing = !this.ss.playing;
          $('#ss-play').innerHTML = this.ss.playing ? '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>' } break;
        case 'music-sync': { stop(); const r = DB.settings.roots.find(x => x.kind === 'music');
          if (!r) { this.toast('Сначала подключи папку с музыкой', 'info'); break }
          Files.rescan(r.fid); break }
        case 'untag': { stop(); const item = t.dataset.item, tid = t.dataset.tid;
          this.undoable('Тег убран с объекта', () => toggleTag(item, tid)); break }
        case 'tag-delete-global': { stop(); const tid = t.dataset.id; const item = this._tagEditItem;
          this.confirm(`Удалить тег «${byId('tags', tid).name}» совсем из библиотеки?`, () =>
            this.undoable('Тег удалён', () => { delTag(tid); if (item) this.tagEditModal(item, this._tagEditIds) }));
          break }
        case 'swatch': { stop(); const id = t.closest('.swatches').dataset.colorfor;
          document.getElementById(id).value = t.dataset.c; this.syncColor(id); break }
        case 'swatch-custom': stop(); document.getElementById(t.dataset.id).click(); break;
        case 'path-modal': stop(); this.pathModal(t.dataset.kind); break;
        case 'server-connect': { stop(); const k = t.dataset.kind; const inp = document.getElementById('path-' + k);
          Files.connectServer(k, inp ? inp.value : ''); break }
        case 'folder-connect': stop(); Files.pick(t.dataset.kind); break;
        case 'folder-rescan': stop(); Files.rescan(id); break;
        case 'folder-relink': stop(); Files.relink(id); break;
        case 'folder-disconnect': stop(); this.confirm('Отключить папку? Записи исчезнут из библиотеки (файлы на диске останутся)', () =>
          this.undoable('Папка отключена', () => Files.disconnect(id))); break;
        case 'folder-restore': stop(); Files.restoreAuth().then(n => this.toast(n ? 'Доступ восстановлен' : 'Доступ не выдан', n ? 'ok' : 'err')); break;
        case 'mpc-test': { stop(); const port = +$('#mpc-port').value || 13579;
          DB.settings.mpcPort = port; save();
          const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 2000);
          fetch(`http://localhost:${port}/variables.html`, { mode: 'no-cors', signal: ctrl.signal })
            .then(() => this.toast('MPC-HC на связи! Веб-интерфейс работает', 'ok'))
            .catch(() => this.toast('MPC-HC не отвечает. Запусти плеер и включи Web Interface', 'err')); break }
        case 'data-export': { stop(); const blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'melab-backup.json'; a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 5000); this.toast('Экспорт сохранён', 'ok'); break }
        case 'data-import': stop(); $('#importfile').click(); break;
case 'srv-restart': { stop();
  if (this._restarting) break;
  const go = async () => {
    this._restarting = true;
    let old = '';
    try { old = ((await (await fetch('/api/version')).json()) || {}).instance || '' } catch {}
    try { await fetch('/api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(DB) }) } catch {}
    let r = null;
    try { r = await fetch('/api/restart', { method: 'POST' }) } catch {}
    if (r && r.status === 409) { this._restarting = false; this.toast('Идёт игра — перезапуск недоступен', 'err'); return }
    if (r && r.status === 404) { this._restarting = false; this.toast('Старый server.py: закрой консоль и запусти start.bat заново', 'err'); return }
    if (!r || !r.ok) { this._restarting = false; this.toast('Сервер не отвечает — запусти start.bat', 'err'); return }
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(6,4,14,.93);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#e8e6f0;text-align:center;padding:20px';
    ov.innerHTML = '<div style="font-size:17px;font-weight:600">Перезапуск сервера…</div><div style="opacity:.65">Вкладка обновится сама — как по F5</div>';
    document.body.appendChild(ov);
    const t0 = Date.now();
    const tick = async () => {
      if (Date.now() - t0 > 30000) {
        ov.innerHTML = '<div style="font-size:17px;font-weight:600">Сервер не поднялся за 30 секунд</div><div style="opacity:.65">Посмотри консоль MeLab — возможно, ошибка в коде</div><button class="btn" id="srv-retry">Обновить вкладку</button>';
        document.getElementById('srv-retry').onclick = () => location.reload();
        return;
      }
      try {
        const v = await (await fetch('/api/version', { cache: 'no-store' })).json();
        if (v && v.instance && v.instance !== old) { location.reload(); return }
      } catch {}
      setTimeout(tick, 500);
    };
    setTimeout(tick, 700);
  };
  fetch('/api/session').then(r => r.ok ? r.json() : null).then(j => {
    if (j && j.running) { this.toast('Идёт игра — перезапуск недоступен', 'err'); return }
    go();
  }).catch(() => this.toast('Сервер не отвечает — запусти start.bat', 'err'));
  break }
case 'srv-log': { stop();
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(6,4,14,.93);display:flex;align-items:center;justify-content:center;padding:24px';
  ov.innerHTML = '<div style="width:min(860px,94vw);max-height:86vh;display:flex;flex-direction:column;gap:12px;background:#120a20;border:1px solid #a855f755;border-radius:14px;padding:18px;box-shadow:0 0 40px #a855f733">'
    + '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:16px;color:#e8e6f0">Лог сервера</b><span style="opacity:.55;font-size:12px;color:#e8e6f0">последние 200 строк · melab.log</span>'
    + '<span style="flex:1"></span>'
    + '<button class="btn" data-log="refresh">Обновить</button>'
    + '<button class="btn" data-log="copy">Скопировать</button>'
    + '<button class="btn" data-log="close">✕</button></div>'
    + '<pre data-log="body" style="margin:0;overflow:auto;flex:1;min-height:200px;background:#0a0614;border:1px solid #ffffff14;border-radius:10px;padding:12px;font:12px/1.55 Consolas,monospace;color:#cfc9e6;white-space:pre-wrap;word-break:break-word;scrollbar-width:thin;scrollbar-color:#a855f766 #0a0614">Загрузка…</pre></div>';
  document.body.appendChild(ov);
  const body = ov.querySelector('[data-log="body"]');
  const load = async () => {
    body.textContent = 'Загрузка…';
    try {
      const j = await (await fetch('/api/log', { cache: 'no-store' })).json();
      body.textContent = (j.lines && j.lines.length) ? j.lines.join('\n') : 'Лог пуст — сервер ещё ничего не записал.';
      body.scrollTop = body.scrollHeight;
    } catch { body.textContent = 'Не удалось получить лог: сервер не отвечает.' }
  };
  const close = () => { document.removeEventListener('keydown', onKey); ov.remove() };
  const onKey = e => { if (e.key === 'Escape') close() };
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', e => {
    if (e.target === ov) { close(); return }
    const b = e.target.closest?.('[data-log]'); if (!b) return;
    if (b.dataset.log === 'close') close();
    if (b.dataset.log === 'refresh') load();
    if (b.dataset.log === 'copy') navigator.clipboard.writeText(body.textContent).then(() => this.toast('Лог скопирован', 'ok')).catch(() => this.toast('Не удалось скопировать', 'err'));
  });
  load();
  break }
case 'srv-stop': { stop();
  if (this._stopping) break;
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(6,4,14,.93);display:flex;align-items:center;justify-content:center;padding:24px';
  const panel = html => { ov.innerHTML = '<div style="width:min(480px,94vw);display:flex;flex-direction:column;gap:14px;background:#120a20;border:1px solid #f8717155;border-radius:14px;padding:20px;box-shadow:0 0 40px #f8717122;color:#e8e6f0;text-align:center">' + html + '</div>' };
  const close = () => { document.removeEventListener('keydown', onKey); ov.remove() };
  const onKey = e => { if (e.key === 'Escape' && !this._stopping) close() };
  const doStop = async () => {
    this._stopping = true;
    panel('<div style="font-size:17px;font-weight:600">Останавливаю сервер…</div>');
    try {
      const s = await (await fetch('/api/session')).json();
      if (s && s.running) { this._stopping = false; close(); this.toast('Идёт игра — остановка недоступна', 'err'); return }
    } catch {}
    try { await fetch('/api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(DB) }) } catch {}
    let r = null;
    try { r = await fetch('/api/stop', { method: 'POST' }) } catch {}
    if (r && r.status === 409) { this._stopping = false; close(); this.toast('Идёт игра — остановка недоступна', 'err'); return }
    if (r && r.status === 404) { this._stopping = false; close(); this.toast('Старый server.py: обнови файл и перезапусти start.bat', 'err'); return }
    if (!r || !r.ok) { this._stopping = false; close(); this.toast('Сервер не отвечает — запусти start.bat', 'err'); return }
    panel('<div style="font-size:17px;font-weight:600">Сервер остановлен</div>'
      + '<div style="opacity:.65;font-size:13px;line-height:1.6">Вкладка больше не связана с MeLab.<br>Чтобы включить снова: запусти start.bat (или ярлык автозагрузки) и обнови вкладку.</div>'
      + '<div style="display:flex;gap:9px;justify-content:center"><button class="btn" data-stop="reload">Обновить вкладку</button></div>');
  };
  panel('<div style="font-size:17px;font-weight:600">Остановить сервер?</div>'
    + '<div style="opacity:.65;font-size:13px;line-height:1.6">MeLab полностью выключится, вкладка перестанет работать.<br>Музыка и видео оборвутся. Запущенные игры не закроются.</div>'
    + '<div style="display:flex;gap:9px;justify-content:center"><button class="btn" data-stop="yes" style="color:#f87171;border-color:#f8717155">Остановить</button><button class="btn" data-stop="no">Отмена</button></div>');
  document.body.appendChild(ov);
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', e => {
    if (e.target === ov) { if (!this._stopping) close(); return }
    const b = e.target.closest?.('[data-stop]'); if (!b) return;
    if (b.dataset.stop === 'no') close();
    if (b.dataset.stop === 'yes') doStop();
    if (b.dataset.stop === 'reload') location.reload();
  });
  break }
        case 'data-reset': stop(); this.confirm('Сбросить всё к демо-библиотеке?', () =>
          this.undoable('Сброс выполнен', () => { resetLibrary(); location.reload() })); break;
        case 'cover-pick': stop(); this.coverPickId = id; $('#coverfile').click(); break;
      }
    });
    document.addEventListener('input', e => {
      const el = e.target;
      if (el.type === 'color') { this.syncColor(el.id); return }
      if (el.id === 'newtag-name' || el.id === 'tag-name') {
        const p = document.getElementById((el.id === 'newtag-name' ? 'newtag-color' : 'tag-color') + '-prev');
        if (p) p.textContent = el.value || 'новый тег'; return }
      if (el.id === 'bio-area') { this._bioDraft = el.innerHTML; return }
      if (el.id === 'omni') { this.search(el.value); return }
      if (el.dataset.filter !== undefined) { this.f[el.dataset.filter] = el.value;
        clearTimeout(this._ft); this._ft = setTimeout(() => { this.render();
          const inp = document.querySelector(`[data-filter="${el.dataset.filter}"]`);
          if (inp && inp.type === 'text') { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length) } }, 250); return }
      if (el.dataset.seek !== undefined) { const d = Player.dur(); Player.seek(el.value / 1000 * d);
        el.style.setProperty('--fill', (el.value / 10) + '%'); return }
      if (el.dataset.score !== undefined) {
        const v = +el.value;
        const box = el.closest('.score-box');
        const txt = v ? (v % 1 ? v.toFixed(1) : String(v)) : 'NS';
        const big = box.querySelector('.score-big');
        if (big) { big.textContent = txt; big.style.color = v ? `hsl(${Math.round(v * 12)},85%,60%)` : 'var(--dim)'; }
        el.style.setProperty('--fill', (v * 10) + '%');
        return }
      if (el.dataset.gprog !== undefined) {
        const v = +el.value;
        el.style.setProperty('--fill', v + '%');
        const val = document.getElementById('gprog-val'); if (val) val.textContent = v + '%';
        const bar = document.getElementById('gprog-bar'); if (bar) bar.style.width = v + '%';
        return }
      if (el.dataset.vol !== undefined) { Player.setVol(el.value / 100); el.style.setProperty('--fill', el.value + '%'); return }
      if (el.id === 'cine-seek' && this.cine) { const p = el.value / 1000 * this.cine.dur;
        if (this.cine.m.src === 'file') $('#cine-video').currentTime = p; else this.cine.pos = p;
        el.style.setProperty('--fill', (el.value / 10) + '%'); return }
    });
    document.addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.score !== undefined) { setRatingQuiet(el.dataset.score, +el.value); this.syncScore(el.dataset.score); return }
      if (el.dataset.gprog !== undefined) { setGameField(el.dataset.gprog, { progress: +el.value }); return }
      if (el.dataset.gach !== undefined) {
        const done = +document.getElementById('ach-done').value || 0;
        const total = +document.getElementById('ach-total').value || 0;
        setGameField(el.dataset.gach, { achDone: done, achTotal: total });
        return }
      if (el.id === 'shotfile' && el.files.length && this._shotGame) {
        const gid = this._shotGame; const files = [...el.files]; el.value = '';
        (async () => {
          const g = byId('games', gid); if (!g) return;
          const shots = [...(g.shots || [])];
          for (const f of files) {
            try {
              const bmp = await createImageBitmap(f);
              const sc = Math.min(1, 1280 / bmp.width);
              const cv = document.createElement('canvas');
              cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
              cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
              shots.push(cv.toDataURL('image/jpeg', .82));
            } catch {}
          }
          setGameField(gid, { shots });
          this.toast('Скриншоты добавлены', 'ok');
        })();
        return }
      if (el.id === 'bio-color') { this.bioCmd('foreColor', el.value); return }
      if (el.id === 'mpc-exe') { DB.settings.mpcExe = el.value.trim(); save(); return }
      if (el.dataset.taggroup) { const t = byId('tags', el.dataset.taggroup); if (t) { t.group = el.value; save(); Bus.emit('change') } return }
      if (el.dataset.rule !== undefined) {
        const wrap = el.closest('[data-pl]'); const p = byId('playlists', wrap.dataset.pl);
        p.rules = p.rules || {}; p.rules[el.dataset.rule] = el.value;
        save(); Bus.emit('change'); return }
      if (el.dataset.sel) { el.checked ? this.sel.add(el.dataset.sel) : this.sel.delete(el.dataset.sel);
        const v = $('#view'); const sc = v.scrollTop; this.render(); v.scrollTop = sc; return }
      if (el.dataset.filter !== undefined) { this.f[el.dataset.filter] = el.value; this.render(); return }
      if (el.id === 'cine-audio' && this.cine) { const m = this.cine.m; m.audioIdx = +el.value; save();
        if (m.src !== 'file' && this.cine.playing) Player.startScore(m.seed + m.audioIdx * 17);
        this.toast('Аудиодорожка: ' + m.audio[m.audioIdx], 'info'); return }
      if (el.id === 'cine-subs' && this.cine) { this.cine.m.subIdx = +el.value; save();
        this.toast('Субтитры: ' + this.cine.m.subs[this.cine.m.subIdx], 'info'); return }
      if (el.id === 'bgfile' && this._bgPickId && el.files[0]) {
        const gid = this._bgPickId; const f = el.files[0]; el.value = '';
        (async () => {
          try {
            const bmp = await createImageBitmap(f);
            const sc = Math.min(1, 1920 / bmp.width);
            const cv = document.createElement('canvas');
            cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
            cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
            setGameField(gid, { bg: cv.toDataURL('image/jpeg', .85) });
            if (this._bgEd) this._bgEd.sync();
            this.toast('Фон игры обновлён', 'ok');
          } catch { this.toast('Не удалось прочитать картинку', 'err') }
        })();
        return }
      if (el.id === 'coverfile' && this.coverPickId && el.files[0]) {
        Covers.setCustom(this.coverPickId, el.files[0]); Bus.emit('change'); this.toast('Обложка обновлена', 'ok');
        el.value = ''; this.closeDrawer(); return }
      if (el.id === 'importfile' && el.files[0]) {
        const f = el.files[0]; const rd = new FileReader();
        rd.onload = async () => { try { const data = JSON.parse(rd.result);
          if (data.v !== 1) throw 0;
          const res = await fetch('/api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
          if (!res.ok) throw 0;
          location.reload();
        } catch { this.toast('Неверный файл бэкапа или сервер не отвечает', 'err') } };
        rd.readAsText(f); el.value = ''; return }
    });
    document.addEventListener('dragstart', e => {
      const d = e.target.closest?.('[data-drag]');
      if (d) { this.drag = { type: d.dataset.drag, idx: +d.dataset.idx }; d.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move'; return }
      const c = e.target.closest?.('[data-coverdrop]');
      if (c) this.drag = { type: 'cover', id: c.dataset.coverdrop };
    });
    document.addEventListener('dragend', () => { document.querySelectorAll('.dragging,.dragover').forEach(x => x.classList.remove('dragging', 'dragover')); this.drag = null });
    document.addEventListener('dragover', e => {
      const d = e.target.closest?.('[data-drag]');
      if (d && this.drag && d.dataset.drag === this.drag.type) { e.preventDefault(); d.classList.add('dragover'); return }
      const c = e.target.closest?.('[data-coverdrop]');
      if (c && (this.drag?.type === 'cover' || e.dataTransfer.types.includes('Files'))) { e.preventDefault(); c.classList.add('dragover') }
      const bgz = e.target.closest?.('[data-bgdrop]');
      if (bgz && e.dataTransfer.types.includes('Files')) { e.preventDefault(); bgz.classList.add('dragover') }
    });
    document.addEventListener('dragleave', e => { const d = e.target.closest?.('.dragover'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('dragover') });
    document.addEventListener('drop', e => {
      const d = e.target.closest?.('[data-drag]');
      if (d && this.drag && d.dataset.drag === this.drag.type) {
        e.preventDefault(); const to = +d.dataset.idx;
        if (this.drag.type === 'q') Player.moveQueue(this.drag.idx, to);
        else if (this.drag.type.startsWith('pl:')) reorderPl(this.drag.type.slice(3), this.drag.idx, to);
        this.drag = null; return;
      }
      const c = e.target.closest?.('[data-coverdrop]');
      if (c && e.dataTransfer.files.length) {
        e.preventDefault(); const f = e.dataTransfer.files[0];
        if (f.type.startsWith('image/')) { Covers.setCustom(c.dataset.coverdrop, f); Bus.emit('change'); this.toast('Обложка применена', 'ok') }
        this.drag = null;
      }
      const bgz = e.target.closest?.('[data-bgdrop]');
      if (bgz && e.dataTransfer.files.length) {
        e.preventDefault(); const f = e.dataTransfer.files[0];
        if (f.type.startsWith('image/')) {
          const gid = bgz.dataset.bgdrop;
          (async () => {
            const bmp = await createImageBitmap(f);
            const sc = Math.min(1, 1920 / bmp.width);
            const cv = document.createElement('canvas');
            cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
            cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
            setGameField(gid, { bg: cv.toDataURL('image/jpeg', .85) });
            if (this._bgEd) this._bgEd.sync();
            this.toast('Фон игры обновлён', 'ok');
          })();
        }
        this.drag = null;
      }
    });
    $('#lb-stage').addEventListener('wheel', e => {
      if (!this.lb) return; e.preventDefault();
      this.lb.scale = Math.min(5, Math.max(1, this.lb.scale * (e.deltaY < 0 ? 1.15 : .87)));
      if (this.lb.scale === 1) { this.lb.tx = 0; this.lb.ty = 0 }
      $('#lb-img').style.transform = `translate(${this.lb.tx}px,${this.lb.ty}px) scale(${this.lb.scale})`;
    }, { passive: false });
    let pan = null;
    $('#lb-stage').addEventListener('pointerdown', e => { if (this.lb && this.lb.scale > 1) pan = { x: e.clientX - this.lb.tx, y: e.clientY - this.lb.ty } });
    window.addEventListener('pointermove', e => { if (pan && this.lb) { this.lb.tx = e.clientX - pan.x; this.lb.ty = e.clientY - pan.y;
      $('#lb-img').style.transform = `translate(${this.lb.tx}px,${this.lb.ty}px) scale(${this.lb.scale})` } });
    window.addEventListener('pointerup', () => pan = null);
    document.addEventListener('keydown', e => {
      const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '') || !!document.activeElement?.isContentEditable;
      if (e.key === 'Escape') {
        if (this._gMenu) { this.closeGMenu(); return; }
        if (this._bgEd) { this.closeBgEditor(); return; }
        if (this._bioEdit) { this._bioEdit = null; this._bioDraft = ''; this.render(); return; }
        if (document.getElementById('yt-overlay')) this.closeVideo();
        else if (this.cine) this.closeCine(); else if (this.ss) this.closeSS(); else if (this.lb) this.closeLB();
        else if (!$('#nowplaying').classList.contains('hidden')) this.closeNP();
        else { this.closeModal(); this.closeDrawer(); $('#omni-results').classList.remove('open') }
        return;
      }
      if (this._bioEdit && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        const ar = $('#bio-area'); (this._bioKind === 'game' ? setGameBio : setArtistBio)(this._bioEdit, this.bioClean(ar ? ar.innerHTML : (this._bioDraft || '')));
        this._bioEdit = null; this._bioDraft = ''; this.toast('Описание сохранено', 'ok'); return;
      }
      if (typing) return;
      if (this._yt) { this.ytKey(e); return }
      if (e.key === ' ') { e.preventDefault(); Player.toggle() }
      else if (e.key === 'ArrowRight') Player.seek(Player.pos() + 5);
      else if (e.key === 'ArrowLeft') Player.seek(Player.pos() - 5);
      else if (e.key.toLowerCase() === 'n') { $('#nowplaying').classList.contains('hidden') ? this.openNP() : this.closeNP() }
      else if (e.key === '/') { e.preventDefault(); $('#omni').focus() }
      else if (this.lb && e.key === 'ArrowDown') this.lbNav(1);
      else if (this.lb && e.key === 'ArrowUp') this.lbNav(-1);
    });
    window.addEventListener('resize', () => { if (this.cine && this.cine.m.src !== 'file') {
      const cv = $('#cine-canvas'); cv.width = innerWidth; cv.height = innerHeight } });
  },
};