// MeLab — интерфейс.
import { DB, save, Bus, esc, fmt, hrs, uid, byId, artistOf, albumOf, rating, rate, tagsOf, hasTag, albumTags, albumHasTag, toggleTag, setTags,
  addTag, renameTag, mergeTag, delTag, tagCount, createPl, delPl, addToPl, reorderPl, removeFromPl, plTracks, plName,
  renameAlbum, renameArtist, setArtistBio, patchTrack,
  toggleFav, addGame, updGame, delGame, addMovie, updMovie, delMovie, delAlbum, delPhoto, startSession, stopSession,
  snap, restore, resetLibrary } from './store.js';
import { Covers } from './covers.js';
import { Player } from './audio.js';
import { Files } from './files.js';

const $ = s => document.querySelector(s);
const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  queue: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 10h16M4 14h10M4 18h7"/><path d="M17 14v6M14 17h6"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M5 4l10 8-10 8zM19 5v14"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M20 6L9 17l-5-5"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
  film: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 10h16M4 14h16M4 18h16"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>',
  image: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
  gamepad: '<svg viewBox="0 0 24 24"><path d="M6 9h4M8 7v4M15 8h.01M18 10h.01M17 5H7a5 5 0 0 0-5 5v4a3 3 0 0 0 5.2 2l1.8-2h6l1.8 2a3 3 0 0 0 5.2-2v-4a5 5 0 0 0-5-5z"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  shuffle: '<svg viewBox="0 0 24 24"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  yt: '<svg viewBox="0 0 28 20"><path fill="#ff0000" stroke="none" d="M27.4 3.1a3.5 3.5 0 0 0-2.5-2.5C22.7 0 14 0 14 0S5.3 0 3.1.6A3.5 3.5 0 0 0 .6 3.1C0 5.3 0 10 0 10s0 4.7.6 6.9a3.5 3.5 0 0 0 2.5 2.5C5.3 20 14 20 14 20s8.7 0 10.9-.6a3.5 3.5 0 0 0 2.5-2.5C28 14.7 28 10 28 10s0-4.7-.6-6.9z"/><path fill="#ffffff" stroke="none" d="M11.2 14.3 18.6 10l-7.4-4.3v8.6z"/></svg>',
};
const chip = (t, extra = '') => `<span class="chip" style="color:${t.color};border-color:${t.color}55;background:${t.color}14" data-act="tag-page" data-id="${t.id}" ${extra}>${esc(t.name)}</span>`;
const rateBadge = id => { const r = rating(id); return r ? `<span class="rate-badge ${r >= 9 ? 'hi' : ''}">★ ${r}</span>` : '' };
const coverDrop = id => `<div class="cover-drop-hint">Отпусти — обложка применится</div>`;
const empty = (t, s) => `<div class="empty">${I.spark}<b>${t}</b>${s || ''}</div>`;

export const UI = {
  route: '/', f: {}, sel: new Set(), drag: null, _drawer: null, _tagEditItem: null,
  lb: null, ss: null, cine: null, coverPickId: null,
  init(){
    this.bindGlobal();
    Bus.on('change', () => this.render());
    Bus.on('track', () => this.updatePlayer());
    Bus.on('track', () => this.updateQuality());
    Bus.on('queue', () => { this.renderQueue(); this.updatePlayer() });
    Bus.on('vol', () => this.updateVol());
    Bus.on('toast', d => this.toast(d.msg, d.type, d.action));
    Bus.on('goto', h => { location.hash = h });
    Bus.on('durations', () => { if (this.route.startsWith('/album') || this.route.startsWith('/playlist')) this.render() });
    window.addEventListener('hashchange', () => this.go(location.hash || '#/'));
    this.go(location.hash || '#/');
    this.updatePlayer(); this.updateVol(); this.updateQuality();
  },
  go(h){
    this.route = h.replace(/^#/, '') || '/';
    this.sel.clear();
    this._bioEdit = null; this._bioDraft = ''; this._bioOpen = null;
    this.closeVideo();
    document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on',
      a.dataset.nav === this.route || (a.dataset.nav !== '/' && this.route.startsWith(a.dataset.nav))));
    $('#omni-results').classList.remove('open');
    this.render();
    $('#view').scrollTop = 0;
  },
  // ---------- компоненты ----------
  albumCard(a, i = 0){
    const ar = artistOf(a);
    return `<div class="card" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="goto" data-h="#/album/${a.id}" data-coverdrop="${a.id}">
      <div class="card-cover"><img src="${Covers.src('album', a)}" alt="" loading="lazy">
        ${rateBadge(a.id)}
        <button class="play-fab" data-act="play-album" data-id="${a.id}" title="Слушать альбом">${I.play}</button>
      </div>
      <div class="card-body"><div class="card-title">${esc(a.title)}</div>
        <div class="card-sub">${esc(ar?.name || '')} · ${a.year || '—'}</div>
        <div class="card-tags">${albumTags(a).slice(0, 3).map(t => chip(t)).join('')}</div>
      </div>${coverDrop(a.id)}</div>`;
  },
  artistCard(a, i){
    const n = DB.albums.filter(al => al.artist === a.id).length;
    return `<div class="card artist" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="goto" data-h="#/artist/${a.id}">
      <div class="card-cover"><img src="${Covers.src('artist', a)}" alt="" loading="lazy"></div>
      <div class="card-body"><div class="card-title">${esc(a.name)}</div>
      <div class="card-sub">${esc(a.country || a.genre || '')} · ${n} альб.</div>
      <div class="card-tags">${tagsOf(a.id).slice(0, 3).map(t => chip(t)).join('')}</div></div></div>`;
  },
  movieCard(m, i){
    const pct = m.dur ? Math.min(100, (m.resume || 0) / m.dur * 100) : 0;
    return `<div class="card poster" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="drawer" data-kind="movie" data-id="${m.id}" data-coverdrop="${m.id}">
      <div class="card-cover"><img src="${Covers.src('poster', m)}" alt="" loading="lazy">
        ${rateBadge(m.id)}
        ${m.watched ? `<span class="watched-mark">${I.check}</span>` : ''}
        <button class="play-fab" data-act="cine-open" data-id="${m.id}" title="Смотреть">${I.play}</button>
      </div>
      <div class="card-body"><div class="card-title">${esc(m.title)}</div>
        <div class="card-sub">${m.year || '—'} · ${esc(m.genre || 'без жанра')}</div>
        ${pct > 1 && !m.watched ? `<div class="card-progress"><i style="width:${pct}%"></i></div>` : ''}
        <div class="card-tags">${tagsOf(m.id).slice(0, 2).map(t => chip(t)).join('')}</div>
      </div>${coverDrop(m.id)}</div>`;
  },
  gameCard(g, i){
    return `<div class="card game" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="drawer" data-kind="game" data-id="${g.id}" data-coverdrop="${g.id}">
      <div class="card-cover"><img src="${Covers.src('game', g)}" alt="" loading="lazy">
        ${rateBadge(g.id)}
        <button class="play-fab" data-act="game-play" data-id="${g.id}" title="Играть">${I.play}</button>
      </div>
      <div class="card-body"><div class="card-title">${esc(g.title)}</div>
        <div class="card-sub">${g.year || '—'} · ${esc(g.genre || 'без жанра')}</div>
        <div class="card-meta-row">${I.clock}<span>${hrs(g.hours)}</span>${g.last ? `<span style="margin-left:auto">запуск ${new Date(g.last).toLocaleDateString('ru-RU')}</span>` : ''}</div>
        <div class="card-tags">${tagsOf(g.id).slice(0, 2).map(t => chip(t)).join('')}</div>
      </div>${coverDrop(g.id)}</div>`;
  },
  plCard(p, i){
    const n = plTracks(p).length;
    return `<div class="card pl-card" style="animation-delay:${Math.min(i * 40, 400)}ms" data-act="goto" data-h="#/playlist/${p.id}">
      <div class="pl-ico">${p.type === 'smart' ? I.spark : I.list}</div>
      <div class="card-title">${esc(plName(p))}</div>
      <div class="card-sub">${n} треков</div>
      <div style="margin-top:10px"><span class="pl-type ${p.type}">${p.type === 'smart' ? 'умный' : 'ручной'}</span></div>
    </div>`;
  },
  trackRow(t, i, opts = {}){
    const cur = Player.current?.id === t.id;
    const al = albumOf(t), ar = al && artistOf(al);
    return `<div class="trow ${cur ? 'playing' : ''}" data-act="play-track" data-id="${t.id}" data-album="${t.album}" data-list="${opts.list || ''}" data-idx="${i}"
        ${opts.drag ? `draggable="true" data-drag="${opts.drag}" data-idx="${i}"` : ''}>
      <span class="t-no">${cur && Player.playing ? '<span class="eq"><i></i><i></i><i></i></span>' : (opts.seq ? i + 1 : (t.no || i + 1))}</span>
      <input type="checkbox" class="t-check" data-sel="${t.id}" ${this.sel.has(t.id) ? 'checked' : ''}>
      <div class="t-title"><span class="t-line"><span class="t-name">${esc(t.title)}</span><button class="t-copy" data-act="copy-track" data-id="${t.id}" title="Скопировать название и исполнителя">${I.copy}</button></span><small>${esc(ar?.name || '')}${opts.showAlbum ? ' · ' + esc(al?.title || '') : ''}</small></div>
      <span class="t-rate" title="Моя оценка трека (клик по своей оценке — сброс)"><span class="t-video-slot">${t.video ? `<button class="t-video" data-act="track-video" data-id="${t.id}" title="Смотреть клип">${I.yt}</button>` : ''}</span>${Array.from({ length: 10 }, (_, k) => { const r = rating(t.id); return `<button class="${k < r ? 'lit' : ''}" data-act="rate" data-id="${t.id}" data-n="${k + 1}"></button>` }).join('')}<b>${rating(t.id) || ''}</b></span>
      <span class="t-fmt">${esc((t.fmt || '').toUpperCase())}</span>
      <span class="t-dur">${t.dur ? fmt(t.dur) : '—:—'}</span>
      <span class="t-acts">
        <button data-act="edit-track" data-id="${t.id}" title="Изменить информацию">${I.edit}</button>
        <button data-act="play-next" data-id="${t.id}" title="Играть следующим">${I.next}</button>
        <button data-act="queue-add" data-id="${t.id}" title="В очередь">${I.queue}</button>
        <button data-act="track-pl" data-id="${t.id}" title="В плейлист">${I.plus}</button>
        ${opts.pl ? `<button data-act="pl-remove" data-pl="${opts.pl}" data-idx="${i}" title="Убрать">${I.x}</button>` : ''}
      </span></div>`;
  },
  bulkBar(){
    if (!this.sel.size) return '';
    return `<div class="bulkbar"><b>${this.sel.size}</b><span>выбрано</span>
      <button class="btn sm" data-act="bulk-pl">${I.plus} В плейлист</button>
      <button class="btn sm" data-act="bulk-tag">${I.plus} Тег</button>
      <button class="btn sm" data-act="bulk-queue">${I.queue} В очередь</button>
      <button class="btn sm ghost" data-act="bulk-clear">Снять</button></div>`;
  },
  rateSeg(id){
    const r = rating(id);
    return `<div class="rating-row"><span class="lbl">МОЯ ОЦЕНКА</span><span class="rate-seg">
      ${Array.from({ length: 10 }, (_, i) => `<button class="${i < r ? 'lit' : ''}" data-act="rate" data-id="${id}" data-n="${i + 1}" title="${i + 1}"></button>`).join('')}
    </span><span class="rate-num">${r || '—'}/10</span></div>`;
  },
  albumRateRow(a){
    const r = rating(a.id);
    const trs = DB.tracks.filter(t => t.album === a.id);
    const rated = trs.filter(t => (DB.ratings[t.id] || 0) > 0).length;
    return `<div class="rating-row"><span class="lbl">МОЯ ОЦЕНКА</span><span class="rate-seg">
      ${Array.from({ length: 10 }, (_, i) => {
        const f = Math.min(1, Math.max(0, r - i));
        const pc = Math.round(f * 100);
        if (f >= 1) return `<button class="lit" title="${i + 1}"></button>`;
        if (f > 0) return `<button class="part" title="${i + 1}"><i style="width:${pc}%"></i></button>`;
        return `<button title="${i + 1}"></button>`;
      }).join('')}
    </span><span class="rate-num">${r ? r.toLocaleString('ru-RU') : '—'}/10</span>
    </div>`;
  },
  albumTagEditor(a){
    return `<div class="tagline">${albumTags(a).map(t => hasTag(a.id, t.id)
      ? `<span class="chip removable" style="color:${t.color};border-color:${t.color}55;background:${t.color}14" data-act="tag-page" data-id="${t.id}">${esc(t.name)}<button class="chip-x" data-act="untag" data-tid="${t.id}" data-item="${a.id}" title="Убрать тег альбома">${I.x}</button></span>`
      : chip(t, `title="Тег группы — редактируется на странице группы"`)).join('')}
      <span class="tag-edit" data-act="tag-edit" data-id="${a.id}">+ тег альбома</span>
      <span class="tag-edit" data-act="goto" data-h="#/artist/${a.artist}">теги группы →</span></div>`;
  },
  tagEditor(id){
    return `<div class="tagline">${tagsOf(id).map(t => `<span class="chip removable" style="color:${t.color};border-color:${t.color}55;background:${t.color}14" data-act="tag-page" data-id="${t.id}">${esc(t.name)}<button class="chip-x" data-act="untag" data-tid="${t.id}" data-item="${id}" title="Убрать тег с этого объекта">${I.x}</button></span>`).join('')}
      <span class="tag-edit" data-act="tag-edit" data-id="${id}">+ тег</span></div>`;
  },
  // ---------- страницы ----------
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
    else if (page === 'playlists') { html = this.pPlaylists(); actions = `<button class="btn primary" data-act="pl-create">${I.plus} Плейлист</button>`; }
    else if (page === 'playlist') html = this.pPlaylist(id);
    else if (page === 'tags') { html = this.pTags(); actions = `<button class="btn primary" data-act="tag-create">${I.plus} Тег</button>`; }
    else if (page === 'tag') html = this.pTag(id);
    else if (page === 'settings') html = this.pSettings();
    else html = this.pOverview();
    v.innerHTML = html;
    const ta = $('#top-actions'); if (ta) ta.innerHTML = actions;
    if (this._drawer) this.drawer(this._drawer.kind, this._drawer.id);
    this.sideStat();
    this.sessionBanner();
    if (page === 'photoalb') this.loadPhotoAlb(id);
    if (page === 'artist') this.bioFit();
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
  fval(key, def){ return this.f[key] ?? def },
  updateQuality(){
    const t = Player.current, el = $('#pb-quality');
    if (!el) return;
    if (!t) { el.classList.add('hidden'); return }
    let br = t.bitrate || (t.fmt === 'flac' ? 985 : t.fmt === 'm4a' ? 256 : 320);
    if (br > 20000) br = Math.round(br / 1000);
    const sr = t.srate || 44100;
    const brTxt = br >= 10000 ? (br / 1000).toFixed(1) + ' Mbps' : br + ' kbps';
    $('#pb-q-text').textContent = brTxt + ' • ' + (sr / 1000).toFixed(1).replace(/\.0$/, '') + ' kHz';
    el.classList.remove('hidden');
    el.classList.toggle('flow', Player.playing);
  },
  pOverview(){
    const hour = new Date().getHours();
    const greet = hour < 6 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
    const cont = DB.movies.filter(m => m.resume > 60 && !m.watched).sort((a, b) => (DB.added[b.id] || 0) - (DB.added[a.id] || 0))[0];
    const lastAl = [...DB.albums].sort((a, b) => (DB.added[b.id] || 0) - (DB.added[a.id] || 0))[0];
    const recent = [...DB.albums].sort((a, b) => (DB.added[b.id] || 0) - (DB.added[a.id] || 0)).slice(0, 8);
    const top = [...DB.albums, ...DB.movies, ...DB.games].filter(x => rating(x.id) >= 8).sort((a, b) => rating(b.id) - rating(a.id)).slice(0, 10);
    const most = [...DB.games].sort((a, b) => (b.hours || 0) - (a.hours || 0)).slice(0, 6);
    const h = DB.tracks.reduce((s, t) => s + (t.dur || 0), 0) / 3600;
    const gh = DB.games.reduce((s, g) => s + (g.hours || 0), 0);
    return `<div class="page-head"><div><div class="page-title">${greet}, это MeLab</div>
      <div class="page-sub">Вся твоя медиатека — в одной вкладке. Локально, офлайн, portable.</div></div></div>
    <div class="stats-strip">
      <div class="stat"><b>${DB.tracks.length}</b><span>треков</span></div>
      <div class="stat"><b>${DB.albums.length}</b><span>альбомов</span></div>
      <div class="stat"><b>${DB.movies.length}</b><span>фильмов</span></div>
      <div class="stat"><b>${DB.games.length}</b><span>игр</span></div>
      <div class="stat"><b>${Math.round(h)}</b><span>часов музыки</span></div>
      <div class="stat"><b>${Math.round(gh)}</b><span>часов в играх</span></div>
    </div>
    <div class="hero">
      ${cont ? `<div class="hero-card" data-act="cine-open" data-id="${cont.id}"><img src="${Covers.src('poster', cont)}" alt="">
        <div class="hero-in"><div class="hero-kicker">Продолжить просмотр</div><div class="hero-title">${esc(cont.title)}</div>
        <div class="hero-sub">остановился на ${fmt(cont.resume)} из ${fmt(cont.dur)}</div>
        <button class="btn primary" data-act="cine-open" data-id="${cont.id}">${I.play} Продолжить</button></div></div>` :
      `<div class="hero-card" data-act="goto" data-h="#/movies"><img src="${DB.movies[0] ? Covers.src('poster', DB.movies[0]) : Covers.album(7, 'MeLab')}" alt="">
        <div class="hero-in"><div class="hero-kicker">Кинотека</div><div class="hero-title">${DB.movies.length} фильмов на полке</div>
        <div class="hero-sub">Постеры, дорожки, субтитры, прогресс просмотра</div>
        <button class="btn primary" data-act="goto" data-h="#/movies">${I.film} Открыть фильмы</button></div></div>`}
      ${lastAl ? `<div class="hero-card" data-act="goto" data-h="#/album/${lastAl.id}"><img src="${Covers.src('album', lastAl)}" alt="">
        <div class="hero-in"><div class="hero-kicker">Свежее в музыке</div><div class="hero-title">${esc(lastAl.title)}</div>
        <div class="hero-sub">${esc(artistOf(lastAl)?.name || '')} · ${lastAl.year || ''}</div>
        <button class="btn primary" data-act="play-album" data-id="${lastAl.id}">${I.play} Слушать</button></div></div>` : ''}
    </div>
    <div class="section-row"><div class="row-head"><div class="row-title">Недавно <em>добавленное</em></div><span class="row-link" data-act="goto" data-h="#/music">Вся музыка →</span></div>
      <div class="hscroll">${recent.map((a, i) => this.albumCard(a, i)).join('')}</div></div>
    <div class="section-row"><div class="row-head"><div class="row-title">Топ по <em>моему рейтингу</em></div></div>
      <div class="hscroll">${top.map((x, i) => x.artist !== undefined && x.title && DB.tracks.some(t => t.album === x.id) ? this.albumCard(x, i) : (x.exe !== undefined ? this.gameCard(x, i) : this.movieCard(x, i))).join('')}</div></div>
    <div class="section-row"><div class="row-head"><div class="row-title">Чаще всего <em>играю</em></div><span class="row-link" data-act="goto" data-h="#/games">Все игры →</span></div>
      <div class="hscroll">${most.map((g, i) => this.gameCard(g, i)).join('')}</div></div>
    <div class="section-row"><div class="row-head"><div class="row-title">Быстрые <em>плейлисты</em></div><span class="row-link" data-act="goto" data-h="#/playlists">Все →</span></div>
      <div class="hscroll">${DB.playlists.slice(0, 4).map((p, i) => this.plCard(p, i)).join('')}</div></div>`;
  },
  pMusic(){
    const q = this.fval('mq', '').toLowerCase(), genre = this.fval('mgenre', ''), tag = this.fval('mtag', ''), sort = this.fval('msort', 'name');
    const genres = [...new Set(DB.artists.map(a => a.genre).filter(Boolean))];
    let list = DB.artists.filter(a => (!q || a.name.toLowerCase().includes(q)) && (!genre || a.genre === genre) &&
      (!tag || hasTag(a.id, tag) || DB.albums.some(al => al.artist === a.id && hasTag(al.id, tag))));
    list.sort((a, b) => sort === 'albums' ? DB.albums.filter(x => x.artist === b.id).length - DB.albums.filter(x => x.artist === a.id).length : a.name.localeCompare(b.name, 'ru'));
    const allAlbums = DB.albums.filter(a => (!q || a.title.toLowerCase().includes(q) || artistOf(a)?.name.toLowerCase().includes(q)) && (!genre || a.genre === genre) && (!tag || albumHasTag(a, tag)));
    return `<div class="page-head"><div><div class="page-title">Музыка</div>
      <div class="page-sub">${DB.artists.length} исполнителей · ${DB.albums.length} альбомов · ${DB.tracks.length} треков · mp3 / flac</div></div>
      <div class="h-actions"></div></div>
    <div class="filters">
      <input type="text" placeholder="Фильтр по имени…" data-filter="mq" value="${esc(this.fval('mq', ''))}">
      <select data-filter="mgenre"><option value="">Все жанры</option>${genres.map(g => `<option ${g === genre ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select data-filter="msort"><option value="name" ${sort === 'name' ? 'selected' : ''}>По имени</option><option value="albums" ${sort === 'albums' ? 'selected' : ''}>По числу альбомов</option></select>
      ${DB.tags.map(t => `<button class="fchip ${tag === t.id ? 'on' : ''}" data-act="fchip" data-key="mtag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}
    </div>
    ${list.length ? `<div class="grid artists">${list.map((a, i) => this.artistCard(a, i)).join('')}</div>` : empty('Никого не нашлось', 'Измени фильтр или подключи папку с музыкой')}
    ${allAlbums.length && (q || tag || genre) ? `<div class="section-row" style="margin-top:30px"><div class="row-head"><div class="row-title">Альбомы <em>по фильтру</em></div></div>
      <div class="grid albums">${allAlbums.map((a, i) => this.albumCard(a, i)).join('')}</div></div>` : ''}`;
  },
  pArtist(id){
    const a = byId('artists', id); if (!a) return empty('Артист не найден');
    const albums = DB.albums.filter(al => al.artist === id).sort((x, y) => (y.year || 0) - (x.year || 0));
    const tracks = DB.tracks.filter(t => t.artist === id);
    const hrsT = tracks.reduce((s, t) => s + (t.dur || 0), 0) / 3600;
    return `<span class="back-link" data-act="goto" data-h="#/music">${I.back} Музыка</span>
    <div class="artist-top">
    <div class="artist-hero"><img src="${Covers.src('artist', a)}" alt="">
      <div class="ah-main"><h1>${esc(a.name)}</h1>
      <div class="meta">${esc(a.country || '')} ${a.genre ? '· ' + esc(a.genre) : ''} · ${albums.length} альбомов · ${tracks.length} треков · ${hrsT.toFixed(1)} ч</div>
      ${this.tagEditor(a.id)}
      <div class="h-actions"><button class="btn primary" data-act="play-artist" data-id="${a.id}">${I.play} Слушать всё</button>
      <button class="btn" data-act="queue-artist" data-id="${a.id}">${I.queue} В очередь</button></div></div></div>
    <aside class="ap-bio">${this.artistBio(a)}</aside>
    </div>
    <div class="grid albums">${albums.map((al, i) => this.albumCard(al, i)).join('')}</div>`;
  },
  artistBio(a){
    if (this._bioEdit === a.id) {
      const presets = ['#ece9ff','#8f8ab8','#a855f7','#ff3df2','#22d3ee','#ffb020','#34d399','#ff4d6d','#60a5fa','#f472b6','#a3e635','#fb923c'];
      return `<div class="ah-bio"><div class="bio-editor">
        <div class="bio-bar">
          <button class="bio-btn" data-bio-cmd="bold" title="Жирный"><b>B</b></button>
          <button class="bio-btn" data-bio-cmd="italic" title="Курсив"><i>I</i></button>
          <button class="bio-btn" data-bio-cmd="underline" title="Подчёркнутый"><u>U</u></button>
          <button class="bio-btn" data-bio-cmd="strikeThrough" title="Зачёркнутый"><s>S</s></button>
          <span class="bio-sep"></span>
          ${presets.map(c => `<button class="swatch" data-bio-color="${c}" style="--c:${c}" title="Цвет текста"></button>`).join('')}
          <label class="swatch custom bio-custom" title="Свой цвет">+<input type="color" id="bio-color" value="#a855f7"></label>
          <span class="bio-sep"></span>
          <button class="bio-btn" data-bio-cmd="insertUnorderedList" title="Маркированный список"><svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1.5" fill="currentColor" stroke="none"/></svg></button>
          <button class="bio-btn" data-bio-cmd="insertOrderedList" title="Нумерованный список"><svg viewBox="0 0 24 24"><path d="M10 6h10M10 12h10M10 18h10"/><text x="3" y="8.5" font-size="7" fill="currentColor" stroke="none">1</text><text x="3" y="14.5" font-size="7" fill="currentColor" stroke="none">2</text><text x="3" y="20.5" font-size="7" fill="currentColor" stroke="none">3</text></svg></button>
          <button class="bio-btn" data-bio-cmd="createLink" title="Ссылка">${I.link}</button>
          <button class="bio-btn" data-bio-cmd="clear" title="Убрать формат с выделенного">${I.x}</button>
          <button class="bio-btn" data-bio-cmd="clearAll" title="Убрать всё форматирование: шрифты, цвета, размеры"><svg viewBox="0 0 24 24"><path d="M5 6h10M10 6v12"/><path d="M16 15l5 5M21 15l-5 5"/></svg></button>
        </div>
        <div class="bio-area" id="bio-area" contenteditable="true">${this._bioDraft || ''}</div>
        <div class="bio-acts"><button class="btn sm ghost" data-act="bio-cancel">Отмена</button>
        <button class="btn sm primary" data-act="bio-save" data-id="${a.id}">${I.check} Сохранить</button></div>
      </div></div>`;
    }
    const html = this.bioClean(a.bio || '');
    if (!html.trim()) return `<div class="ah-bio bio-none"><button class="bio-edit-btn" data-act="bio-edit" data-id="${a.id}" title="Добавить описание">${I.edit}</button></div>`;
    const open = this._bioOpen === a.id;
    return `<div class="ah-bio"><div class="ah-bio-view ${open ? 'open' : 'clamped'}" id="bio-view">${html}</div>
      <button class="bio-more hidden" data-act="bio-toggle" data-id="${a.id}" id="bio-more">${open ? '−' : '+'}</button>
      <button class="bio-edit-btn" data-act="bio-edit" data-id="${a.id}" title="Редактировать описание">${I.edit}</button></div>`;
  },
  bioCmd(cmd, val){
    const ar = $('#bio-area'); if (!ar) return;
    ar.focus();
    if (this._bioRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(this._bioRange); }
    try { document.execCommand('styleWithCSS', false, false); } catch {}
    if (cmd === 'createLink') {
      const u = prompt('Адрес ссылки (https://…):', 'https://');
      if (!u || !/^https?:\/\//i.test(u.trim())) return;
      document.execCommand('createLink', false, u.trim());
    } else if (cmd === 'clear') {
      document.execCommand('removeFormat'); document.execCommand('unlink');
    } else if (cmd === 'clearAll') {
      const plain = (ar.innerText || '').replace(/\u00a0/g, ' ');
      ar.innerHTML = plain.split('\n').map(l => esc(l)).join('<br>');
      const r = document.createRange(); r.selectNodeContents(ar); r.collapse(false);
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); this._bioRange = r.cloneRange();
    } else document.execCommand(cmd, false, val || null);
    this._bioDraft = ar.innerHTML;
    const s = getSelection(); if (s && s.rangeCount) this._bioRange = s.getRangeAt(0).cloneRange();
    this.bioBar();
  },
  bioBar(){
    for (const c of ['bold','italic','underline','strikeThrough','insertUnorderedList','insertOrderedList']) {
      let on = false; try { on = document.queryCommandState(c); } catch {}
      const b = document.querySelector(`[data-bio-cmd="${c}"]`); if (b) b.classList.toggle('on', on);
    }
  },
  bioFit(){
    const v = $('#bio-view'), b = $('#bio-more'); if (!v || !b) return;
    const open = v.classList.contains('open');
    b.classList.toggle('hidden', !open && v.scrollHeight <= 135);
  },
  bioClean(html){
    const t = document.createElement('template'); t.innerHTML = String(html || '');
    const OK = { B:1, STRONG:1, I:1, EM:1, U:1, S:1, STRIKE:1, SPAN:1, BR:1, DIV:1, P:1, A:1, FONT:1, UL:1, OL:1, LI:1 };
    const BAD = /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META|IMG|VIDEO|AUDIO|SVG|FORM|INPUT|BUTTON|TEXTAREA|SELECT)$/;
    const walk = node => {
      for (const el of [...node.children]) {
        walk(el);
        const tag = el.tagName;
        if (!OK[tag]) { if (BAD.test(tag)) el.remove(); else el.replaceWith(...el.childNodes); continue; }
        for (const at of [...el.attributes]) {
          const n = at.name.toLowerCase();
          if (tag === 'A' && n === 'href') { if (!/^https?:\/\//i.test(at.value)) el.removeAttribute(at.name); continue; }
          if (tag === 'FONT' && n === 'color') continue;
          if (n === 'style') {
            const keep = ['color','background-color','font-weight','font-style','text-decoration','text-decoration-line','text-decoration-color','text-decoration-style','text-decoration-thickness'];
            const vals = keep.map(p => [p, el.style.getPropertyValue(p)]).filter(([, v]) => v);
            el.removeAttribute('style');
            for (const [p, v] of vals) el.style.setProperty(p, v);
            continue;
          }
          el.removeAttribute(at.name);
        }
        if (tag === 'A') { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer'); }
        if (tag === 'FONT') { const sp = document.createElement('span'); const c = el.getAttribute('color'); if (c) sp.style.color = c; sp.append(...el.childNodes); el.replaceWith(sp); }
      }
    };
    walk(t.content);
    return t.innerHTML;
  },
  pAlbum(id){
    const a = byId('albums', id); if (!a) return empty('Альбом не найден');
    const ar = artistOf(a);
    const tracks = DB.tracks.filter(t => t.album === id).sort((x, y) => (x.no || 0) - (y.no || 0));
    const total = tracks.reduce((s, t) => s + (t.dur || 0), 0);
    return `<span class="back-link" data-act="goto" data-h="#/artist/${a.artist}">${I.back} ${esc(ar?.name || '')}</span>
    <div class="album-head">
      <div class="album-cover-big" data-coverdrop="${a.id}"><img src="${Covers.src('album', a)}" alt="">${coverDrop(a.id)}</div>
      <div class="album-info">
        <div class="page-sub" style="margin:0">АЛЬБОМ</div>
        <h1>${esc(a.title)}</h1>
        <span class="by" data-act="goto" data-h="#/artist/${a.artist}">${esc(ar?.name || '')}</span>
        <div class="album-meta"><span>${a.year || '—'}</span><span class="dot-sep"></span><span>${esc(a.genre || '')}</span><span class="dot-sep"></span><span>${tracks.length} треков</span><span class="dot-sep"></span><span>${fmt(total)}</span><span class="dot-sep"></span><span>${tracks[0]?.fmt?.toUpperCase() || ''}</span></div>
        ${this.albumRateRow(a)}
        ${this.albumTagEditor(a)}
        <div class="album-actions">
          <button class="btn primary" data-act="play-album" data-id="${a.id}">${I.play} Слушать альбом</button>
          <button class="btn" data-act="queue-album" data-id="${a.id}">${I.queue} В очередь</button>
          <button class="btn" data-act="album-pl" data-id="${a.id}">${I.plus} В плейлист</button>
          ${DB.tracks.some(x => x.album === id && Files.canWriteTags(x.fid)) ? `<button class="btn" data-act="album-writetags" data-id="${id}">${I.down} Записать теги в файлы</button>` : ''}
        </div>
      </div>
    </div>
    ${this.bulkBar()}
    <div class="tracklist">${tracks.map((t, i) => this.trackRow(t, i)).join('')}</div>`;
  },
  pMovies(){
    const q = this.fval('vq', '').toLowerCase(), genre = this.fval('vgenre', ''), tag = this.fval('vtag', ''), sort = this.fval('vsort', 'rating'), watched = this.fval('vwatched', '');
    const genres = [...new Set(DB.movies.map(m => m.genre).filter(Boolean))];
    let list = DB.movies.filter(m => (!q || m.title.toLowerCase().includes(q)) && (!genre || m.genre === genre) && (!tag || hasTag(m.id, tag)) &&
      (watched === '' || (watched === 'yes' ? m.watched : !m.watched)));
    list.sort((a, b) => sort === 'year' ? (b.year || 0) - (a.year || 0) : sort === 'title' ? a.title.localeCompare(b.title, 'ru') : sort === 'recent' ? (DB.added[b.id] || 0) - (DB.added[a.id] || 0) : rating(b.id) - rating(a.id));
    return `<div class="page-head"><div><div class="page-title">Фильмы</div>
      <div class="page-sub">${DB.movies.length} фильмов · дорожки и субтитры · прогресс просмотра · MPC-HC</div></div></div>
    <div class="filters">
      <input type="text" placeholder="Фильтр…" data-filter="vq" value="${esc(this.fval('vq', ''))}">
      <select data-filter="vgenre"><option value="">Все жанры</option>${genres.map(g => `<option ${g === genre ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select data-filter="vsort"><option value="rating" ${sort === 'rating' ? 'selected' : ''}>По рейтингу</option><option value="year" ${sort === 'year' ? 'selected' : ''}>По году</option><option value="title" ${sort === 'title' ? 'selected' : ''}>По названию</option><option value="recent" ${sort === 'recent' ? 'selected' : ''}>Недавние</option></select>
      <button class="fchip ${watched === 'no' ? 'on' : ''}" data-act="fchip" data-key="vwatched" data-id="no">Непросмотренные</button>
      <button class="fchip ${watched === 'yes' ? 'on' : ''}" data-act="fchip" data-key="vwatched" data-id="yes">Просмотренные</button>
      ${DB.tags.map(t => `<button class="fchip ${tag === t.id ? 'on' : ''}" data-act="fchip" data-key="vtag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}
    </div>
    ${list.length ? `<div class="grid posters">${list.map((m, i) => this.movieCard(m, i)).join('')}</div>` : empty('Пусто на полке', 'Подключи папку с фильмами или добавь фильм вручную')}`;
  },
  pPhotos(){
    return `<div class="page-head"><div><div class="page-title">Фото</div>
      <div class="page-sub">${DB.photoAlbums.length} альбомов · ${DB.photos.length} снимков · просмотр и слайдшоу</div></div></div>
    <div class="grid photos">${DB.photoAlbums.map((pa, i) => {
      const n = DB.photos.filter(p => p.album === pa.id).length;
      const cover = DB.photos.find(p => p.album === pa.id);
      const src = cover ? (cover.src === 'file' ? (Files.urlSync(cover.fid) || '') : Covers.src('photo', cover)) : '';
      return `<div class="card" style="animation-delay:${i * 50}ms" data-act="goto" data-h="#/photoalb/${pa.id}">
        <div class="card-cover" style="aspect-ratio:8/5"><img src="${src}" alt="" loading="lazy" data-photocover="${cover?.fid || ''}"></div>
        <div class="card-body"><div class="card-title">${esc(pa.name)}</div><div class="card-sub">${n} снимков</div></div></div>`;
    }).join('')}</div>
    ${!DB.photoAlbums.length ? empty('Фотоальбомов пока нет', 'Подключи папку с фото') : ''}`;
  },
  async loadPhotoAlb(id){
    const photos = DB.photos.filter(p => p.album === id && p.src === 'file');
    for (const p of photos) { try { await Files.url(p.fid) } catch {} }
    if (this.route === '/photoalb/' + id) this.render();
  },
  pPhotoAlb(id){
    const pa = byId('photoAlbums', id); if (!pa) return empty('Альбом не найден');
    const photos = DB.photos.filter(p => p.album === id);
    return `<span class="back-link" data-act="goto" data-h="#/photos">${I.back} Фото</span>
    <div class="page-head"><div><div class="page-title">${esc(pa.name)}</div><div class="page-sub">${photos.length} снимков</div></div>
      <div class="h-actions"><button class="btn primary" data-act="ss-start" data-id="${id}">${I.play} Слайдшоу</button></div></div>
    <div class="photo-grid">${photos.map((p, i) => {
      const src = p.src === 'file' ? (Files.urlSync(p.fid) || '') : Covers.src('photo', p);
      return `<div class="ph" style="animation-delay:${Math.min(i * 30, 500)}ms" data-act="lb-open" data-alb="${id}" data-idx="${i}">
        <img src="${src}" alt="" loading="lazy"><span class="ph-name">${esc(p.name)}</span></div>`;
    }).join('')}</div>`;
  },
  pGames(){
    const q = this.fval('gq', '').toLowerCase(), genre = this.fval('ggenre', ''), tag = this.fval('gtag', ''), sort = this.fval('gsort', 'hours');
    const genres = [...new Set(DB.games.map(g => g.genre).filter(Boolean))];
    let list = DB.games.filter(g => (!q || g.title.toLowerCase().includes(q)) && (!genre || g.genre === genre) && (!tag || hasTag(g.id, tag)));
    list.sort((a, b) => sort === 'rating' ? rating(b.id) - rating(a.id) : sort === 'title' ? a.title.localeCompare(b.title, 'ru') : sort === 'last' ? (b.last || 0) - (a.last || 0) : (b.hours || 0) - (a.hours || 0));
    return `<div class="page-head"><div><div class="page-title">Игры</div>
      <div class="page-sub">${DB.games.length} игр · суммарное время · мой рейтинг 1–10 · portable-папки</div></div></div>
    <div class="filters">
      <input type="text" placeholder="Фильтр…" data-filter="gq" value="${esc(this.fval('gq', ''))}">
      <select data-filter="ggenre"><option value="">Все жанры</option>${genres.map(g => `<option ${g === genre ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select data-filter="gsort"><option value="hours" ${sort === 'hours' ? 'selected' : ''}>По времени</option><option value="rating" ${sort === 'rating' ? 'selected' : ''}>По рейтингу</option><option value="last" ${sort === 'last' ? 'selected' : ''}>По запуску</option><option value="title" ${sort === 'title' ? 'selected' : ''}>По названию</option></select>
      ${DB.tags.map(t => `<button class="fchip ${tag === t.id ? 'on' : ''}" data-act="fchip" data-key="gtag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}
    </div>
    ${list.length ? `<div class="grid games">${list.map((g, i) => this.gameCard(g, i)).join('')}</div>` : empty('Игр пока нет', 'Подключи папку с играми — каждая подпапка станет карточкой')}`;
  },
  pPlaylists(){
    return `<div class="page-head"><div><div class="page-title">Плейлисты</div>
      <div class="page-sub">Ручные — свой порядок. Умные — живут по правилам и обновляются сами.</div></div></div>
    <div class="grid pls">${DB.playlists.map((p, i) => this.plCard(p, i)).join('')}</div>
    ${!DB.playlists.length ? empty('Плейлистов нет', 'Создай первый — ручной или умный') : ''}`;
  },
  pPlaylist(id){
    const p = byId('playlists', id); if (!p) return empty('Плейлист не найден');
    const tracks = plTracks(p);
    const total = tracks.reduce((s, t) => s + (t.dur || 0), 0);
    const r = p.rules || {};
    const genres = [...new Set(DB.albums.map(a => a.genre).filter(Boolean))];
    const editor = p.type === 'smart' ? `<div class="rules-editor" data-pl="${p.id}">
      <div class="tagpick" style="margin:0">${DB.tags.map(t => `<button class="fchip ${(r.tags || []).includes(t.id) ? 'on' : ''}" data-act="rule-tag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}</div>
      ${(r.tags || []).some(id => !byId('tags', id)?.group) ? `<div class="p-sub" style="color:var(--amber);margin-top:8px">Теги без группы требуются все сразу. Назначь группы в разделе «Теги».</div>` : ''}
    </div>` : '';
    return `<span class="back-link" data-act="goto" data-h="#/playlists">${I.back} Плейлисты</span>
    <div class="page-head"><div><div class="page-title">${esc(plName(p))}</div>
      <div class="page-sub">${tracks.length} треков · ${fmt(total)} · <span class="pl-type ${p.type}">${p.type === 'smart' ? 'умный' : 'ручной'}</span></div></div>
      <div class="h-actions">
        <button class="btn primary" data-act="pl-play" data-id="${p.id}">${I.play} Слушать</button>
        <button class="btn" data-act="pl-shuffle" data-id="${p.id}" title="Перемешать порядок треков в плейлисте">${I.shuffle} Перемешать</button>
        <button class="btn" data-act="pl-queue" data-id="${p.id}">${I.queue} В очередь</button>
        <button class="btn danger" data-act="pl-del" data-id="${p.id}">${I.trash}</button>
      </div></div>
    ${editor}${this.bulkBar()}
    ${tracks.length ? `<div class="tracklist">${tracks.map((t, i) => this.trackRow(t, i, { seq: true, list: 'pl:' + p.id, drag: p.type === 'manual' ? 'pl:' + p.id : '', pl: p.type === 'manual' ? p.id : '', showAlbum: true })).join('')}</div>`
      : empty('Пока пусто', p.type === 'smart' ? 'Ослабь правила выше — список обновится сразу' : 'Добавь треки из альбома или через поиск')}`;
  },
  pTags(){
    return `<div class="page-head"><div><div class="page-title">Теги</div>
      <div class="page-sub">Метки для альбомов, треков, фильмов и игр. Клик по тегу — подборка. Умные плейлисты строятся по ним.</div></div></div>
    <div class="grid tags">${DB.tags.map((t, i) => `<div class="card tag-card" style="animation-delay:${i * 40}ms">
      <div style="display:flex;align-items:center;gap:11px"><span class="tag-dot" style="color:${t.color};background:${t.color}"></span>
        <span class="t-name">${esc(t.name)}</span></div>
      <div class="t-count">${tagCount(t.id)} объектов</div>
      <select class="tagsel" data-taggroup="${t.id}" title="Группа тега: внутри группы ИЛИ, между группами И">
        <option value="" ${!t.group ? 'selected' : ''}>свой тег · строгое И</option>
        <option value="genre" ${t.group === 'genre' ? 'selected' : ''}>Жанр</option>
        <option value="country" ${t.group === 'country' ? 'selected' : ''}>Страна</option>
        <option value="mood" ${t.group === 'mood' ? 'selected' : ''}>Настроение</option>
      </select>
      <div class="t-acts">
        <button class="btn sm" data-act="tag-page" data-id="${t.id}">${I.eye} Подборка</button>
        <button class="btn sm" data-act="tag-edit-modal" data-id="${t.id}">${I.edit}</button>
        <button class="btn sm danger" data-act="tag-del" data-id="${t.id}">${I.trash}</button>
      </div></div>`).join('')}</div>
    ${!DB.tags.length ? empty('Тегов нет', 'Создай первый — например, «ночь» или «драйв»') : ''}`;
  },
  pTag(id){
    const t = byId('tags', id); if (!t) return empty('Тег не найден');
    const ids = Object.keys(DB.itemTags).filter(k => DB.itemTags[k].includes(id));
    const artists = DB.artists.filter(ar => ids.includes(ar.id));
    const albums = DB.albums.filter(a => albumHasTag(a, id));
    const movies = DB.movies.filter(m => ids.includes(m.id));
    const games = DB.games.filter(g => ids.includes(g.id));
    const tracks = DB.tracks.filter(tr => ids.includes(tr.id));
    return `<span class="back-link" data-act="goto" data-h="#/tags">${I.back} Теги</span>
    <div class="page-head"><div><div class="page-title" style="display:flex;align-items:center;gap:14px"><span class="tag-dot" style="color:${t.color};background:${t.color};width:20px;height:20px"></span>${esc(t.name)}</div>
      <div class="page-sub">${ids.length} объектов · ${tracks.length} треков напрямую</div></div>
      <div class="h-actions"><button class="btn primary" data-act="tag-smart" data-id="${t.id}">${I.spark} Умный плейлист из тега</button></div></div>
    ${artists.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Группы</div></div><div class="grid artists">${artists.map((a, i) => this.artistCard(a, i)).join('')}</div></div>` : ''}
    ${albums.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Альбомы</div></div><div class="grid albums">${albums.map((a, i) => this.albumCard(a, i)).join('')}</div></div>` : ''}
    ${movies.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Фильмы</div></div><div class="grid posters">${movies.map((m, i) => this.movieCard(m, i)).join('')}</div></div>` : ''}
    ${games.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Игры</div></div><div class="grid games">${games.map((g, i) => this.gameCard(g, i)).join('')}</div></div>` : ''}
    ${tracks.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Треки</div></div><div class="tracklist">${tracks.map((tr, i) => this.trackRow(tr, i, { showAlbum: true })).join('')}</div></div>` : ''}
    ${!ids.length ? empty('Пока ничего не помечено', 'Добавь этот тег альбомам, фильмам или играм') : ''}`;
  },
  pSettings(){
    const roots = DB.settings.roots;
    const kindName = { music: 'Музыка', movies: 'Фильмы', photos: 'Фото', games: 'Игры' };
    const needAuth = roots.some(r => r.mode !== 'server' && !Files.ready(r.fid));
    return `<div class="page-head"><div><div class="page-title">Настройки</div>
      <div class="page-sub">Папки библиотеки, интеграция с MPC-HC, данные. Всё хранится локально.</div></div></div>
    <div class="settings-grid">
      <div class="panel"><h3>Папки библиотеки</h3>
        <div class="p-sub">Подключи папки на SSD — MeLab прочитает теги, обложки и соберёт библиотеку. Файлы не изменяются. Путь виден у каждой папки; кнопка обновления синхронизирует её автоматически, без проводника.</div>
        ${roots.map(r => {
          const active = r.mode === 'server' || Files.ready(r.fid);
          const base = (r.path || r.name).split(/[\\/]/).pop();
          return `<div class="root-row">
          <span class="r-ico">${I.folder}</span>
          <div style="min-width:0;flex:1">
            <div class="r-name">${esc(base)} <small style="color:var(--dim);font-weight:600">· ${kindName[r.kind] || r.kind}</small></div>
            <div class="d-path" style="margin:4px 0 0">${esc(r.path || r.name)}</div>
          </div>
          <span class="root-status ${active ? 'ok' : 'warn'}">${active ? 'активна' : 'переподключить'}</span>
          <div class="r-acts">
            ${!active && r.mode === 'input' ? `<button class="btn sm primary" data-act="folder-relink" data-id="${r.fid}" title="Переподключить">${I.link}</button>` : ''}
            <button class="btn sm" data-act="folder-rescan" data-id="${r.fid}" title="Синхронизировать">${I.refresh}</button>
            <button class="btn sm danger" data-act="folder-disconnect" data-id="${r.fid}" title="Отключить">${I.x}</button>
          </div></div>`;
        }).join('') || '<div class="p-sub">Пока ни одной папки. Начни с музыки.</div>'}
        ${needAuth ? `<button class="btn primary" data-act="folder-restore" style="margin:6px 0 12px">${I.link} Восстановить / переподключить папки</button>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <button class="btn sm" data-act="path-modal" data-kind="music">${I.plus} Музыка</button>
          <button class="btn sm" data-act="path-modal" data-kind="movies">${I.plus} Фильмы</button>
          <button class="btn sm" data-act="path-modal" data-kind="photos">${I.plus} Фото</button>
          <button class="btn sm" data-act="path-modal" data-kind="games">${I.plus} Игры</button>
        </div></div>
      <div class="panel"><h3>MPC-HC (K-Lite)</h3>
        <div class="p-sub">Чтобы MeLab управлял дорожками и субтитрами: в MPC-HC открой <b>View → Options → Player → Web Interface</b> и включи <b>Listen on port</b>. Затем проверь связь:</div>
        <div class="field"><label>Порт веб-интерфейса MPC-HC</label><input type="text" id="mpc-port" value="${DB.settings.mpcPort || 13579}" inputmode="numeric"></div>
        <div class="field"><label>Путь к mpc-hc64.exe (пусто = найти автоматически)</label><input type="text" id="mpc-exe" value="${esc(DB.settings.mpcExe || '')}" placeholder="C:\Program Files (x86)\K-Lite Codec Pack\MPC-HC64\mpc-hc64.exe"></div>
        <button class="btn" data-act="mpc-test">${I.link} Проверить связь</button>
        <div class="p-sub" style="margin-top:14px">Фильмы из подключённой папки открываются в кино-режиме MeLab; для mkv с несколькими дорожками используй MPC-HC — путь к файлу можно скопировать из карточки фильма.</div></div>
      <div class="panel"><h3>Данные</h3>
        <div class="p-sub">Библиотека, рейтинги, теги и плейлисты — в одном JSON. Перенеси на другой ПК вместе с папкой MeLab.</div>
        <div style="display:flex;gap:9px;flex-wrap:wrap">
          <button class="btn" data-act="data-export">${I.down} Экспорт JSON</button>
          <button class="btn" data-act="data-import">${I.up} Импорт JSON</button> 
        </div></div>
      <div class="panel"><h3>Горячие клавиши</h3>
        <div class="hotkeys">
          <div><kbd>Пробел</kbd> играть / пауза</div>
          <div><kbd>←</kbd><kbd>→</kbd> перемотка ±5 сек</div>
          <div><kbd>N</kbd> полноэкранный плеер</div>
          <div><kbd>/</kbd> поиск</div>
          <div><kbd>Esc</kbd> закрыть оверлей</div>
        </div>
        <div class="p-sub" style="margin-top:14px">MeLab v1.0 · portable · всё офлайн. Обложки можно перетаскивать прямо на карточки.</div></div>
    </div>`;
  },
  // ---------- плеер-бар / Now Playing ----------
  updatePlayer(){
    const t = Player.current;
    const bar = $('#playerbar');
    bar.classList.toggle('idle', !t);
    if (t) {
      const al = albumOf(t), ar = al && artistOf(al);
      $('#pb-cover').src = al ? Covers.src('album', al) : Covers.album(t.seed, t.title);
      $('#pb-title').textContent = t.title;
      $('#pb-artist').textContent = ar?.name || '';
      $('#np-cover').src = al ? Covers.src('album', al) : Covers.album(t.seed, t.title);
      $('#np-bg').style.backgroundImage = `url(${al ? Covers.src('album', al) : Covers.album(t.seed, t.title)})`;
      $('#np-title').textContent = t.title;
      $('#np-artist').textContent = ar?.name || '';
      $('#np-album').textContent = al ? `${al.title} · ${al.year || ''}` : '';
      $('#np-album').dataset.id = al?.id || '';
      $('#btn-fav').classList.toggle('on', !!DB.favs[t.id]);
    }
    const playing = Player.playing;
    $('#ico-play').classList.toggle('hidden', playing);
    $('#ico-pause').classList.toggle('hidden', !playing);
    $('#np-play').innerHTML = playing ? '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>' : I.play;
    $('#btn-shuffle').classList.toggle('on', Player.shuffle);
    $('#np-shuffle').classList.toggle('on', Player.shuffle);
    $('#btn-repeat').classList.toggle('on', Player.repeat > 0);
    $('#np-repeat').classList.toggle('on', Player.repeat > 0);
    $('#repeat-one').classList.toggle('hidden', Player.repeat !== 2);
    document.querySelectorAll('.trow.playing').forEach(el => { if (el.dataset.id !== t?.id) el.classList.remove('playing') });
    this.renderQueue();
  },
  updateVol(){
    const v = Math.round(Player.vol() * 100);
    const s = $('#pb-vol'); s.value = v; s.style.setProperty('--fill', v + '%');
    $('#btn-mute').classList.toggle('on', Player._muted);
  },
  tickProgress(){
    const d = Player.dur(), p = Player.pos();
    const fill = d ? (p / d * 1000) : 0;
    for (const id of ['pb-seek', 'np-seek']) {
      const s = $('#' + id); if (!s || document.activeElement === s) continue;
      s.value = fill; s.style.setProperty('--fill', (fill / 10) + '%');
    }
    $('#pb-cur').textContent = fmt(p); $('#pb-dur').textContent = fmt(d);
    $('#np-cur').textContent = fmt(p); $('#np-dur').textContent = fmt(d);
  },
  renderQueue(){
    const box = $('#np-queue'); if (!box) return;
    $('#np-q-count').textContent = Player.queue.length ? `${Player.qi + 1} / ${Player.queue.length}` : '';
    box.innerHTML = Player.queue.map((t, i) => {
      const al = albumOf(t);
      return `<div class="qrow ${i === Player.qi ? 'cur' : ''}" draggable="true" data-drag="q" data-idx="${i}" data-act="q-play" data-i="${i}">
        <img src="${al ? Covers.src('album', al) : Covers.album(t.seed, t.title)}" alt="">
        <div class="q-t">${esc(t.title)}<small>${esc(al ? artistOf(al)?.name || '' : '')}</small></div>
        <span class="mono">${t.dur ? fmt(t.dur) : ''}</span>
        <button class="q-x" data-act="q-remove" data-i="${i}">${I.x}</button></div>`;
    }).join('') || '<div class="empty" style="padding:30px"><b>Очередь пуста</b>Добавь треки кнопкой «В очередь»</div>';
  },
  openNP(){ if (!Player.current) { this.toast('Сначала выбери трек', 'info'); return }
    $('#nowplaying').classList.remove('hidden'); this.renderQueue(); this.updatePlayer() },
  closeNP(){ $('#nowplaying').classList.add('hidden') },
  // ---------- drawer ----------
  drawer(kind, id){
    this._drawer = { kind, id };
    const root = $('#drawer-root');
    let inner = '';
    if (kind === 'movie') {
      const m = byId('movies', id); if (!m) return;
      const pct = m.dur ? Math.min(100, (m.resume || 0) / m.dur * 100) : 0;
      inner = `<img class="d-cover poster" src="${Covers.src('poster', m)}" data-act="cover-pick" data-id="${m.id}" title="Клик — сменить обложку">
        <h2>${esc(m.title)}</h2><div class="d-sub">${m.year || '—'} · ${esc(m.genre || 'без жанра')} · ${m.dur ? fmt(m.dur) : 'длительность неизвестна'}</div>
        ${this.rateSeg(m.id)}${this.tagEditor(m.id)}
        ${m.resume > 60 && !m.watched ? `<div class="card-progress" style="margin:12px 0"><i style="width:${pct}%"></i></div><div class="d-sub">Остановился на ${fmt(m.resume)}</div>` : ''}
        <div class="d-acts">
          <button class="btn primary" data-act="cine-open" data-id="${m.id}">${I.play} ${m.resume > 60 && !m.watched ? 'Продолжить' : 'Смотреть'}</button>
          <button class="btn" data-act="movie-edit" data-id="${m.id}">${I.edit}</button>
        </div>
        ${m.fid ? `<div class="d-kv"><span>Файл</span><b>${esc(m.title)}.${m.playable === false ? 'mkv' : 'mp4'}</b></div>
          <button class="btn sm" data-act="copy-path" data-id="${m.id}">${I.copy} Скопировать имя файла для MPC-HC</button>` : ''}
        ${m.playable === false ? `<div class="p-sub" style="color:var(--muted);margin-top:10px">mkv откроется во внешнем плеере (MPC-HC) по кнопке «Смотреть» — дорожки и субтитры переключаются в нём.</div>` : ''}`;
    } else if (kind === 'game') {
      const g = byId('games', id); if (!g) return;
      inner = `<img class="d-cover" src="${Covers.src('game', g)}" data-act="cover-pick" data-id="${g.id}" title="Клик — сменить обложку">
        <h2>${esc(g.title)}</h2><div class="d-sub">${g.year || '—'} · ${esc(g.genre || 'без жанра')}</div>
        ${this.rateSeg(g.id)}${this.tagEditor(g.id)}
        <div class="d-kv"><span>Суммарно наиграно</span><b style="color:var(--green)">${hrs(g.hours)}</b></div>
        <div class="d-kv"><span>Последний запуск</span><b>${g.last ? new Date(g.last).toLocaleString('ru-RU') : '—'}</b></div>
        ${g.exe ? `<div class="d-path">${esc(g.exe)}</div>` : ''}
        <div class="d-acts">
          <button class="btn primary" data-act="game-play" data-id="${g.id}">${I.play} Играть (сессия)</button>
          ${g.exe ? `<button class="btn" data-act="copy-exe" data-id="${g.id}">${I.copy} Путь</button>` : ''}
          <button class="btn" data-act="game-edit" data-id="${g.id}">${I.edit}</button>
        </div>
        <div class="p-sub">«Играть» запускает счётчик сессии — время суммируется в карточке. Автозапуск exe появится с Python-мостом; путь можно скопировать и сделать ярлык.</div>`;
    } else return;
    root.innerHTML = `<div class="scrim" data-act="drawer-close"></div>
      <div class="drawer"><button class="d-close" data-act="drawer-close">${I.x}</button>${inner}</div>`;
  },
  closeDrawer(){ this._drawer = null; $('#drawer-root').innerHTML = '' },
  // ---------- modal ----------
  modal(html){ $('#modal-root').innerHTML = `<div class="scrim" data-act="modal-close"></div><div class="modal">${html}</div>` },
  closeModal(){ $('#modal-root').innerHTML = '' },
  toast(msg, type = 'ok', action){
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = `${type === 'ok' ? I.check : type === 'err' ? I.alert : I.spark}<span>${esc(msg)}</span>${action ? `<button>${esc(action.label)}</button>` : ''}`;
    if (action) el.querySelector('button').onclick = () => { action.fn(); el.remove() };
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350) }, action ? 6000 : 3200);
  },
  confirm(msg, fn, label = 'Удалить'){
    this.modal(`<h3>${esc(msg)}</h3><div class="m-acts">
      <button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn danger" id="confirm-yes">${label}</button></div>`);
    $('#confirm-yes').onclick = () => { this.closeModal(); fn() };
  },
  undoable(msg, fn){
    const s = snap(); fn();
    this.toast(msg, 'ok', { label: 'Отменить', fn: () => restore(s) });
  },
  // ---------- session ----------
  sessionBanner(){
    const b = $('#session-banner');
    if (!DB.session) { b.classList.add('hidden'); return }
    const g = byId('games', DB.session.g);
    b.classList.remove('hidden');
    b.innerHTML = `<span class="s-dot"></span><span class="s-name">${esc(g?.title || 'Игра')}</span>
      <span class="s-time" id="session-time">0:00:00</span>
      <button class="btn sm primary" data-act="game-stop">${I.check} Завершить</button>`;
  },
  // ---------- cinema ----------
  async playExternal(m){
    const path = m.path || Files.serverPaths.get(m.fid) || '';
    if (!path) { this.toast('Нет пути к файлу — синхронизируй папку фильмов', 'err'); return }
    try {
      const res = await fetch('/api/play', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path, exe: DB.settings.mpcExe || '' }) });
      const j = await res.json();
      if (!res.ok || j.error) { this.toast(j.error || 'Не удалось запустить плеер', 'err'); return }
      this.toast(j.player === 'default' ? 'Фильм открыт в плеере по умолчанию' : 'Фильм открыт в MPC-HC', 'ok');
    } catch { this.toast('Сервер не отвечает. Запусти start.bat', 'err') }
  },
  openCine(id){
    const m = byId('movies', id); if (!m) return;
    if (m.playable === false) { this.playExternal(m); return }
    Player.pause();
    this.cine = { m, pos: m.resume || 0, playing: true, dur: m.dur || 5400, subs: this.seedSubs(m) };
    $('#cine-title').textContent = m.title + (m.year ? ` (${m.year})` : '');
    $('#cine-audio').innerHTML = m.audio.map((a, i) => `<option value="${i}" ${i === m.audioIdx ? 'selected' : ''}>${esc(a)}</option>`).join('');
    $('#cine-subs').innerHTML = m.subs.map((s, i) => `<option value="${i}" ${i === m.subIdx ? 'selected' : ''}>${esc(s)}</option>`).join('');
    $('#cine-dur').textContent = fmt(this.cine.dur);
    const cv = $('#cine-canvas'), vid = $('#cine-video');
    if (m.src === 'file' && m.fid) {
      cv.classList.add('hidden'); vid.classList.remove('hidden');
      Files.url(m.fid).then(u => { vid.src = u; vid.currentTime = this.cine.pos; vid.play().catch(() => {});
        vid.onloadedmetadata = () => { this.cine.dur = vid.duration || this.cine.dur; $('#cine-dur').textContent = fmt(this.cine.dur) };
        if (m.subFid) this.loadSrt(m.subFid);
      }).catch(() => this.toast('Файл недоступен — восстанови доступ в Настройках', 'err'));
    } else {
      vid.classList.add('hidden'); vid.pause(); cv.classList.remove('hidden');
      cv.width = innerWidth; cv.height = innerHeight;
      Player.startScore(m.seed + m.audioIdx * 17);
    }
    $('#cinema').classList.remove('hidden');
    $('#cine-play').innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>';
  },
  seedSubs(m){
    const ru = ['Ты слышишь этот гул? Это город дышит.', 'Мы не должны были сюда возвращаться.', 'Свет погаснет через минуту.', 'Останься. Ещё не поздно.', 'Всё, что мы искали, было здесь.', 'Держись ближе к стене.', 'Он знал правду с самого начала.', 'Не оборачивайся.', 'Пора уходить отсюда.', 'Запомни этот момент.'];
    const en = ['You hear that hum? That\'s the city breathing.', 'We were never meant to come back here.', 'The lights go out in a minute.', 'Stay. It\'s not too late.', 'Everything we searched for was here.', 'Keep close to the wall.', 'He knew the truth all along.', 'Don\'t look back.', 'Time to leave this place.', 'Remember this moment.'];
    const d = m.dur || 5400;
    return ru.map((t, i) => ({ t: 20 + i * (d - 60) / ru.length, ru: t, en: en[i] }));
  },
  async loadSrt(fid){
    try { const f = await Files.file(fid); const txt = await f.text();
      const cues = []; const blocks = txt.replace(/\r/g, '').split('\n\n');
      for (const b of blocks) { const lines = b.split('\n'); const ti = lines.findIndex(l => l.includes('-->'));
        if (ti < 0) continue;
        const p = s => { const m = s.match(/(\d+):(\d+):(\d+)[,.](\d+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000 : 0 };
        const [a, b2] = lines[ti].split('-->');
        cues.push({ a: p(a), b: p(b2), text: lines.slice(ti + 1).join(' ') });
      }
      this.cine.srt = cues;
    } catch {}
  },
  closeCine(){
    if (!this.cine) return;
    const { m, pos, dur } = this.cine;
    const vid = $('#cine-video');
    const p = m.src === 'file' ? vid.currentTime : pos;
    updMovie(m.id, { resume: Math.floor(p || 0), watched: m.watched || (dur && p / dur >= .9) });
    vid.pause(); vid.removeAttribute('src');
    Player.stopScore();
    $('#cinema').classList.add('hidden');
    this.cine = null;
    this.toast('Позиция сохранена', 'ok');
  },
  cineTick(dt){
    if (!this.cine) return;
    const c = this.cine, m = c.m;
    const vid = $('#cine-video');
    if (m.src === 'file') { c.pos = vid.currentTime; c.playing = !vid.paused }
    else if (c.playing) { c.pos += dt; if (c.pos >= c.dur) { c.pos = c.dur; c.playing = false;
      $('#cine-play').innerHTML = I.play; updMovie(m.id, { watched: true }) } }
    const s = $('#cine-seek');
    if (document.activeElement !== s) { s.value = c.dur ? c.pos / c.dur * 1000 : 0; s.style.setProperty('--fill', (c.dur ? c.pos / c.dur * 100 : 0) + '%') }
    $('#cine-cur').textContent = fmt(c.pos);
    // субтитры
    const subEl = $('#cine-sub');
    const si = m.subIdx;
    let text = '';
    if (c.srt && si === 0) { const cue = c.srt.find(x => c.pos >= x.a && c.pos <= x.b); if (cue) text = cue.text }
    else if (m.src !== 'file' && si < 2) { const line = c.subs.find(x => c.pos >= x.t && c.pos < x.t + 7);
      if (line) text = si === 0 ? line.ru : line.en }
    subEl.innerHTML = text ? `<span>${esc(text)}</span>` : '';
    // амбиент-визуал
    if (m.src !== 'file') {
      const cv = $('#cine-canvas'), x = cv.getContext('2d');
      const t = performance.now() / 1000;
      x.fillStyle = '#03020a'; x.fillRect(0, 0, cv.width, cv.height);
      const hues = [268, 310, 195];
      for (let i = 0; i < 3; i++) {
        const cx = cv.width * (.5 + .3 * Math.sin(t * .11 + i * 2.1)), cy = cv.height * (.45 + .25 * Math.cos(t * .09 + i * 1.7));
        const g = x.createRadialGradient(cx, cy, 0, cx, cy, cv.width * .4);
        g.addColorStop(0, `hsla(${hues[i]},80%,${30 + 10 * Math.sin(t * .2 + i)}%,.5)`); g.addColorStop(1, 'transparent');
        x.fillStyle = g; x.fillRect(0, 0, cv.width, cv.height);
      }
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, cv.width, cv.height * .09); x.fillRect(0, cv.height * .91, cv.width, cv.height * .09);
      if (c.playing) { x.globalAlpha = .05; for (let i = 0; i < 300; i++) { x.fillStyle = Math.random() > .5 ? '#fff' : '#000';
        x.fillRect(Math.random() * cv.width, Math.random() * cv.height, 1.5, 1.5) } x.globalAlpha = 1 }
    }
  },
  // ---------- lightbox / slideshow ----------
  openLB(alb, idx){
    const photos = DB.photos.filter(p => p.album === alb);
    if (!photos.length) return;
    this.lb = { photos, i: idx, scale: 1, tx: 0, ty: 0 };
    $('#lightbox').classList.remove('hidden');
    this.lbShow();
  },
  lbShow(){
    const { photos, i } = this.lb; const p = photos[i];
    const src = p.src === 'file' ? (Files.urlSync(p.fid) || '') : Covers.src('photo', p);
    const img = $('#lb-img'); img.src = src;
    this.lb.scale = 1; this.lb.tx = 0; this.lb.ty = 0;
    img.style.transform = 'none';
    $('#lb-count').textContent = `${i + 1} / ${photos.length} · ${p.name}`;
  },
  lbNav(d){ if (!this.lb) return; this.lb.i = (this.lb.i + d + this.lb.photos.length) % this.lb.photos.length; this.lbShow() },
  closeLB(){ $('#lightbox').classList.add('hidden'); this.lb = null },
  ssStart(alb){
    const photos = DB.photos.filter(p => p.album === alb);
    if (!photos.length) return;
    this.ss = { photos, i: 0, playing: true, t: 0, dur: 4.5 };
    $('#slideshow').classList.remove('hidden');
    this.ssShow();
  },
  ssShow(){
    const p = this.ss.photos[this.ss.i];
    const src = p.src === 'file' ? (Files.urlSync(p.fid) || '') : Covers.src('photo', p);
    const img = $('#ss-img');
    img.style.animation = 'none'; void img.offsetWidth; img.style.animation = '';
    img.src = src; this.ss.t = 0;
  },
  ssTick(dt){
    if (!this.ss || !this.ss.playing) return;
    this.ss.t += dt;
    $('#ss-bar').style.width = Math.min(100, this.ss.t / this.ss.dur * 100) + '%';
    if (this.ss.t >= this.ss.dur) { this.ss.i = (this.ss.i + 1) % this.ss.photos.length; this.ssShow() }
  },
  closeSS(){ $('#slideshow').classList.add('hidden'); this.ss = null },
  // ---------- видео YouTube ----------
  ytId(url){
    const s = String(url || '').trim();
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
    const m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : '';
  },
  ytWatchUrl(t, sec){
    const vid = this.ytId(t.video);
    const s = Math.max(0, Math.floor(sec || 0));
    if (vid) return `https://www.youtube.com/watch?v=${vid}${s ? `&t=${s}s` : ''}`;
    const u = String(t.video || '');
    return s ? u + (u.includes('?') ? '&' : '?') + 't=' + s + 's' : u;
  },
  openVideo(tid){
    const t = byId('tracks', tid); if (!t || !t.video) return;
    this.closeVideo();
    Player.pause();
    const vid = this.ytId(t.video);
    const start = Math.max(0, Math.floor(t.vpos || 0));
    const IC = {
      play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor" stroke="none"/></svg>',
      pause: '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor" stroke="none"/></svg>',
      vol: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/></svg>',
      mute: '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9l6 6M22 9l-6 6"/></svg>',
      cc: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10.5 10.2a2.6 2.6 0 1 0 0 3.6M17 10.2a2.6 2.6 0 1 0 0 3.6"/></svg>',
      gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>',
      fs: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
      loop: '<svg viewBox="0 0 24 24"><path d="M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/></svg>'
    };
    const ov = document.createElement('div');
    ov.id = 'yt-overlay'; ov.className = 'yt-overlay';
    ov.innerHTML = `<div class="yt-scrim" data-act="yt-close"></div>
      <div class="yt-box">
        <div class="yt-head"><span class="yt-title">${I.yt} ${esc(t.title)}</span>
          <span class="yt-resume">${start ? `продолжение с ${fmt(start)}` : ''}</span>
          <a class="btn sm yt-open" href="${esc(this.ytWatchUrl(t, start))}" target="_blank" rel="noopener">Открыть на YouTube</a>
          <button class="btn sm ghost" data-act="yt-close">Закрыть</button></div>
        ${vid ? `<div class="yt-stage">
          <iframe src="https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&rel=0&controls=0&iv_load_policy=3&playsinline=1&start=${start}&enablejsapi=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen></iframe>
          <div class="yt-mask-top"></div>
          <div class="yt-shield" data-yt="shield"></div>
          <div class="yt-centerplay">${IC.play}</div>
          <div class="yt-flash"></div>
          <div class="yt-foot">
            <div class="yt-seekrow">
              <span class="yt-timebadge">0:00 / 0:00</span>
              <input type="range" class="yt-seek3" min="0" max="1000" value="0" data-yt="seek" title="Перемотка">
              <button class="yt-nb yt-fs" data-yt="fs" title="Во весь экран (F)">${IC.fs}</button>
            </div>
            <div class="yt-foot-row">
              <span class="yt-foot-side">
                <button class="yt-nb" data-yt="loop" title="Повтор видео">${IC.loop}</button>
              </span>
              <span class="yt-cluster">
                <button class="yt-nb" data-yt="mute" title="Звук (M)">${IC.vol}</button>
                <button class="yt-nb" data-yt="cc" title="Субтитры (C)">${IC.cc}</button>
                <button class="yt-nb" data-yt="set" title="Настройки">${IC.gear}</button>
              </span>
              <span class="yt-foot-side right"></span>
            </div>
          </div>
          <div class="yt-pop">
            <h4>Громкость</h4>
            <input type="range" class="yt-vol" min="0" max="100" value="100" data-yt="vol" title="Громкость">
            <h4>Скорость</h4>
            <div class="yt-rates">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(r => `<button class="yt-rate${r === 1 ? ' on' : ''}" data-yt="rate" data-r="${r}">${r}×</button>`).join('')}</div>
          </div>
        </div>`
          : `<div class="yt-fallback">Ссылка не похожа на YouTube — открой её в новой вкладке.<br><a class="btn sm" href="${esc(t.video)}" target="_blank" rel="noopener">Открыть ссылку</a></div>`}
      </div>`;
    document.body.appendChild(ov);
    if (!vid) return;
    const box = ov.querySelector('.yt-box');
    const frame = ov.querySelector('iframe');
    const link = ov.querySelector('.yt-open');
    const pop = ov.querySelector('.yt-pop');
    const st = this._yt = { tid, pos: start, dur: 0, state: 1, vol: 100, muted: false, rate: 1, cc: false, loop: false, scrub: false, timer: 0, onMsg: null, onDoc: null, onFs: null };
    const send = (func, args) => { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [], id: 1, channel: 'widget' }), '*') } catch {} };
    const paint = () => {
      const q = s => ov.querySelector(s);
      const mb = q('[data-yt="mute"]'); mb.innerHTML = st.muted || st.vol === 0 ? IC.mute : IC.vol; mb.classList.toggle('on', st.muted);
      const vr = q('[data-yt="vol"]'); vr.value = st.muted ? 0 : st.vol; vr.style.setProperty('--fill', (st.muted ? 0 : st.vol) + '%');
      q('[data-yt="cc"]').classList.toggle('on', st.cc);
      q('[data-yt="loop"]').classList.toggle('on', st.loop);
      ov.querySelectorAll('.yt-rate').forEach(b => b.classList.toggle('on', +b.dataset.r === st.rate));
      const sk = q('[data-yt="seek"]');
      if (!st.scrub) { const v = st.dur ? Math.round(st.pos / st.dur * 1000) : 0; sk.value = v; sk.style.setProperty('--fill', (v / 10) + '%') }
      q('.yt-timebadge').textContent = `${fmt(st.pos)} / ${fmt(st.dur)}`;
      q('[data-yt="fs"]').classList.toggle('on', document.fullscreenElement === box);
      const idle = st.state === 0 || st.state === 2 || st.state === 5;
      box.classList.toggle('paused', idle);
      q('.yt-centerplay').classList.toggle('show', idle);
    };
    const seekTo = sec => {
      const s = Math.max(0, Math.min(st.dur || sec, sec));
      st.pos = s; st.lastSent = s; send('seekTo', [s, true]);
      const sk = ov.querySelector('[data-yt="seek"]');
      if (sk && !st.scrub) { const v = st.dur ? Math.round(s / st.dur * 1000) : 0; sk.value = v; sk.style.setProperty('--fill', (v / 10) + '%') }
      ov.querySelector('.yt-timebadge').textContent = `${fmt(s)} / ${fmt(st.dur)}`;
      if (st.wake) st.wake();
    };
    st.seekTo = seekTo;
    st.toggle = () => { st.state === 1 ? send('pauseVideo') : send('playVideo') };
    st.toggleMute = () => { send(st.muted ? 'unMute' : 'mute'); st.muted = !st.muted; paint() };
    st.toggleCc = () => { st.cc = !st.cc; send(st.cc ? 'loadModule' : 'unloadModule', ['captions']); paint() };
    st.toggleFs = () => { if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {}); else box.requestFullscreen().catch(() => {}) };
    st.onMsg = e => {
      if (this._yt !== st) return;
      if (!/^https:\/\/([a-z0-9-]+\.)*youtube(-nocookie)?\.com$/.test(e.origin || '')) return;
      let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data } catch { return }
      if (!d) return;
      if (d.event === 'onReady') { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*') } catch {} send('getDuration'); send('getVolume'); send('isMuted'); send('getPlaybackRate'); return }
      const i = d.info || {};
      if (d.event === 'infoDelivery') {
        if (typeof i.currentTime === 'number') {
          st.pos = i.currentTime;
          const tr = byId('tracks', st.tid);
          if (tr) { tr.vpos = Math.floor(st.pos); save(); if (link) link.href = this.ytWatchUrl(tr, st.pos) }
          const r = ov.querySelector('.yt-resume');
          if (r) r.textContent = st.pos > 1 ? `позиция ${fmt(st.pos)}` : '';
        }
        if (typeof i.duration === 'number' && i.duration > 0) st.dur = i.duration;
        if (typeof i.playerState === 'number') st.state = i.playerState;
        if (typeof i.volume === 'number') st.vol = i.volume;
        if (typeof i.muted === 'boolean') st.muted = i.muted;
        if (typeof i.playbackRate === 'number') st.rate = i.playbackRate;
        paint();
      }
      if (d.event === 'onStateChange') {
        st.state = d.info;
        if (d.info === 0) { if (st.loop) { seekTo(0); send('playVideo') } else { st.pos = 0; const tr = byId('tracks', st.tid); if (tr) { tr.vpos = 0; save() } } }
        if (d.info === 2) { const tr = byId('tracks', st.tid); if (tr) { tr.vpos = Math.floor(st.pos); save() } }
        paint();
      }
    };
    window.addEventListener('message', st.onMsg);
    frame.addEventListener('load', () => { try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*') } catch {} });
    st.timer = setInterval(() => { send('getCurrentTime'); send('getDuration') }, 1000);
    ov.addEventListener('click', e => {
      const b = e.target.closest('[data-yt]'); if (!b) return;
      const k = b.dataset.yt;
      if (k === 'play') st.toggle();
      else if (k === 'shield') {
        st.toggle();
        const f = ov.querySelector('.yt-flash');
        f.innerHTML = st.state === 1 ? IC.pause : IC.play;
        f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
      }
      else if (k === 'mute') st.toggleMute();
      else if (k === 'cc') st.toggleCc();
      else if (k === 'fs') st.toggleFs();
      else if (k === 'loop') { st.loop = !st.loop; paint() }
      else if (k === 'set') pop.classList.toggle('open');
      else if (k === 'rate') { st.rate = +b.dataset.r; send('setPlaybackRate', [st.rate]); paint() }
    });
    const endScrub = () => {
      if (!st.scrub) return;
      st.scrub = false; box.classList.remove('scrubbing');
      const sk = ov.querySelector('[data-yt="seek"]');
      seekTo(sk.value / 1000 * (st.dur || 0));
    };
    st.onUp = endScrub;
    ov.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.yt === 'vol') { st.vol = +el.value; st.muted = st.vol === 0; send('setVolume', [st.vol]); if (st.vol > 0) send('unMute'); el.style.setProperty('--fill', st.vol + '%'); paint() }
      if (el.dataset.yt === 'seek') {
        st.scrub = true; box.classList.add('scrubbing'); if (st.wake) st.wake();
        const sec = el.value / 1000 * (st.dur || 0);
        el.style.setProperty('--fill', (el.value / 10) + '%');
        ov.querySelector('.yt-timebadge').textContent = `${fmt(sec)} / ${fmt(st.dur)}`;
        st.pos = sec;
        if (Math.abs(sec - (st.lastSent || 0)) > .2) { st.lastSent = sec; send('seekTo', [sec, true]) }
      }
    });
    ov.addEventListener('change', endScrub);
    ov.addEventListener('pointerup', endScrub);
    window.addEventListener('mouseup', endScrub);
    ov.addEventListener('dblclick', e => { if (e.target.closest('[data-yt="shield"]')) st.toggleFs() });
    st.onDoc = e => { if (!e.target.closest('.yt-pop') && !e.target.closest('[data-yt="set"]')) pop.classList.remove('open') };
    document.addEventListener('click', st.onDoc);
    st.onFs = paint;
    document.addEventListener('fullscreenchange', st.onFs);
    st.idleT = 0;
    const wake = () => {
      box.classList.remove('idle');
      clearTimeout(st.idleT);
      st.idleT = setTimeout(() => { if (!pop.classList.contains('open') && !st.scrub && !box.classList.contains('scrubbing')) box.classList.add('idle') }, 2000);
    };
    st.wake = wake;
    ov.addEventListener('mousemove', wake);
    ov.addEventListener('mousedown', wake);
    ov.addEventListener('wheel', wake, { passive: true });
    wake();
    if (link) link.addEventListener('click', () => {
      send('pauseVideo');
      const tr = byId('tracks', st.tid);
      if (tr) { tr.vpos = Math.floor(st.pos); save() }
      const r = ov.querySelector('.yt-resume');
      if (r) r.textContent = `пауза на ${fmt(st.pos)}`;
    });
    paint();
  },
  ytKey(e){
    const st = this._yt; if (!st) return;
    if (st.wake) st.wake();
    const k = e.key;
    if (k === ' ') { e.preventDefault(); st.toggle() }
    else if (k === 'ArrowRight') { e.preventDefault(); st.seekTo(st.pos + 5) }
    else if (k === 'ArrowLeft') { e.preventDefault(); st.seekTo(st.pos - 5) }
    else if (k.toLowerCase() === 'm') st.toggleMute();
    else if (k.toLowerCase() === 'c') st.toggleCc();
    else if (k.toLowerCase() === 'f') st.toggleFs();
  },
  closeVideo(){
    const st = this._yt;
    if (st) {
      clearInterval(st.timer);
      clearTimeout(st.idleT);
      window.removeEventListener('message', st.onMsg);
      window.removeEventListener('mouseup', st.onUp);
      window.removeEventListener('mouseup', st.onUp);
      document.removeEventListener('click', st.onDoc);
      document.removeEventListener('fullscreenchange', st.onFs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      const tr = byId('tracks', st.tid);
      if (tr && st.pos > 0) { tr.vpos = Math.floor(st.pos); save() }
      this._yt = null;
    }
    const ov = document.getElementById('yt-overlay'); if (ov) ov.remove();
  },
  // ---------- поиск ----------
  search(q){
    const box = $('#omni-results');
    q = q.trim().toLowerCase();
    if (q.length < 2) { box.classList.remove('open'); return }
    const groups = [];
    const push = (label, items) => { if (items.length) groups.push(`<div class="omni-group">${label}</div>` + items.join('')) };
    push('Исполнители', DB.artists.filter(a => a.name.toLowerCase().includes(q)).slice(0, 4).map(a =>
      `<div class="omni-item" data-act="goto" data-h="#/artist/${a.id}"><img src="${Covers.src('artist', a)}"><span>${esc(a.name)}</span><small>артист</small></div>`));
    push('Альбомы', DB.albums.filter(a => a.title.toLowerCase().includes(q)).slice(0, 5).map(a =>
      `<div class="omni-item" data-act="goto" data-h="#/album/${a.id}"><img src="${Covers.src('album', a)}"><span>${esc(a.title)}</span><small>${esc(artistOf(a)?.name || '')}</small></div>`));
    push('Треки', DB.tracks.filter(t => t.title.toLowerCase().includes(q)).slice(0, 6).map(t =>
      `<div class="omni-item" data-act="omni-play" data-id="${t.id}"><img src="${Covers.src('album', albumOf(t) || { id: t.album, seed: t.seed, title: t.title })}"><span>${esc(t.title)}</span><small>${esc(artistOf(albumOf(t) || {})?.name || '')}</small></div>`));
    push('Фильмы', DB.movies.filter(m => m.title.toLowerCase().includes(q)).slice(0, 4).map(m =>
      `<div class="omni-item" data-act="drawer" data-kind="movie" data-id="${m.id}"><img src="${Covers.src('poster', m)}"><span>${esc(m.title)}</span><small>фильм</small></div>`));
    push('Игры', DB.games.filter(g => g.title.toLowerCase().includes(q)).slice(0, 4).map(g =>
      `<div class="omni-item" data-act="drawer" data-kind="game" data-id="${g.id}"><img src="${Covers.src('game', g)}"><span>${esc(g.title)}</span><small>игра</small></div>`));
    push('Плейлисты', DB.playlists.filter(p => p.name.toLowerCase().includes(q)).slice(0, 4).map(p =>
      `<div class="omni-item" data-act="goto" data-h="#/playlist/${p.id}"><span style="width:34px;text-align:center">${I.list}</span><span>${esc(plName(p))}</span><small>${p.type === 'smart' ? 'умный' : 'ручной'}</small></div>`));
    push('Теги', DB.tags.filter(t => t.name.toLowerCase().includes(q)).slice(0, 4).map(t =>
      `<div class="omni-item" data-act="tag-page" data-id="${t.id}"><span class="tag-dot" style="color:${t.color};background:${t.color};margin:0 10px"></span><span>${esc(t.name)}</span><small>тег</small></div>`));
    box.innerHTML = groups.join('') || '<div class="omni-group">Ничего не нашлось</div>';
    box.classList.add('open');
  },
  // ---------- модалки ----------
  editTrack(tid){
    const t = byId('tracks', tid); if (!t) return;
    const al = albumOf(t), ar = al && artistOf(al);
    const canWrite = Files.canWriteTags(t.fid);
    this.modal(`<h3>Информация о треке</h3>
      <div class="field"><label>Название</label><input id="ed-title" value="${esc(t.title)}"></div>
      <div class="field-row">
        <div class="field"><label>№ трека</label><input id="ed-no" type="text" inputmode="numeric" value="${t.no || ''}"></div>
        <div class="field"><label>Год</label><div class="field-with-check"><input id="ed-year" type="text" inputmode="numeric" value="${t.year || ''}"><label class="neon-radio-label"><input type="checkbox" id="ed-year-all"><span class="neon-radio"></span><span class="neon-radio-text">весь альбом</span></label></div></div>
        <div class="field"><label>Жанр</label><div class="field-with-check"><input id="ed-genre" value="${esc(t.genre || '')}"><label class="neon-radio-label"><input type="checkbox" id="ed-genre-all"><span class="neon-radio"></span><span class="neon-radio-text">весь альбом</span></label></div></div>
      </div>
      <div class="field"><label>Видео (ссылка YouTube)</label><input id="ed-video" value="${esc(t.video || '')}" placeholder="https://www.youtube.com/watch?v=…"></div>
      <div class="field"><label>Альбом</label><div class="field-with-check"><input id="ed-album" value="${esc(al?.title || '')}"><label class="neon-radio-label"><input type="checkbox" id="ed-album-all"><span class="neon-radio"></span><span class="neon-radio-text">весь альбом</span></label></div></div>
      <div class="field"><label>Исполнитель</label><input id="ed-artist" value="${esc(ar?.name || '')}"></div>
      ${canWrite ? `<label class="neon-radio-label" style="margin-top:8px"><input type="checkbox" id="ed-write" checked><span class="neon-radio"></span><span class="neon-radio-text">Записать теги в файл ${t.fmt.toUpperCase()}</span></label>
      <div class="p-sub" style="margin-top:4px;color:var(--muted)">При сохранении обновится и база, и сам файл на диске.</div>` :
        `<div class="p-sub" style="margin-top:8px;color:var(--amber)">Запись в файл недоступна: ${t.src !== 'file' ? 'это демо-запись, файла на диске нет' : (!t.fmt || !['mp3','flac','m4a'].includes(t.fmt)) ? 'формат ' + (t.fmt || '?') + ' не поддерживается (пишем mp3, flac, m4a)' : 'файл не найден на диске — нажми «Синхронизировать» для этой папки в Настройках'}</div>`}
      <div class="m-acts">
        <button class="btn ghost" data-act="modal-close">Отмена</button>
        <button class="btn primary" id="ed-save">Сохранить</button>
      </div>`);
    $('#ed-save').onclick = async () => {
      const newTitle = $('#ed-title').value.trim() || t.title;
      const newNo = +$('#ed-no').value || 0;
      const newYear = +$('#ed-year').value || 0;
      const newGenre = $('#ed-genre').value.trim();
      const newAlbum = $('#ed-album').value.trim();
      const newArtist = $('#ed-artist').value.trim();
      patchTrack(t.id, { title: newTitle, no: newNo, year: newYear, genre: newGenre, video: $('#ed-video').value.trim() });
      if (al && newAlbum && newAlbum !== al.title) renameAlbum(al.id, { title: newAlbum });
      if (ar && newArtist && newArtist !== ar.name) renameArtist(ar.id, newArtist);
      const yearAll = $('#ed-year-all').checked;
      const genreAll = $('#ed-genre-all').checked;
      const albumAll = $('#ed-album-all').checked;
      if (yearAll || genreAll || albumAll) {
        const siblings = DB.tracks.filter(x => x.album === t.album && x.id !== t.id);
        for (const tr of siblings) {
          const p = {};
          if (yearAll) p.year = newYear;
          if (genreAll) p.genre = newGenre;
          patchTrack(tr.id, p);
        }
        if (canWrite) {
          const toWrite = siblings.filter(tr => Files.canWriteTags(tr.fid));
          if (toWrite.length) {
            let ok = 0;
            for (const tr of toWrite) {
              const trAl = albumOf(tr), trAr = trAl && artistOf(trAl);
              const wp = { title: tr.title, no: tr.no, album: trAl?.title || '', artist: trAr?.name || '' };
              if (yearAll) wp.year = newYear; else wp.year = tr.year;
              if (genreAll) wp.genre = newGenre; else wp.genre = tr.genre;
              if (albumAll && newAlbum) wp.album = newAlbum;
              try { await Files.writeTags(tr.fid, wp); ok++ } catch {}
            }
            if (ok) this.toast(`Применено к ${ok} трекам альбома`, 'ok');
          }
        }
      }
      if (canWrite && $('#ed-write').checked) {
        try {
          const tags = { title: newTitle, no: newNo, year: newYear, genre: newGenre, album: newAlbum, artist: newArtist };
          await Files.writeTags(t.fid, tags);
          this.toast('Сохранено в базу и файл', 'ok');
        } catch (e) { this.toast('В базу сохранено, файл не обновлён: ' + e.message, 'err') }
      } else {
        this.toast('Сохранено в базу', 'ok');
      }
      this.closeModal();
    };
  },
  plModal(pl){
    const isSmart = pl ? pl.type === 'smart' : false;
    this._rd = { tags: [...((pl?.rules || {}).tags || [])] };
    this.modal(`<h3>${pl ? 'Правила плейлиста' : 'Новый плейлист'}</h3>
      ${pl ? '' : `<div class="field"><label>Название</label><input id="pl-name" placeholder="Например: Ночной драйв"></div>
      <div class="field"><label>Тип</label><select id="pl-type"><option value="manual">Ручной — свой порядок треков</option><option value="smart">Умный — по тегам, обновляется сам</option></select></div>`}
      <div id="rules-wrap" class="${pl && !isSmart ? 'hidden' : ''}">
        <div class="field"><label>Теги</label>
          <div class="tagpick" id="r-tags">${DB.tags.map(t => `<button class="fchip ${this._rd.tags.includes(t.id) ? 'on' : ''}" data-tid="${t.id}">${esc(t.name)}</button>`).join('')}</div></div>
        <div class="p-sub" id="pl-preview" style="margin-top:4px"></div>
      </div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="pl-save">${pl ? 'Сохранить' : 'Создать'}</button></div>`);
    const wrap = $('#rules-wrap');
    const upd = () => { const pv = $('#pl-preview'); if (pv) pv.innerHTML = `Сейчас подходит: <b style="color:var(--violet2)">${plTracks({ type: 'smart', rules: { tags: this._rd.tags } }).length}</b> треков`; };
    document.querySelectorAll('#r-tags [data-tid]').forEach(b => b.onclick = () => {
      const id = b.dataset.tid; const i = this._rd.tags.indexOf(id);
      i >= 0 ? this._rd.tags.splice(i, 1) : this._rd.tags.push(id);
      b.classList.toggle('on', this._rd.tags.includes(id)); upd();
    });
    if (!pl) $('#pl-type').onchange = e => { wrap.classList.toggle('hidden', e.target.value !== 'smart'); upd() };
    upd();
    $('#pl-save').onclick = () => {
      const rules = { tags: [...this._rd.tags] };
      if (pl) {
        const target = byId('playlists', pl.id) || pl;
        target.rules = rules; save();
        this.closeModal(); Bus.emit('change'); this.render();
        if (Player.queueSource === target.id) {
          const list = plTracks(target);
          Player.queue = list; Player.qi = Math.max(0, list.findIndex(x => x.id === Player.current?.id));
          Bus.emit('queue'); Bus.emit('track');
        }
        this.toast(`Правила сохранены — ${plTracks(byId('playlists', target.id)).length} треков`, 'ok');
      } else {
        const p = createPl($('#pl-name').value, $('#pl-type').value, rules);
        this.closeModal(); this.toast(`Плейлист «${plName(p)}» создан`, 'ok');
        location.hash = '#/playlist/' + p.id;
      }
    };
  },
  plPickModal(tids){
    const manual = DB.playlists.filter(p => p.type === 'manual');
    this.modal(`<h3>Добавить в плейлист (${tids.length} тр.)</h3>
      <div class="plpick">${manual.map(p => `<button data-plpick="${p.id}">${I.list} ${esc(p.name)}<small>${plTracks(p).length}</small></button>`).join('') || '<div class="p-sub">Ручных плейлистов нет — создай:</div>'}
      <button data-plpick="__new">${I.plus} Новый плейлист</button></div>`);
    document.querySelectorAll('[data-plpick]').forEach(b => b.onclick = () => {
      const id = b.dataset.plpick;
      if (id === '__new') { this.closeModal(); this.plModal(); return }
      addToPl(id, tids); this.closeModal(); this.sel.clear();
      this.toast(`Добавлено в «${byId('playlists', id).name}»`, 'ok');
    });
  },
  tagEditModal(itemId){
    this._tagEditItem = itemId;
    this.modal(`<h3>Теги объекта</h3>
      <div class="tagpick" style="flex-direction:column;align-items:stretch">
        ${DB.tags.map(t => `<div class="tagrow">
          <button class="fchip ${hasTag(itemId, t.id) ? 'on' : ''}" data-tagtoggle="${t.id}" style="flex:1;text-align:left">${esc(t.name)}</button>
          <button class="iconbtn" data-act="tag-delete-global" data-id="${t.id}" title="Удалить тег из всей библиотеки">${I.trash}</button>
        </div>`).join('')}
      </div>
      <div class="p-sub">Клик по тегу — добавить или убрать его с этого объекта. Корзина справа — удалить тег совсем из библиотеки.</div>
      <div class="field"><label>Новый тег</label><input id="newtag-name" placeholder="например: ночь"></div>
      ${this.colorField('newtag-color', '#a855f7', 'новый тег')}
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Готово</button>
      <button class="btn primary" id="newtag-add">${I.plus} Создать и присвоить</button></div>`);
    document.querySelectorAll('[data-tagtoggle]').forEach(b => b.onclick = () => { toggleTag(itemId, b.dataset.tagtoggle); b.classList.toggle('on') });
    $('#newtag-add').onclick = () => {
      const n = $('#newtag-name').value.trim(); if (!n) return;
      const t = addTag(n, $('#newtag-color').value); toggleTag(itemId, t.id);
      this.closeModal(); this.toast(`Тег «${t.name}» создан и присвоен`, 'ok');
    };
  },
  colorField(id, val, name){
    const presets = ['#a855f7','#ff3df2','#22d3ee','#ffb020','#34d399','#ff4d6d','#60a5fa','#f472b6','#a3e635','#fb923c'];
    return `<div class="field"><label>Цвет тега</label>
      <div class="tagpreview"><span class="chip" id="${id}-prev" style="color:${val};border-color:${val}55;background:${val}14">${esc(name || 'новый тег')}</span></div>
      <div class="swatches" data-colorfor="${id}">
        ${presets.map(c => `<button class="swatch ${c === val ? 'on' : ''}" data-act="swatch" data-c="${c}" style="--c:${c}" title="${c}"></button>`).join('')}
        <button class="swatch custom" data-act="swatch-custom" data-id="${id}" title="Свой цвет">+</button>
      </div>
      <input type="color" id="${id}" value="${val}" class="hidden">
    </div>`;
  },
  syncColor(id){
    const inp = document.getElementById(id); if (!inp) return;
    const v = inp.value;
    const p = document.getElementById(id + '-prev');
    if (p) { p.style.color = v; p.style.borderColor = v + '55'; p.style.background = v + '14' }
    document.querySelectorAll(`.swatches[data-colorfor="${id}"] .swatch[data-c]`)
      .forEach(s => s.classList.toggle('on', s.dataset.c === v));
  },
  pathModal(kind){
    const kindName = { music: 'Музыка', movies: 'Фильмы', photos: 'Фото', games: 'Игры' };
    const cur = (DB.settings.roots.find(r => r.kind === kind && r.mode === 'server') || {}).path || '';
    const ph = { music: 'Z:\\Music', movies: 'D:\\Фильмы', photos: 'D:\\Фото', games: 'D:\\Игры' }[kind];
    this.modal(`<h3>Папка — ${kindName[kind]}</h3>
      <div class="field"><label>Путь к папке на диске</label><input id="srv-path" value="${esc(cur)}" placeholder="${ph}"></div>
      <div class="p-sub">Путь сохранится и будет виден в списке папок. Кнопка обновления синхронизирует её автоматически, без проводника.</div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="srv-go">${I.link} Подключить</button></div>`);
    $('#srv-go').onclick = () => { const v = $('#srv-path').value; this.closeModal(); Files.connectServer(kind, v) };
  },
  tagModal(t){
    this.modal(`<h3>${t ? 'Тег' : 'Новый тег'}</h3>
      <div class="field"><label>Название</label><input id="tag-name" value="${t ? esc(t.name) : ''}" placeholder="ночь, драйв, дорога…"></div>
      ${this.colorField('tag-color', t ? t.color : '#a855f7', t ? t.name : 'новый тег')}
      <div class="field"><label>Группа (внутри группы — ИЛИ, между группами — И)</label>
        <select id="tag-group">
          <option value="" ${!t?.group ? 'selected' : ''}>Свой тег (строгое И)</option>
          <option value="genre" ${t?.group === 'genre' ? 'selected' : ''}>Жанр</option>
          <option value="country" ${t?.group === 'country' ? 'selected' : ''}>Страна</option>
          <option value="mood" ${t?.group === 'mood' ? 'selected' : ''}>Настроение</option>
        </select></div>
      ${t ? `<div class="field"><label>Объединить с… (все объекты перейдут)</label><select id="tag-merge"><option value="">— не объединять —</option>${DB.tags.filter(x => x.id !== t.id).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>` : ''}
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="tag-save">Сохранить</button></div>`);
    $('#tag-save').onclick = () => {
      const n = $('#tag-name').value, c = $('#tag-color').value, g = $('#tag-group').value;
      if (t) { renameTag(t.id, n, c, g);
        const m = $('#tag-merge').value; if (m) mergeTag(t.id, m);
        this.toast('Тег обновлён', 'ok');
      } else { if (!n.trim()) return; addTag(n, c, g); this.toast('Тег создан', 'ok') }
      this.closeModal();
    };
  },
  gameModal(g){
    this.modal(`<h3>${g ? 'Игра' : 'Новая игра'}</h3>
      <div class="field"><label>Название</label><input id="g-name" value="${g ? esc(g.title) : ''}"></div>
      <div class="field-row">
        <div class="field"><label>Год</label><input id="g-year" type="number" value="${g?.year || ''}"></div>
        <div class="field"><label>Жанр</label><input id="g-genre" value="${g ? esc(g.genre) : ''}" placeholder="RPG, гонки…"></div>
      </div>
      <div class="field"><label>Путь к exe / ярлыку</label><input id="g-exe" value="${g ? esc(g.exe || '') : ''}" placeholder="D:\\Games\\MyGame\\game.exe"></div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="g-save">Сохранить</button></div>`);
    $('#g-save').onclick = () => {
      const o = { title: $('#g-name').value.trim() || 'Без названия', year: +$('#g-year').value || 0, genre: $('#g-genre').value.trim(), exe: $('#g-exe').value.trim() };
      if (g) { updGame(g.id, o); this.toast('Игра обновлена', 'ok') } else { addGame(o); this.toast('Игра добавлена', 'ok') }
      this.closeModal();
    };
  },
  movieModal(m){
    this.modal(`<h3>${m ? 'Фильм' : 'Новый фильм'}</h3>
      <div class="field"><label>Название</label><input id="m-name" value="${m ? esc(m.title) : ''}"></div>
      <div class="field-row">
        <div class="field"><label>Год</label><input id="m-year" type="number" value="${m?.year || ''}"></div>
        <div class="field"><label>Длительность, мин</label><input id="m-dur" type="number" value="${m ? Math.round((m.dur || 0) / 60) : ''}"></div>
      </div>
      <div class="field"><label>Жанр</label><input id="m-genre" value="${m ? esc(m.genre) : ''}"></div>
      <div class="m-acts"><button class="btn ghost" data-act="modal-close">Отмена</button>
      <button class="btn primary" id="m-save">Сохранить</button></div>`);
    $('#m-save').onclick = () => {
      const o = { title: $('#m-name').value.trim() || 'Без названия', year: +$('#m-year').value || 0, dur: (+$('#m-dur').value || 0) * 60, genre: $('#m-genre').value.trim() };
      if (m) { updMovie(m.id, o); this.toast('Фильм обновлён', 'ok') } else { addMovie(o); this.toast('Фильм добавлен', 'ok') }
      this.closeModal();
    };
  },
  // ---------- глобальные события ----------
  bindGlobal(){
    document.addEventListener('mousedown', e => { if (e.target.closest('[data-bio-cmd],[data-bio-color]')) e.preventDefault(); });
    document.addEventListener('paste', e => {
      const ar = document.getElementById('bio-area');
      if (!ar || !ar.contains(e.target)) return;
      e.preventDefault();
      const txt = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, txt);
      this._bioDraft = ar.innerHTML;
    });
    document.addEventListener('click', e => {
      const c = e.target.closest('[data-bio-cmd]'); if (c) { e.preventDefault(); this.bioCmd(c.dataset.bioCmd); return; }
      const sw = e.target.closest('[data-bio-color]'); if (sw) { e.preventDefault(); this.bioCmd('foreColor', sw.dataset.bioColor); return; }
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
      const t = e.target.closest('[data-act]');
      // чекбоксы выбора не должны запускать трек
      if (e.target.matches('[data-sel]')) return;
      // зона оценок: промах мимо прямоугольников не запускает трек
      const rz = e.target.closest('.t-rate');
      if (rz && (!t || !rz.contains(t))) return;
      if (t && t.dataset.act === 'play-track') {
        const cell = t.querySelector('.t-rate');
        if (cell) {
          const cr = cell.getBoundingClientRect(), rr = t.getBoundingClientRect();
          if (e.clientX >= cr.left && e.clientX <= cr.right && e.clientY >= rr.top && e.clientY <= rr.bottom) return;
        }
      }
      if (!t) { if (!e.target.closest('.omni')) $('#omni-results').classList.remove('open'); return }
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
          const alb = t.dataset.album; const list = alb ? DB.tracks.filter(x => x.album === alb).sort((a, b) => (a.no || 0) - (b.no || 0)) : DB.tracks;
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
        case 'bio-edit': { stop(); this._bioEdit = id; this._bioDraft = byId('artists', id)?.bio || ''; this.render();
          setTimeout(() => { const ar = $('#bio-area'); if (ar) { ar.focus(); const r = document.createRange(); r.selectNodeContents(ar); r.collapse(false);
            const s = getSelection(); s.removeAllRanges(); s.addRange(r); this._bioRange = r.cloneRange(); this.bioBar(); } }, 0); break }
        case 'bio-cancel': stop(); this._bioEdit = null; this._bioDraft = ''; this.render(); break;
        case 'bio-save': { stop(); const ar = $('#bio-area'); const html = this.bioClean(ar ? ar.innerHTML : (this._bioDraft || ''));
          this._bioEdit = null; this._bioDraft = ''; setArtistBio(id, html); this.toast('Описание сохранено', 'ok'); break }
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
        case 'pb-album': { stop(); const cur = Player.current; if (cur) { location.hash = '#/album/' + cur.album; this.closeDrawer(); } break }
        case 'np-close': stop(); this.closeNP(); break;
        case 'np-goto-album': stop(); if (t.dataset.id) { this.closeNP(); location.hash = '#/album/' + t.dataset.id } break;
        case 'q-play': stop(); Player.playTrack(Player.queue[+t.dataset.i], null, +t.dataset.i); break;
        case 'q-remove': stop(); Player.removeQueue(+t.dataset.i); break;
        case 'rate': stop(); rate(id, +t.dataset.n); break;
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
        case 'bulk-tag': stop(); this.tagEditModal([...this.sel][0]); this.toast('Тег применится к первому выбранному; для массового — выдели альбом', 'info'); break;
        case 'tag-create': stop(); this.tagModal(); break;
        case 'tag-edit-modal': stop(); this.tagModal(byId('tags', id)); break;
        case 'tag-del': stop(); this.confirm(`Удалить тег «${byId('tags', id).name}»?`, () =>
          this.undoable('Тег удалён', () => delTag(id))); break;
        case 'tag-smart': stop(); { const p = createPl(byId('tags', id).name + ' — микс', 'smart',
          { tags: [id], genre: '', y0: '', y1: '', minRating: '', fmt: '', sort: 'random' });
          location.hash = '#/playlist/' + p.id; break }
        case 'game-play': stop(); if (DB.session) { this.toast('Сначала заверши текущую сессию', 'info'); break }
          startSession(id); this.closeDrawer(); this.toast('Сессия началась — время пошло', 'ok');
          { const g = byId('games', id); const gp = g && (g.exe || g.path);
            if (gp && Files.serverPaths.has(g.fid)) fetch('/api/play', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: gp, game: true }) }).catch(() => {}); }
          break;
        case 'game-stop': stop(); { const sec = stopSession(); this.toast(`Сессия завершена: +${fmt(sec)}`, 'ok'); break }
        case 'game-add': stop(); this.gameModal(); break;
        case 'game-edit': stop(); this.gameModal(byId('games', id)); break;
        case 'game-del': stop(); this.confirm('Удалить игру из библиотеки?', () =>
          this.undoable('Игра удалена', () => delGame(id))); break;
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
          $('#cine-play').innerHTML = this.cine.playing ? '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>' : I.play; break;
        case 'lb-open': stop(); this.openLB(t.dataset.alb, +t.dataset.idx); break;
        case 'lb-close': stop(); this.closeLB(); break;
        case 'lb-prev': stop(); this.lbNav(-1); break;
        case 'lb-next': stop(); this.lbNav(1); break;
        case 'ss-start': stop(); this.ssStart(id); break;
        case 'ss-close': stop(); this.closeSS(); break;
        case 'ss-prev': stop(); if (this.ss) { this.ss.i = (this.ss.i - 1 + this.ss.photos.length) % this.ss.photos.length; this.ssShow() } break;
        case 'ss-next': stop(); if (this.ss) { this.ss.i = (this.ss.i + 1) % this.ss.photos.length; this.ssShow() } break;
        case 'ss-toggle': stop(); if (this.ss) { this.ss.playing = !this.ss.playing;
          $('#ss-play').innerHTML = this.ss.playing ? '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></svg>' : I.play } break;
        case 'music-sync': { stop(); const r = DB.settings.roots.find(x => x.kind === 'music');
          if (!r) { this.toast('Сначала подключи папку с музыкой', 'info'); break }
          Files.rescan(r.fid); break }
        case 'untag': { stop(); const item = t.dataset.item, tid = t.dataset.tid;
          this.undoable('Тег убран с объекта', () => toggleTag(item, tid)); break }
        case 'tag-delete-global': { stop(); const tid = t.dataset.id; const item = this._tagEditItem;
          this.confirm(`Удалить тег «${byId('tags', tid).name}» совсем из библиотеки?`, () =>
            this.undoable('Тег удалён', () => { delTag(tid); if (item) this.tagEditModal(item) }));
          break }
        case 'swatch': { stop(); const id = t.closest('.swatches').dataset.colorfor;
          document.getElementById(id).value = t.dataset.c; this.syncColor(id); break }
        case 'swatch-custom': stop(); document.getElementById(t.dataset.id).click(); break;
        case 'path-modal': stop(); this.pathModal(t.dataset.kind); break;
        case 'server-connect': { stop(); const k=t.dataset.kind; const inp=document.getElementById('path-'+k);
          Files.connectServer(k, inp?inp.value:''); break }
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
        case 'data-reset': stop(); this.confirm('Сбросить всё к демо-библиотеке?', () =>
          this.undoable('Сброс выполнен', () => { resetLibrary(); location.reload() })); break;
        case 'cover-pick': stop(); this.coverPickId = id; $('#coverfile').click(); break;
      }
    });
    // фильтры и ввод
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
      if (el.dataset.vol !== undefined) { Player.setVol(el.value / 100); el.style.setProperty('--fill', el.value + '%'); return }
      if (el.id === 'cine-seek' && this.cine) { const p = el.value / 1000 * this.cine.dur;
        if (this.cine.m.src === 'file') $('#cine-video').currentTime = p; else this.cine.pos = p;
        el.style.setProperty('--fill', (el.value / 10) + '%'); return }
    });
    document.addEventListener('change', e => {
      const el = e.target;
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
    // drag & drop: очередь, плейлисты, обложки
    document.addEventListener('dragstart', e => {
      const d = e.target.closest('[data-drag]');
      if (d) { this.drag = { type: d.dataset.drag, idx: +d.dataset.idx }; d.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move'; return }
      const c = e.target.closest('[data-coverdrop]');
      if (c) this.drag = { type: 'cover', id: c.dataset.coverdrop };
    });
    document.addEventListener('dragend', () => { document.querySelectorAll('.dragging,.dragover').forEach(x => x.classList.remove('dragging', 'dragover')); this.drag = null });
    document.addEventListener('dragover', e => {
      const d = e.target.closest('[data-drag]');
      if (d && this.drag && d.dataset.drag === this.drag.type) { e.preventDefault(); d.classList.add('dragover'); return }
      const c = e.target.closest('[data-coverdrop]');
      if (c && (this.drag?.type === 'cover' || e.dataTransfer.types.includes('Files'))) { e.preventDefault(); c.classList.add('dragover') }
    });
    document.addEventListener('dragleave', e => { const d = e.target.closest('.dragover'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('dragover') });
    document.addEventListener('drop', e => {
      const d = e.target.closest('[data-drag]');
      if (d && this.drag && d.dataset.drag === this.drag.type) {
        e.preventDefault(); const to = +d.dataset.idx;
        if (this.drag.type === 'q') Player.moveQueue(this.drag.idx, to);
        else if (this.drag.type.startsWith('pl:')) reorderPl(this.drag.type.slice(3), this.drag.idx, to);
        this.drag = null; return;
      }
      const c = e.target.closest('[data-coverdrop]');
      if (c && e.dataTransfer.files.length) {
        e.preventDefault(); const f = e.dataTransfer.files[0];
        if (f.type.startsWith('image/')) { Covers.setCustom(c.dataset.coverdrop, f); Bus.emit('change'); this.toast('Обложка применена', 'ok') }
        this.drag = null;
      }
    });
    // зум в лайтбоксе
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
    // клавиатура
    document.addEventListener('keydown', e => {
      const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || '') || !!document.activeElement?.isContentEditable;
      if (e.key === 'Escape') {
        if (this._bioEdit) { this._bioEdit = null; this._bioDraft = ''; this.render(); return; }
        if (document.getElementById('yt-overlay')) this.closeVideo();
        else if (this.cine) this.closeCine(); else if (this.ss) this.closeSS(); else if (this.lb) this.closeLB();
        else if (!$('#nowplaying').classList.contains('hidden')) this.closeNP();
        else { this.closeModal(); this.closeDrawer(); $('#omni-results').classList.remove('open') }
        return;
      }
      if (this._bioEdit && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        const ar = $('#bio-area'); setArtistBio(this._bioEdit, this.bioClean(ar ? ar.innerHTML : (this._bioDraft || '')));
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
  tick(dt){
    this.tickProgress();
    if (!$('#nowplaying').classList.contains('hidden')) Player.drawNP($('#np-viz'));
    Player.drawMini($('#pb-viz'));
    this.cineTick(dt);
    this.ssTick(dt);
    if (DB.session) { const el = $('#session-time'); if (el) el.textContent = fmt((Date.now() - DB.session.start) / 1000) }
  },
};