// MeLab — каркас интерфейса: состояние, роутер, диспетчер страниц, сборка модулей.
import { DB, Bus, byId, esc, fmt, stopSession } from '../store.js';
import { Player } from '../audio.js';
import { $, I } from './helpers.js';
import { cards } from './cards.js';
import { pages } from './pages.js';
import { bio } from './bio.js';
import { playerUi } from './player-ui.js';
import { overlays } from './overlays.js';
import { youtube } from './youtube.js';
import { modals } from './modals.js';
import { events } from './events.js';

export const UI = {
  route: '/', f: {}, sel: new Set(), drag: null, _drawer: null, _tagEditItem: null,
  lb: null, ss: null, cine: null, coverPickId: null,
  init(){
    this.bindGlobal();
    Bus.on('change', () => this.render());
    Bus.on('track', () => { this.updatePlayer(); this.updateQuality(); this.syncPlaying(); this.syncQueue(); });
    Bus.on('queue', () => { this.renderQueue(); this.updatePlayer(); this.syncPlaying(); });
    Bus.on('vol', () => this.updateVol());
    Bus.on('toast', d => this.toast(d.msg, d.type, d.action));
    Bus.on('goto', h => { location.hash = h });
    Bus.on('durations', () => { if (this.route.startsWith('/album') || this.route.startsWith('/playlist')) this.render() });
    Bus.on('session', gid => { this.sessionBanner(); this.syncGame(gid); });
    window.addEventListener('hashchange', () => this.go(location.hash || '#/'));
    this.go(location.hash || '#/');
    this.updatePlayer(); this.updateVol(); this.updateQuality();
    fetch('/api/session').then(r => r.ok ? r.json() : null).then(j => {
      if (j && !j.running && DB.session) stopSession();
    }).catch(() => {});
  },
  go(h){
    this.route = h.replace(/^#/, '') || '/';
    this.sel.clear();
    this._bioEdit = null; this._bioDraft = ''; this._bioOpen = null; this._bioKind = 'artist';
    this.closeVideo();
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on',
      a.dataset.nav === this.route || (a.dataset.nav !== '/' && this.route.startsWith(a.dataset.nav))));
    $('#omni-results').classList.remove('open');
    this.render();
    $('#view').scrollTop = 0;
  },
  render(){
    const v = $('#view'); const r = this.route;
    const [_, page, id] = r.split('/');
    let html = '', actions = '';
    if (r === '/' || !page) { html = this.pOverview(); }
    else if (page === 'music') html = this.pMusic();
    else if (page === 'artist') html = this.pArtist(id);
    else if (page === 'album') html = this.pAlbum(id);
    else if (page === 'movies') html = this.pMovies();
    else if (page === 'photos') html = this.pPhotos();
    else if (page === 'photoalb') html = this.pPhotoAlb(id);
    else if (page === 'games') html = this.pGames();
    else if (page === 'game') html = this.pGame(id);
    else if (page === 'playlists') { html = this.pPlaylists(); actions = `<button class="btn primary" data-act="pl-create">${I.plus} Плейлист</button>`; }
    else if (page === 'playlist') html = this.pPlaylist(id);
    else if (page === 'tags') { html = this.pTags(); actions = `<button class="btn primary" data-act="tag-create">${I.plus} Тег</button>`; }
    else if (page === 'tag') html = this.pTag(id);
    else if (page === 'settings') html = this.pSettings();
    else html = this.pOverview();
    if (v.__lastHtml !== html) { v.innerHTML = html; v.__lastHtml = html; }
    const ta = $('#top-actions'); if (ta) ta.innerHTML = actions;
    if (this._drawer) this.drawer(this._drawer.kind, this._drawer.id);
    this.sideStat();
    this.sessionBanner();
    if (page === 'photoalb') this.loadPhotoAlb(id);
    if (page === 'artist' || page === 'game') this.bioFit();
    if (!$('#nowplaying').classList.contains('hidden')) this.renderQueue();
  },
  sideStat(){
    const h = DB.tracks.reduce((s, t) => s + (t.dur || 0), 0) / 3600;
    let ss = $('#side-stat');
    if (!ss) { ss = document.createElement('div'); ss.id = 'side-stat'; const sfs = document.querySelectorAll('.side-foot'); const last = sfs[sfs.length - 1]; if (last && last.parentNode) last.parentNode.insertBefore(ss, last); else { const host = document.getElementById('sidebar') || document.querySelector('aside'); if (host) host.appendChild(ss) } }
    document.querySelectorAll('.side-foot').forEach((el, i, arr) => { if (el.id === 'side-foot' && i < arr.length - 1) el.remove() });
    ss = document.getElementById('side-stat');
    if (!ss) { ss = document.createElement('div'); ss.id = 'side-stat'; ss.className = 'side-stat'; const sb = document.getElementById('sidebar') || document.querySelector('aside'); const sfs = document.querySelectorAll('.side-foot'); const last = sfs[sfs.length - 1]; if (sb) { if (last) sb.insertBefore(ss, last); else sb.appendChild(ss) } }
    ss.innerHTML = `<b>${DB.tracks.length}</b> треков · <b>${DB.albums.length}</b> альбомов<br><b>${DB.movies.length}</b> фильмов · <b>${DB.games.length}</b> игр<br><b>${Math.round(h)}</b> ч музыки`;
  },
  sessionBanner(){
    const el = $('#session-banner');
    if (!DB.session) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    const g = byId('games', DB.session.g);
    el.classList.remove('hidden');
    el.innerHTML = `<span class="s-dot"></span><span class="s-name">${esc(g?.title || 'Игра')}</span><span class="s-time" id="session-time">${fmt((Date.now() - DB.session.start) / 1000)}</span><button class="btn sm" data-act="game-stop">Завершить</button>`;
  },
  syncPlaying(){
    const cur = Player.current;
    document.querySelectorAll('.trow').forEach(r => {
      const on = !!cur && r.dataset.id === cur.id;
      r.classList.toggle('playing', on);
      const cell = r.querySelector('.t-no');
      if (!cell) return;
      const wantEq = on && Player.playing;
      if (wantEq && !cell.querySelector('.eq')) cell.innerHTML = '<span class="eq"><i></i><i></i><i></i></span>';
      else if (!wantEq && cell.querySelector('.eq')) cell.textContent = r.dataset.no || '';
    });
  },
  syncQueue(){
    if ($('#nowplaying').classList.contains('hidden')) return;
    const rows = document.querySelectorAll('#np-queue .qrow');
    if (rows.length !== Player.queue.length) { this.renderQueue(); return; }
    rows.forEach((r, i) => r.classList.toggle('cur', i === Player.qi));
    $('#np-q-count').textContent = Player.queue.length ? `${Player.qi + 1} / ${Player.queue.length}` : '';
  },
  fval(key, def){ return this.f[key] ?? def },
  tick(dt){
    this._tpAcc = (this._tpAcc || 0) + dt;
    if (this._tpAcc >= 0.25) {
      this._tpAcc = 0;
      this.tickProgress();
      if (DB.session) { const el = $('#session-time'); if (el) el.textContent = fmt((Date.now() - DB.session.start) / 1000); }
    }
    if (!$('#nowplaying').classList.contains('hidden')) Player.drawNP($('#np-viz'));
    if (Player.current || Player.playing) { Player.drawMini($('#pb-viz')); this._vizCleared = false; }
    else if (!this._vizCleared) {
      const cv = $('#pb-viz'); const x = cv && cv.getContext('2d');
      if (x) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height); }
      this._vizCleared = true;
    }
    this.cineTick(dt);
    this.ssTick(dt);
    if (DB.session) {
      this._sessPoll = (this._sessPoll || 0) + dt;
      if (this._sessPoll >= 4) {
        this._sessPoll = 0;
        fetch('/api/session').then(r => r.ok ? r.json() : null).then(j => {
          if (j && !j.running && DB.session) { const sec = stopSession(); this.toast('Игра закрыта — сессия завершена: +' + fmt(sec), 'ok'); }
        }).catch(() => {});
      }
    } else this._sessPoll = 0;
  },
};
function mix(obj){
  for (const k of Object.keys(obj)) if (k in UI) console.error('MeLab UI: дубль метода', k);
  Object.assign(UI, obj);
}
mix(cards); mix(pages); mix(bio); mix(playerUi); mix(overlays); mix(youtube); mix(modals); mix(events);