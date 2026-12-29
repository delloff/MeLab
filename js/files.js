// MeLab — импорт и синхронизация папок через локальный сервер (только server mode).
// Filesystem mode удалён, но все методы-«крючки» оставлены, чтобы app.js и страницы не падали.
import { DB, save, uid, Bus, byId, normalizeLibrary, adoptOrphans } from './store.js';
import { Covers } from './covers.js';

const durQueue = []; let durBusy = 0;
function queueDur(track){ durQueue.push(track); pumpDur() }
async function pumpDur(){
  if (durBusy >= 3) return; const t = durQueue.shift(); if (!t) return;
  durBusy++;
  try { const url = await Files.url(t.fid);
    await new Promise(res => { const a = new Audio(); a.preload = 'metadata';
      const to = setTimeout(res, 8000);
      a.onloadedmetadata = () => { clearTimeout(to); if (isFinite(a.duration) && a.duration > 0) { t.dur = Math.round(a.duration); save() } res() };
      a.onerror = () => { clearTimeout(to); res() }; a.src = url });
  } catch {}
  durBusy--; Bus.emit('durations'); pumpDur();
}

export const Files = {
  // Свойства (оставлены пустыми для совместимости с другими файлами)
  serverPaths: new Map(),
  urls: new Map(),
  handles: new Map(),
  readySet: new Set(),
  memFiles: new Map(),
  memReady: new Set(),
  hasFS: false,
  supported: true,

  async init(){
    for (const arr of [DB.tracks, DB.movies, DB.photos, DB.games])
      for (const it of arr) if (it.mode === 'server' && it.path) this.serverPaths.set(it.fid, it.path);
    DB.movies.forEach(m => { if (m.subFid && m.subPath) this.serverPaths.set(m.subFid, m.subPath) });
    DB.tracks.forEach(t => { if (t.mode === 'server' && !t.dur) queueDur(t) });
    this.repairServerCovers();
  },

  // app.js вызывает это при старте: в server mode просто добирает длительности треков
  async repairCovers(){
    DB.tracks.forEach(t => { if (t.src === 'file' && !t.dur && t.fid) queueDur(t) });
  },

  // Старые разрешения браузера на папки — восстанавливать больше нечего
  async restoreAuth(){ return 0 },

  async connectServer(kind, path){
    path = (path || '').trim();
    if (!path) { Bus.emit('toast', { msg: 'Впиши путь к папке, например Z:\\Music', type: 'err' }); return }
    try {
      const reg = await fetch('/api/roots', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, kind }) });
      const roots = await reg.json();
      if (!roots.some(r => r.path.toLowerCase() === path.toLowerCase())) { Bus.emit('toast', { msg: 'Папка не найдена на диске: ' + path, type: 'err' }); return }
    } catch { Bus.emit('toast', { msg: 'Сервер не отвечает. Запусти start.bat', type: 'err' }); return }
    for (const r of DB.settings.roots.filter(x => x.kind === kind && x.mode !== 'server')) await this.disconnect(r.fid);
    let root = DB.settings.roots.find(x => x.kind === kind && x.mode === 'server');
    if (!root) { root = { fid: uid('root'), kind, name: path, mode: 'server', path }; DB.settings.roots.push(root) }
    root.path = path; root.name = path; save();
    await this.scanServer(root.fid, kind, path);
  },

  async scanServer(fid, kind, path){
    Bus.emit('toast', { msg: 'Сканирую ' + path + '…', type: 'info' });
    let data;
    try { const res = await fetch('/api/scan?kind=' + kind + '&path=' + encodeURIComponent(path));
      if (!res.ok) { Bus.emit('toast', { msg: 'Не удалось прочитать папку (проверь путь и доступ)', type: 'err' }); return }
      data = await res.json();
    } catch { Bus.emit('toast', { msg: 'Сервер не отвечает. Запусти start.bat', type: 'err' }); return }
    const before = { tracks: DB.tracks.length, albums: DB.albums.length, movies: DB.movies.length, photos: DB.photos.length, photoAlbums: DB.photoAlbums.length, games: DB.games.length };
    if (kind === 'music') this.ingestMusic(data, fid);
    if (kind === 'movies') this.ingestMovies(data, fid);
    if (kind === 'photos') this.ingestPhotos(data, fid);
    if (kind === 'games') this.ingestGames(data, fid);
    this.pruneMissing(fid, kind, data);
    adoptOrphans();
    normalizeLibrary();
    save();
    const d = k => DB[k].length - before[k];
    const sg = n => (n >= 0 ? '+' + n : '−' + Math.abs(n));
    const pl = (n, f) => { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return f[2]; if (n1 > 1 && n1 < 5) return f[1]; if (n1 === 1) return f[0]; return f[2]; };
    let msg;
    if (kind === 'music') {
      const dt = d('tracks'), da = d('albums');
      msg = (dt || da) ? `Готово: ${sg(dt)} ${pl(dt, ['трек','трека','треков'])}, ${sg(da)} ${pl(da, ['альбом','альбома','альбомов'])}` : 'Готово: новых треков нет, библиотека актуальна';
    } else if (kind === 'movies') {
      const dm = d('movies');
      msg = dm ? `Готово: ${sg(dm)} ${pl(dm, ['фильм','фильма','фильмов'])}` : 'Готово: новых фильмов нет';
    } else if (kind === 'photos') {
      const dp = d('photos'), da = d('photoAlbums');
      msg = (dp || da) ? `Готово: ${sg(dp)} ${pl(dp, ['снимок','снимка','снимков'])}, ${sg(da)} ${pl(da, ['фотоальбом','фотоальбома','фотоальбомов'])}` : 'Готово: новых снимков нет';
    } else {
      const dg = d('games');
      msg = dg ? `Готово: ${sg(dg)} ${pl(dg, ['игра','игры','игр'])}` : 'Готово: новых игр нет';
    }
    Bus.emit('toast', { msg, type: 'ok' });
    Bus.emit('change');
  },

  ingestMusic(data, fid){
    for (const al of data.albums || []) {
      let artist = DB.artists.find(a => a.name === al.artist);
      if (!artist) { artist = { id: uid('a'), name: al.artist, country: '', genre: al.genre || '', seed: Math.floor(Math.random() * 9999), src: 'file', root: fid }; DB.artists.push(artist) }
      else if (al.genre && artist.genre !== al.genre) { artist.genre = al.genre }
      let album = DB.albums.find(a => a.root === fid && a.title.toLowerCase() === al.title.toLowerCase() && (a.year || 0) === (al.year || 0) && (a.kind || 'album') === (al.kind || 'album'));
      if (!album) { album = { id: uid('al'), artist: artist.id, title: al.title, year: al.year, genre: al.genre || '', kind: al.kind || 'album', seed: Math.floor(Math.random() * 9999), src: 'file', root: fid }; DB.albums.push(album); DB.added[album.id] = Date.now() }
      else if (al.genre && album.genre !== al.genre) { album.genre = al.genre }
      album.kind = al.kind || album.kind || 'album';
      if (al.cover) { const cu = '/api/cover?path=' + encodeURIComponent(al.cover); album.cover = cu; Covers.setRemote(album.id, cu) }
      if (!al.artist_cover && artist.src === 'file') { delete artist.cover; Covers.remote.delete(artist.id) }
      if (al.artist_cover) { const au = '/api/cover?path=' + encodeURIComponent(al.artist_cover); artist.cover = au; Covers.setRemote(artist.id, au) }
      for (const t of al.tracks || []) {
        const prev = DB.tracks.find(x => x.root === fid && x.path === t.path);
        if (prev) { this.serverPaths.set(prev.fid, t.path); prev.album = album.id; prev.artist = artist.id; prev.no = t.no || prev.no; prev.bitrate = t.bitrate || prev.bitrate || 0; prev.srate = t.srate || prev.srate || 0; if (!prev.dur) queueDur(prev); continue }
        const f2 = uid('f'); const fid2 = fid + '::' + f2;
        this.serverPaths.set(fid2, t.path);
        const tr = { id: uid('t'), album: album.id, artist: artist.id, title: t.title, no: t.no || 0, dur: t.dur || 0,
          seed: Math.floor(Math.random() * 99999), genre: t.genre || '', year: t.year || al.year, fmt: t.fmt,
          bitrate: t.bitrate || 0, srate: t.srate || 0,
          src: 'file', mode: 'server', fid: fid2, root: fid, path: t.path, rel: t.path };
        DB.tracks.push(tr); if (!tr.dur) queueDur(tr);
        const sig = [tr.title, tr.no || 0, tr.fmt || ''].join('|');
        const or = DB._orphan && DB._orphan[sig];
        if (or) { if (or.r) DB.ratings[tr.id] = or.r; if (or.p) DB.plays[tr.id] = or.p; if (or.f) DB.favs[tr.id] = 1; if (or.v) tr.video = or.v; delete DB._orphan[sig]; }
      }
    }
  },

  ingestMovies(data, fid){
    for (const m of data.movies || []) {
      const prev = DB.movies.find(x => x.root === fid && x.path === m.path);
      if (prev) { this.serverPaths.set(prev.fid, m.path);
        if (m.sub) { const sf = prev.subFid || fid + '::' + uid('s'); this.serverPaths.set(sf, m.sub);
          prev.subFid = sf; prev.subPath = m.sub; prev.subs = ['Внешние (.srt)', 'Выкл'] }
        else if (prev.subFid) { delete prev.subFid; delete prev.subPath; prev.subs = ['Выкл']; prev.subIdx = 0 }
        continue }
      const fid2 = fid + '::' + uid('f'); this.serverPaths.set(fid2, m.path);
      const mv = { id: uid('m'), title: m.title, year: 0, dur: 0, genre: '', seed: Math.floor(Math.random() * 9999), resume: 0, watched: false,
        src: 'file', mode: 'server', fid: fid2, root: fid, path: m.path, rel: m.path,
        audio: ['Дорожка 1'], subs: m.sub ? ['Внешние (.srt)', 'Выкл'] : ['Выкл'], audioIdx: 0, subIdx: 0, playable: m.playable };
      if (m.poster) { const pu = '/api/file?path=' + encodeURIComponent(m.poster); mv.cover = pu; Covers.setRemote(mv.id, pu) }
      if (m.sub) { const sf = fid + '::' + uid('s'); this.serverPaths.set(sf, m.sub); mv.subFid = sf; mv.subPath = m.sub }
      DB.movies.push(mv); DB.added[mv.id] = Date.now();
    }
  },

  ingestPhotos(data, fid){
    for (const pa of data.photoAlbums || []) {
      let alb = DB.photoAlbums.find(x => x.root === fid && x.name === pa.name);
      if (!alb) { alb = { id: uid('pa'), name: pa.name, variant: 'city', seed: Math.floor(Math.random() * 9999), src: 'file', root: fid }; DB.photoAlbums.push(alb) }
      for (const ph of pa.photos || []) {
        const prev = DB.photos.find(x => x.root === fid && x.path === ph.path);
        if (prev) { this.serverPaths.set(prev.fid, ph.path); continue }
        const fid2 = fid + '::' + uid('f'); this.serverPaths.set(fid2, ph.path);
        DB.photos.push({ id: uid('ph'), album: alb.id, seed: DB.photos.length + 1, variant: 'city', name: ph.name, src: 'file', mode: 'server', fid: fid2, root: fid, path: ph.path, rel: ph.path });
      }
    }
  },

  ingestGames(data, fid){
    const np = s => String(s || '').replace(/\//g, '\\').toLowerCase();
    for (const g of data.games || []) {
      let prev = DB.games.find(x => x.root === fid && x.path === g.exe);
      if (!prev) prev = DB.games.find(x => x.src === 'manual' && (np(x.exe) === np(g.exe) || (x.title || '').trim().toLowerCase() === (g.title || '').trim().toLowerCase()));
      if (prev) {
        if (!prev.fid) { prev.fid = fid + '::' + uid('g'); prev.root = fid; prev.mode = 'server'; prev.src = 'file'; prev.path = g.exe; prev.rel = g.exe; if (!prev.exe) prev.exe = g.exe }
        this.serverPaths.set(prev.fid, g.exe); continue
      }
      const fid2 = fid + '::' + uid('g'); this.serverPaths.set(fid2, g.exe);
      const gm = { id: uid('g'), title: g.title, year: 0, genre: '', seed: Math.floor(Math.random() * 9999), hours: 0, last: 0,
        exe: g.exe, src: 'file', mode: 'server', fid: fid2, root: fid, path: g.exe, rel: g.exe };
      if (g.cover) { const gu = '/api/file?path=' + encodeURIComponent(g.cover); gm.cover = gu; Covers.setRemote(gm.id, gu) }
      DB.games.push(gm); DB.added[gm.id] = Date.now();
    }
  },

  pruneMissing(fid, kind, data){
    const set = new Set();
    if (kind === 'music') (data.albums || []).forEach(a => (a.tracks || []).forEach(t => set.add(t.path)));
    if (kind === 'movies') (data.movies || []).forEach(m => set.add(m.path));
    if (kind === 'photos') (data.photoAlbums || []).forEach(p => (p.photos || []).forEach(ph => set.add(ph.path)));
    if (kind === 'games') (data.games || []).forEach(g => set.add(g.exe));
    const gone = x => x.root === fid && x.mode === 'server' && x.path && !set.has(x.path);
    if (kind === 'music') {
      const goneTracks = DB.tracks.filter(gone);
      const ids = new Set(goneTracks.map(t => t.id));
      DB._orphan = DB._orphan || {};
      for (const t of goneTracks) {
        const sig = [t.title, t.no || 0, t.fmt || ''].join('|');
        const rec = {};
        if (DB.ratings[t.id]) rec.r = DB.ratings[t.id];
        if (DB.plays[t.id]) rec.p = DB.plays[t.id];
        if (DB.favs[t.id]) rec.f = 1;
        if (t.video) rec.v = t.video;
        if (rec.r || rec.p || rec.f || rec.v) DB._orphan[sig] = Object.assign(DB._orphan[sig] || {}, rec);
      }
      DB.tracks = DB.tracks.filter(t => !ids.has(t.id));
      DB.albums = DB.albums.filter(a => a.root !== fid || DB.tracks.some(t => t.album === a.id));
      DB.artists = DB.artists.filter(ar => DB.albums.some(a => a.artist === ar.id));
      DB.playlists.forEach(p => { if (p.trackIds) p.trackIds = p.trackIds.filter(id => !ids.has(id)) });
    }
    if (kind === 'movies') DB.movies = DB.movies.filter(m => !gone(m));
    if (kind === 'photos') {
      DB.photos = DB.photos.filter(p => !gone(p));
      DB.photoAlbums = DB.photoAlbums.filter(pa => pa.root !== fid || DB.photos.some(p => p.album === pa.id));
    }
    if (kind === 'games') DB.games = DB.games.filter(g => !gone(g));
  },

  repairServerCovers(){
    let n = 0;
    for (const a of DB.albums) {
      if (a.mode !== 'server' || a.cover) continue;
      const t = DB.tracks.find(x => x.album === a.id && x.path);
      if (!t) continue;
      a.cover = '/api/cover?path=' + encodeURIComponent(t.path);
      const ar = byId('artists', a.artist);
      if (ar && !ar.cover) ar.cover = a.cover;
      n++;
    }
    for (const m of DB.movies) if (m.mode === 'server' && !m.cover && m.path) { m.cover = '/api/cover?path=' + encodeURIComponent(m.path); n++ }
    for (const g of DB.games) if (g.mode === 'server' && !g.cover && g.path) { g.cover = '/api/cover?path=' + encodeURIComponent(g.path); n++ }
    if (n) { save(); Bus.emit('change') }
  },

  rootOf(fid){ return fid.split('::')[0] },
  ready(fid){ return this.serverPaths.has(fid) },

  async url(fid){
    if (this.serverPaths.has(fid)) return '/api/file?path=' + encodeURIComponent(this.serverPaths.get(fid));
    throw new Error('Файл не доступен');
  },
  urlSync(fid){ if (this.serverPaths.has(fid)) return '/api/file?path=' + encodeURIComponent(this.serverPaths.get(fid)); return null },
  async file(fid){ throw new Error('no file') },
  async refreshFile(){},

  // Выбор папок через браузер (filesystem mode) отключён — заглушки
  pick(kind){ Bus.emit('toast', { msg: 'Папки подключаются только через путь в Настройках', type: 'info' }) },
  async pickFS(kind){ this.pick(kind) },
  async onInput(){},
  relink(fid){},
  async relinkWith(){},

  canWriteTags(fid){
    const t = DB.tracks.find(x => x.fid === fid);
    if (!t || t.src !== 'file') return false;
    if (t.fmt !== 'mp3' && t.fmt !== 'flac' && t.fmt !== 'm4a') return false;
    return this.serverPaths.has(fid);
  },

  async writeTags(fid, tags){
    const t = DB.tracks.find(x => x.fid === fid);
    if (!t) throw new Error('Трек не найден');
    if (!this.serverPaths.has(fid)) throw new Error('Запись тегов недоступна для этого трека');
    const res = await fetch('/api/writetags', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: this.serverPaths.get(fid), tags, fmt: t.fmt }) });
    if (!res.ok) { let msg = 'Сервер не смог записать теги'; try { msg = (await res.json()).error || msg } catch {} throw new Error(msg) }
    return null;
  },

  rescan(fid){
    const root = DB.settings.roots.find(r => r.fid === fid); if (!root) return;
    this.scanServer(fid, root.kind, root.path);
  },

  async disconnect(fid){
    this.removeRootItems(fid);
    DB.settings.roots = DB.settings.roots.filter(r => r.fid !== fid);
    for (const [k] of this.urls) if (k.startsWith(fid)) this.urls.delete(k);
    save(); Bus.emit('change');
  },

  removeRootItems(fid){
    DB.tracks = DB.tracks.filter(t => t.root !== fid);
    DB.albums = DB.albums.filter(a => a.root !== fid);
    DB.artists = DB.artists.filter(a => DB.albums.some(al => al.artist === a.id));
    DB.movies = DB.movies.filter(m => m.root !== fid);
    DB.photos = DB.photos.filter(p => p.root !== fid);
    DB.photoAlbums = DB.photoAlbums.filter(pa => pa.root !== fid || DB.photos.some(p => p.album === pa.id));
    DB.games = DB.games.filter(g => g.root !== fid);
    DB.playlists.forEach(p => { if (p.trackIds) p.trackIds = p.trackIds.filter(t => byId('tracks', t)) });
    save();
  }
};