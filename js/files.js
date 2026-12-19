// MeLab — импорт и живая синхронизация папок. Новое добавляется, старое сохраняется.
import { DB, save, uid, Bus, byId } from './store.js';
import { Covers } from './covers.js';
import { ID3 } from './id3.js';

const AUDIO_EXT = ['mp3', 'flac', 'm4a', 'ogg', 'wav', 'opus'];
const VIDEO_EXT = ['mp4', 'webm', 'm4v', 'mkv', 'avi', 'mov'];
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'];
const PIC_NAMES = ['cover.jpg', 'folder.jpg', 'front.jpg', 'album.jpg', 'poster.jpg', 'cover.png', 'folder.png', 'front.png', 'album.png', 'poster.png'];
const ext = n => n.split('.').pop().toLowerCase();
const isMedia = e => AUDIO_EXT.includes(e) || VIDEO_EXT.includes(e) || IMG_EXT.includes(e) || e === 'exe';

let _db;
function idb(){ return new Promise(res => { if (_db) return res(_db);
  let done = false; const finish = v => { if (!done) { done = true; res(v) } };
  const to = setTimeout(() => finish(null), 2500);
  let q; try { q = indexedDB.open('melab-files', 2) } catch { clearTimeout(to); return finish(null) }
  q.onupgradeneeded = () => { const d = q.result;
    if (!d.objectStoreNames.contains('handles')) d.createObjectStore('handles');
    if (!d.objectStoreNames.contains('files')) d.createObjectStore('files'); };
  q.onsuccess = () => { clearTimeout(to); _db = q.result;
    _db.onversionchange = () => { try { _db.close() } catch {} _db = null };
    finish(_db) };
  q.onblocked = () => { clearTimeout(to); finish(null) };
  q.onerror = () => { clearTimeout(to); finish(null) };
}) }
async function hPut(k, v){ const d = await idb(); if (!d) return; return new Promise(res => {
  const t = d.transaction('handles', 'readwrite'); t.objectStore('handles').put(v, k); t.oncomplete = res; t.onerror = res; t.onabort = res }) }
async function hAll(){ const d = await idb(); if (!d) return []; return new Promise(res => { const out = [];
  const t = d.transaction('handles', 'readonly'); const q = t.objectStore('handles').openCursor();
  q.onsuccess = () => { const c = q.result; if (c) { out.push([c.key, c.value]); c.continue() } else res(out) };
  q.onerror = () => res(out) }) }
async function hDel(k){ const d = await idb(); if (!d) return; return new Promise(res => {
  const t = d.transaction('handles', 'readwrite'); t.objectStore('handles').delete(k); t.oncomplete = res; t.onerror = res; t.onabort = res }) }
async function fPutMany(entries){ if (!entries.length) return; const d = await idb(); if (!d) return;
  return new Promise(res => { const t = d.transaction('files', 'readwrite'); const s = t.objectStore('files');
    entries.forEach(([k, v]) => s.put(v, k)); t.oncomplete = res; t.onerror = res; t.onabort = res }) }
async function fAll(){ const d = await idb(); if (!d) return []; return new Promise(res => { const out = [];
  const t = d.transaction('files', 'readonly'); const q = t.objectStore('files').openCursor();
  q.onsuccess = () => { const c = q.result; if (c) { out.push([c.key, c.value]); c.continue() } else res(out) };
  q.onerror = () => res(out) }) }
async function fDelMany(keys){ if (!keys.length) return; const d = await idb(); if (!d) return;
  return new Promise(res => { const t = d.transaction('files', 'readwrite'); const s = t.objectStore('files');
    keys.forEach(k => s.delete(k)); t.oncomplete = res; t.onerror = res; t.onabort = res }) }

function decodeText(buf, enc){
  try {
    if (enc === 0) return new TextDecoder('latin1').decode(buf);
    if (enc === 1) return new TextDecoder('utf-16').decode(buf);
    if (enc === 2) return new TextDecoder('utf-16be').decode(buf);
    return new TextDecoder('utf-8').decode(buf);
  } catch { return '' }
}
function synch(b, o){ return (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3] }
async function parseMP3(file){
  const out = {};
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return out;
  const ver = head[3], size = synch(head, 6);
  const buf = new Uint8Array(await file.slice(0, Math.min(10 + size, file.size)).arrayBuffer());
  let o = 10; const end = Math.min(10 + size, buf.length);
  while (o + 10 < end) {
    const id = String.fromCharCode(buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const fs = ver === 4 ? synch(buf, o + 4) : (buf[o + 4] << 24) | (buf[o + 5] << 16) | (buf[o + 6] << 8) | buf[o + 7];
    if (fs <= 0 || o + 10 + fs > end) break;
    const body = buf.subarray(o + 10, o + 10 + fs);
    if (id === 'APIC' && !out.cover) {
      try { let p = 1; while (p < body.length && body[p] !== 0) p++;
        const mime = decodeText(body.subarray(1, p), 0) || 'image/jpeg'; p++;
        p++;
        const enc = body[0];
        if (enc === 1 || enc === 2) { while (p + 1 < body.length && !(body[p] === 0 && body[p + 1] === 0)) p += 2; p += 2 }
        else { while (p < body.length && body[p] !== 0) p++ ; p++ }
        out.cover = new Blob([body.subarray(p)], { type: mime });
      } catch {}
    } else if (['TIT2', 'TPE1', 'TPE2', 'TALB', 'TCON', 'TRCK', 'TDRC', 'TYER'].includes(id)) {
      const txt = decodeText(body.subarray(1), body[0]).replace(/\0/g, '').trim();
      if (id === 'TIT2') out.title = txt; if (id === 'TPE1') out.artist = txt;
      if (id === 'TPE2') out.albumartist = txt;
      if (id === 'TALB') out.album = txt; if (id === 'TCON') out.genre = txt;
      if (id === 'TRCK') out.no = parseInt(txt) || 0;
      if (id === 'TDRC' || id === 'TYER') out.year = parseInt(txt) || 0;
    }
    o += 10 + fs;
  }
  return out;
}
async function parseFLAC(file){
  const out = {};
  const magic = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (magic.length < 4 || String.fromCharCode(...magic) !== 'fLaC') return out;
  let o = 4;
  for (let guard = 0; guard < 64; guard++) {
    const hdr = new Uint8Array(await file.slice(o, o + 4).arrayBuffer());
    if (hdr.length < 4) break;
    const type = hdr[0] & 0x7f, last = hdr[0] & 0x80;
    const len = (hdr[1] << 16) | (hdr[2] << 8) | hdr[3];
    const body = new Uint8Array(await file.slice(o + 4, o + 4 + len).arrayBuffer());
    if (type === 0 && body.length >= 18) {
      const sr = (body[10] << 12) | (body[11] << 4) | (body[12] >> 4);
      const total = ((body[13] & 0x0f) * 2 ** 32) + (body[14] << 24 >>> 0) + (body[15] << 16) + (body[16] << 8) + body[17];
      if (sr) out.dur = Math.round(total / sr);
    }
    if (type === 4) { try {
      let p = 4; const vl = body[0] | body[1] << 8 | body[2] << 16 | body[3] << 24; p = 4 + vl;
      const n = body[p] | body[p + 1] << 8 | body[p + 2] << 16 | body[p + 3] << 24; p += 4;
      const td = new TextDecoder('utf-8');
      for (let i = 0; i < n && p + 4 < body.length; i++) {
        const l = body[p] | body[p + 1] << 8 | body[p + 2] << 16 | body[p + 3] << 24; p += 4;
        const s = td.decode(body.subarray(p, p + l)); p += l;
        const eq = s.indexOf('='); if (eq < 0) continue;
        const k = s.slice(0, eq).toUpperCase(), v = s.slice(eq + 1);
        if (k === 'TITLE') out.title = v; if (k === 'ARTIST') out.artist = v;
        if (k === 'ALBUMARTIST' || k === 'ALBUM ARTIST') out.albumartist = v;
        if (k === 'ALBUM') out.album = v; if (k === 'GENRE') out.genre = v;
        if (k === 'TRACKNUMBER') out.no = parseInt(v) || 0;
        if (k === 'DATE' || k === 'YEAR') out.year = parseInt(v) || 0;
      }
    } catch {} }
    if (type === 6 && !out.cover) { try {
      let p = 4; const ml = (body[p] << 24 >>> 0) | (body[p + 1] << 16) | (body[p + 2] << 8) | body[p + 3]; p += 4;
      const mime = new TextDecoder().decode(body.subarray(p, p + ml)); p += ml;
      const dl = (body[p] << 24 >>> 0) | (body[p + 1] << 16) | (body[p + 2] << 8) | body[p + 3]; p += 4 + dl;
      p += 16;
      const il = (body[p] << 24 >>> 0) | (body[p + 1] << 16) | (body[p + 2] << 8) | body[p + 3]; p += 4;
      out.cover = new Blob([body.subarray(p, p + il)], { type: mime || 'image/jpeg' });
    } catch {} }
    o += 4 + len; if (last || o >= file.size) break;
  }
  return out;
}
async function readTags(file){
  const e = ext(file.name);
  try { if (e === 'mp3') return await parseMP3(file); if (e === 'flac') return await parseFLAC(file) } catch {}
  return {};
}
const findPic = (out, dirKey) => {
  const m = out.pics.get(dirKey); if (!m || !m.size) return null;
  for (const n of PIC_NAMES) if (m.has(n)) return m.get(n);
  const kw = [...m.entries()].filter(([n]) => /cover|front|folder|album|art|thumb/i.test(n));
  if (kw.length) return kw[0][1];
  return [...m.values()].reduce((a, b) => (b.size > a.size ? b : a));
};
const addPic = (out, dirKey, name, file) => {
  if (!out.pics.has(dirKey)) out.pics.set(dirKey, new Map());
  out.pics.get(dirKey).set(name.toLowerCase(), file);
};
async function walkFS(dir, path, out, depth = 0){
  if (depth > 7 || out.files.length > 30000) return;
  const dirKey = path.join('/');
  for await (const entry of dir.values()) {
    if (entry.kind === 'file') {
      const e = ext(entry.name);
      if (isMedia(e)) { const file = await entry.getFile();
        out.files.push({ file, handle: entry, path: [...path, entry.name], dirKey, ext: e });
        if (IMG_EXT.includes(e)) addPic(out, dirKey, entry.name, file); }
    } else if (entry.kind === 'directory' && !entry.name.startsWith('.')) {
      await walkFS(entry, [...path, entry.name], out, depth + 1);
    }
  }
}
function collectInput(fileList){
  const out = { files: [], pics: new Map() };
  for (const f of fileList) {
    const parts = (f.webkitRelativePath || f.name).split('/');
    const path = parts.slice(1);
    if (!path.length) continue;
    const dirKey = path.slice(0, -1).join('/');
    const e = ext(f.name);
    if (isMedia(e)) { out.files.push({ file: f, handle: null, path, dirKey, ext: e });
      if (IMG_EXT.includes(e)) addPic(out, dirKey, f.name, f); }
  }
  return out;
}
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
  handles: new Map(), urls: new Map(), readySet: new Set(),
  memFiles: new Map(), memReady: new Set(), _puts: [],
  hasFS: typeof window.showDirectoryPicker === 'function',
  supported: true,
  _input: null, _pending: null,
  async init(){
    try { const all = await hAll();
      for (const [k, h] of all) { this.handles.set(k, h);
        try { const p = await h.queryPermission({ mode: 'read' }); if (p === 'granted') this.readySet.add(k) } catch {} }
    } catch {}
    try { const fs = await fAll();
      for (const [k, f] of fs) this.memFiles.set(k, f);
      for (const r of DB.settings.roots)
        if (r.mode === 'input' && [...this.memFiles.keys()].some(k => k.startsWith(r.fid))) this.memReady.add(r.fid);
    } catch {}
    for (const arr of [DB.tracks, DB.movies, DB.photos, DB.games])
      for (const it of arr) if (it.mode === 'server' && it.path) this.serverPaths.set(it.fid, it.path);
    DB.tracks.forEach(t => { if (t.mode === 'server' && !t.dur) queueDur(t) });
    this.repairServerCovers();
    this._input = document.createElement('input');
    this._input.type = 'file'; this._input.multiple = true;
    this._input.setAttribute('webkitdirectory', '');
    this._input.style.display = 'none';
    document.body.appendChild(this._input);
    this._input.addEventListener('change', () => {
      const list = [...this._input.files]; this._input.value = '';
      this.onInput(list);
    });
  },
  async repairCovers(){
    let n = 0;
    DB.tracks.forEach(t => { if (t.src === 'file' && !t.dur && t.fid) queueDur(t) });
    for (const a of DB.albums) {
      if (a.src !== 'file' || a.mode === 'server') continue;
      const ar = byId('artists', a.artist);
      const needAlbum = !Covers.custom.has(a.id);
      const needArtist = ar && !Covers.custom.has(ar.id);
      if (!needAlbum && !needArtist) continue;
      let blob = null;
      if (!needAlbum) { try { blob = await (await fetch(Covers.custom.get(a.id))).blob() } catch {} }
      if (!blob) { const t = DB.tracks.find(x => x.album === a.id && x.fid);
        if (t) { try { const f = await this.file(t.fid); const tags = await readTags(f); blob = tags.cover || null } catch {} } }
      if (!blob) continue;
      if (needAlbum) Covers.setCustom(a.id, blob);
      if (needArtist) Covers.setCustom(ar.id, blob);
      n++;
    }
    if (n) Bus.emit('change');
  },
  serverPaths:new Map(),
  async connectServer(kind,path){
    path=(path||'').trim();
    if(!path){ Bus.emit('toast',{msg:'Впиши путь к папке, например Z:\\Music',type:'err'}); return }
    try{
      const reg=await fetch('/api/roots',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path,kind})});
      const roots=await reg.json();
      if(!roots.some(r=>r.path.toLowerCase()===path.toLowerCase())){ Bus.emit('toast',{msg:'Папка не найдена на диске: '+path,type:'err'}); return }
    }catch{ Bus.emit('toast',{msg:'Сервер не отвечает. Запусти start.bat',type:'err'}); return }
    for(const r of DB.settings.roots.filter(x=>x.kind===kind&&x.mode!=='server')) await this.disconnect(r.fid);
    let root=DB.settings.roots.find(x=>x.kind===kind&&x.mode==='server');
    if(!root){ root={fid:uid('root'),kind,name:path,mode:'server',path}; DB.settings.roots.push(root) }
    root.path=path; root.name=path; save();
    await this.scanServer(root.fid,kind,path);
  },
  async scanServer(fid,kind,path){
    Bus.emit('toast',{msg:'Сканирую '+path+'…',type:'info'});
    let data;
    try{ const res=await fetch('/api/scan?kind='+kind+'&path='+encodeURIComponent(path));
      if(!res.ok){ Bus.emit('toast',{msg:'Не удалось прочитать папку (проверь путь и доступ)',type:'err'}); return }
      data=await res.json();
    }catch{ Bus.emit('toast',{msg:'Сервер не отвечает. Запусти start.bat',type:'err'}); return }
    const bT=DB.tracks.length,bA=DB.albums.length;
    if(kind==='music') this.ingestMusic(data,fid);
    if(kind==='movies') this.ingestMovies(data,fid);
    if(kind==='photos') this.ingestPhotos(data,fid);
    if(kind==='games') this.ingestGames(data,fid);
    this.pruneMissing(fid,kind,data);
    save();
    Bus.emit('toast',{msg:'Готово: +'+(DB.tracks.length-bT)+' треков, +'+(DB.albums.length-bA)+' альбомов',type:'ok'});
    Bus.emit('change');
  },
  ingestMusic(data,fid){
    for(const al of data.albums||[]){
      let artist=DB.artists.find(a=>a.name===al.artist);
      if(!artist){ artist={id:uid('a'),name:al.artist,country:'',genre:al.genre||'',seed:Math.floor(Math.random()*9999),src:'file',root:fid}; DB.artists.push(artist) }
      let album=DB.albums.find(a=>a.root===fid&&a.title.toLowerCase()===al.title.toLowerCase()&&(a.year||0)===(al.year||0));
      if(!album){ album={id:uid('al'),artist:artist.id,title:al.title,year:al.year,genre:al.genre||'',seed:Math.floor(Math.random()*9999),src:'file',root:fid}; DB.albums.push(album); DB.added[album.id]=Date.now() }
      if(al.cover){ const cu='/api/cover?path='+encodeURIComponent(al.cover); album.cover=cu; artist.cover=cu; Covers.setRemote(album.id,cu); Covers.setRemote(artist.id,cu) }
      for(const t of al.tracks||[]){
        const prev=DB.tracks.find(x=>x.root===fid&&x.path===t.path);
        if(prev){ this.serverPaths.set(prev.fid,t.path); prev.album=album.id; prev.artist=artist.id; prev.no=t.no||prev.no; if(!prev.dur) queueDur(prev); continue }
        const f2=uid('f'); const fid2=fid+'::'+f2;
        this.serverPaths.set(fid2,t.path);
        const tr={id:uid('t'),album:album.id,artist:artist.id,title:t.title,no:t.no||0,dur:t.dur||0,
          seed:Math.floor(Math.random()*99999),genre:t.genre||'',year:t.year||al.year,fmt:t.fmt,
          src:'file',mode:'server',fid:fid2,root:fid,path:t.path,rel:t.path};
        DB.tracks.push(tr); if(!tr.dur) queueDur(tr);
      }
    }
  },
  ingestMovies(data,fid){
    for(const m of data.movies||[]){
      const prev=DB.movies.find(x=>x.root===fid&&x.path===m.path);
      if(prev){ this.serverPaths.set(prev.fid,m.path); continue }
      const fid2=fid+'::'+uid('f'); this.serverPaths.set(fid2,m.path);
      const mv={id:uid('m'),title:m.title,year:0,dur:0,genre:'',seed:Math.floor(Math.random()*9999),resume:0,watched:false,
        src:'file',mode:'server',fid:fid2,root:fid,path:m.path,rel:m.path,
        audio:['Дорожка 1'],subs:m.sub?['Внешние (.srt)','Выкл']:['Выкл'],audioIdx:0,subIdx:0,playable:m.playable};
      if(m.poster){ const pu='/api/file?path='+encodeURIComponent(m.poster); mv.cover=pu; Covers.setRemote(mv.id,pu) }
      if(m.sub){ const sf=fid+'::'+uid('s'); this.serverPaths.set(sf,m.sub); mv.subFid=sf }
      DB.movies.push(mv); DB.added[mv.id]=Date.now();
    }
  },
  ingestPhotos(data,fid){
    for(const pa of data.photoAlbums||[]){
      let alb=DB.photoAlbums.find(x=>x.root===fid&&x.name===pa.name);
      if(!alb){ alb={id:uid('pa'),name:pa.name,variant:'city',seed:Math.floor(Math.random()*9999),src:'file',root:fid}; DB.photoAlbums.push(alb) }
      for(const ph of pa.photos||[]){
        const prev=DB.photos.find(x=>x.root===fid&&x.path===ph.path);
        if(prev){ this.serverPaths.set(prev.fid,ph.path); continue }
        const fid2=fid+'::'+uid('f'); this.serverPaths.set(fid2,ph.path);
        DB.photos.push({id:uid('ph'),album:alb.id,seed:DB.photos.length+1,variant:'city',name:ph.name,src:'file',mode:'server',fid:fid2,root:fid,path:ph.path,rel:ph.path});
      }
    }
  },
  ingestGames(data,fid){
    for(const g of data.games||[]){
      const prev=DB.games.find(x=>x.root===fid&&x.path===g.exe);
      if(prev){ this.serverPaths.set(prev.fid,g.exe); continue }
      const fid2=fid+'::'+uid('g'); this.serverPaths.set(fid2,g.exe);
      const gm={id:uid('g'),title:g.title,year:0,genre:'',seed:Math.floor(Math.random()*9999),hours:0,last:0,
        exe:g.exe,src:'file',mode:'server',fid:fid2,root:fid,path:g.exe,rel:g.exe};
      if(g.cover){ const gu='/api/file?path='+encodeURIComponent(g.cover); gm.cover=gu; Covers.setRemote(gm.id,gu) }
      DB.games.push(gm); DB.added[gm.id]=Date.now();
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
      const ids = new Set(DB.tracks.filter(gone).map(t => t.id));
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
  ready(fid){ return this.serverPaths.has(fid) || this.readySet.has(fid) || this.memReady.has(this.rootOf(fid)) },
  async file(fid){
    const h = this.handles.get(fid); if (h) return await h.getFile();
    const f = this.memFiles.get(fid); if (f) return f;
    throw new Error('no file');
  },
  async url(fid){
    if (this.serverPaths.has(fid)) return '/api/file?path='+encodeURIComponent(this.serverPaths.get(fid));
    if (this.urls.has(fid)) return this.urls.get(fid);
    const f = await this.file(fid); const u = URL.createObjectURL(f); this.urls.set(fid, u); return u;
  },
  canWriteTags(fid){
    const t = DB.tracks.find(x => x.fid === fid);
    if (!t || t.src !== 'file') return false;
    if (t.fmt !== 'mp3' && t.fmt !== 'flac') return false;
    if (this.serverPaths.has(fid)) return true;
    return this.handles.has(fid);
  },
  async writeTags(fid, tags){
    const t = DB.tracks.find(x => x.fid === fid);
    if (!t) throw new Error('Трек не найден');
    if (!this.canWriteTags(fid)) throw new Error('Запись тегов недоступна для этого трека');
    if (this.serverPaths.has(fid)) {
      const res = await fetch('/api/writetags', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: this.serverPaths.get(fid), tags, fmt: t.fmt }) });
      if (!res.ok) { let msg = 'Сервер не смог записать теги'; try { msg = (await res.json()).error || msg } catch {} throw new Error(msg) }
      if (this.urls.has(fid)) { URL.revokeObjectURL(this.urls.get(fid)); this.urls.delete(fid) }
      return null;
    }
    const handle = this.handles.get(fid);
    const file = await handle.getFile();
    const blob = await ID3.write(file, handle, tags, t.fmt);
    if (this.urls.has(fid)) { URL.revokeObjectURL(this.urls.get(fid)); this.urls.delete(fid) }
    return blob;
  },
  urlSync(fid){ if(this.serverPaths.has(fid)) return '/api/file?path='+encodeURIComponent(this.serverPaths.get(fid)); return this.urls.get(fid) || null },
  async refreshFile(item, f){
    if (f.handle) { this.handles.set(item.fid, f.handle); await hPut(item.fid, f.handle); this.readySet.add(item.fid) }
    else { this.memFiles.set(item.fid, f.file); this._puts.push([item.fid, f.file]) }
    this.urls.delete(item.fid);
  },
  pick(kind){
    if (this.hasFS) this.pickFS(kind);
    else { this._pending = { kind }; this._input.click() }
  },
  async pickFS(kind){
    let dir; try { dir = await window.showDirectoryPicker({ mode: 'read' }) } catch { return }
    const rootFid = uid('root');
    await hPut(rootFid, dir); this.handles.set(rootFid, dir); this.readySet.add(rootFid);
    DB.settings.roots.push({ fid: rootFid, kind, name: dir.name, mode: 'fs' });
    save();
    Bus.emit('toast', { msg: `Сканирую «${dir.name}»…`, type: 'info' });
    const out = { files: [], pics: new Map() };
    await walkFS(dir, [], out);
    await this.scan(kind, out, rootFid);
    Bus.emit('toast', { msg: `Папка «${dir.name}» подключена`, type: 'ok' });
    Bus.emit('change');
  },
  async onInput(list){
    if (!list.length) { this._pending = null; return }
    const rootName = (list[0].webkitRelativePath || '').split('/')[0];
    const p = this._pending; this._pending = null;
    if (!p) return;
    if (p.relink) { await this.relinkWith(p.relink, list, rootName); return }
    if (p.rescan) {
      const root = DB.settings.roots.find(r => r.fid === p.rescan);
      if (!root) return;
      const bT = DB.tracks.length, bA = DB.albums.length, bM = DB.movies.length, bP = DB.photos.length, bG = DB.games.length;
      Bus.emit('toast', { msg: 'Синхронизирую…', type: 'info' });
      await this.scan(root.kind, collectInput(list), p.rescan);
      const d = (DB.tracks.length - bT) + (DB.movies.length - bM) + (DB.photos.length - bP) + (DB.games.length - bG);
      Bus.emit('toast', { msg: `Синхронизировано: +${DB.tracks.length - bT} треков, +${DB.albums.length - bA} альбомов, +${d - (DB.tracks.length - bT)} прочих`, type: 'ok' });
      Bus.emit('change');
      return;
    }
    const rootFid = uid('root');
    DB.settings.roots.push({ fid: rootFid, kind: p.kind, name: rootName, mode: 'input' });
    this.memReady.add(rootFid);
    save();
    Bus.emit('toast', { msg: `Сканирую «${rootName}»…`, type: 'info' });
    await this.scan(p.kind, collectInput(list), rootFid);
    Bus.emit('toast', { msg: `Папка «${rootName}» подключена и запомнена`, type: 'ok' });
    Bus.emit('change');
  },
  relink(fid){ this._pending = { relink: fid }; this._input.click() },
  async relinkWith(fid, list, rootName){
    const root = DB.settings.roots.find(r => r.fid === fid);
    if (!root) return;
    if (rootName !== root.name) {
      Bus.emit('toast', { msg: `Выбери папку «${root.name}» (выбрана «${rootName}»)`, type: 'err' });
      return;
    }
    const byRel = new Map();
    for (const f of list) {
      const rel = (f.webkitRelativePath || '').split('/').slice(1).join('/');
      byRel.set(rel, f);
    }
    let n = 0; const entries = [];
    const link = item => { if (item.root === fid && item.rel && byRel.has(item.rel)) {
      this.memFiles.set(item.fid, byRel.get(item.rel)); entries.push([item.fid, byRel.get(item.rel)]); n++ } };
    DB.tracks.forEach(link); DB.movies.forEach(link); DB.photos.forEach(link); DB.games.forEach(link);
    await fPutMany(entries);
    this.memReady.add(fid);
    Bus.emit('toast', { msg: `Папка «${root.name}» переподключена и запомнена: ${n} файлов`, type: 'ok' });
    Bus.emit('change');
  },
  async restoreAuth(){
    let ok = 0;
    for (const r of DB.settings.roots) {
      if (r.mode === 'input') { if (!this.memReady.has(r.fid)) { this.relink(r.fid); return ok } continue }
      const h = this.handles.get(r.fid); if (!h) continue;
      try { const p = await h.requestPermission({ mode: 'read' }); if (p === 'granted') { this.readySet.add(r.fid); ok++ } } catch {}
    }
    Bus.emit('change'); return ok;
  },
  rescan(fid){
    const root = DB.settings.roots.find(r => r.fid === fid); if (!root) return;
    if (root.mode === 'server') { this.scanServer(fid, root.kind, root.path); return }
    if (root.mode === 'input') { this._pending = { rescan: fid }; this._input.click(); return }
    const dir = this.handles.get(fid); if (!dir) return;
    Bus.emit('toast', { msg: 'Синхронизирую…', type: 'info' });
    (async () => { const bT = DB.tracks.length, bA = DB.albums.length;
      const out = { files: [], pics: new Map() }; await walkFS(dir, [], out);
      await this.scan(root.kind, out, fid);
      Bus.emit('toast', { msg: `Синхронизировано: +${DB.tracks.length - bT} треков, +${DB.albums.length - bA} альбомов`, type: 'ok' });
      Bus.emit('change') })();
  },
  async disconnect(fid){
    this.removeRootItems(fid);
    DB.settings.roots = DB.settings.roots.filter(r => r.fid !== fid);
    for (const [k, u] of this.urls) if (k.startsWith(fid)) { URL.revokeObjectURL(u); this.urls.delete(k) }
    const hKeys = [...this.handles.keys()].filter(k => k.startsWith(fid));
    for (const k of hKeys) { this.handles.delete(k); this.readySet.delete(k); await hDel(k).catch(() => {}) }
    const fKeys = [...this.memFiles.keys()].filter(k => k.startsWith(fid));
    for (const k of fKeys) this.memFiles.delete(k);
    await fDelMany(fKeys).catch(() => {});
    this.memReady.delete(fid);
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
  },
  async scan(kind, out, rootFid){
    if (kind === 'music') await this.scanMusic(out, rootFid);
    if (kind === 'movies') await this.scanMovies(out, rootFid);
    if (kind === 'photos') await this.scanPhotos(out, rootFid);
    if (kind === 'games') await this.scanGames(out, rootFid);
    await fPutMany(this._puts); this._puts = [];
    save();
  },
  async regFile(f, fid){
    if (f.handle) { await hPut(fid, f.handle); this.handles.set(fid, f.handle); this.readySet.add(fid) }
    else { this.memFiles.set(fid, f.file); this._puts.push([fid, f.file]) }
  },
  async scanMusic(out, rootFid){
    const folderInfo = path => {
      const folder = path.length >= 2 ? path[path.length - 2] : '';
      const m = folder.match(/^(.+?)\s*-\s*(\d{4})\s*-\s*(.+?)(?:\s*\([^)]*\))?\s*$/);
      if (m) return { artist: m[1].trim(), year: +m[2], album: m[3].trim() };
      return { artist: '', year: 0, album: folder };
    };
    const existingByRel = new Map();
    DB.tracks.forEach(t => { if (t.root === rootFid && t.rel) existingByRel.set(t.rel, t) });
    const buckets = new Map();
    for (const f of out.files) {
      if (!AUDIO_EXT.includes(f.ext)) continue;
      const prev = existingByRel.get(f.path.join('/'));
      if (prev) { await this.refreshFile(prev, f); if (!prev.dur) queueDur(prev); continue }
      const tags = await readTags(f.file);
      const fi = folderInfo(f.path);
      const albumTitle = tags.album || fi.album || 'Без альбома';
      const year = tags.year || fi.year || 0;
      const base = f.dirKey.replace(/\/(?:cd|disc|диск)\s*\d+$/i, '');
      const key = base + '::' + albumTitle.toLowerCase() + '::' + year;
      if (!buckets.has(key)) buckets.set(key, { albumTitle, year, fi, entries: [] });
      buckets.get(key).entries.push({ f, tags });
    }
    for (const b of buckets.values()) {
      const counts = new Map();
      let albumArtist = '';
      for (const e of b.entries) {
        if (e.tags.albumartist && !albumArtist) albumArtist = e.tags.albumartist;
        const a = e.tags.artist || '';
        if (a) counts.set(a, (counts.get(a) || 0) + 1);
      }
      if (!albumArtist) {
        let best = '', bestN = -1;
        for (const [a, n] of counts) if (n > bestN || (n === bestN && a.length < best.length)) { best = a; bestN = n }
        albumArtist = best;
        if (albumArtist.includes('&')) {
          const short = [...counts.keys()].find(a => a.length < albumArtist.length && albumArtist.startsWith(a));
          if (short) albumArtist = short;
        }
        const p0 = b.entries[0].f.path;
        albumArtist = albumArtist || b.fi.artist || (p0.length >= 3 ? p0[p0.length - 3] : 'Неизвестный артист');
      }
      let artist = DB.artists.find(a => a.name === albumArtist);
      if (!artist) { artist = { id: uid('a'), name: albumArtist, country: '', genre: b.entries[0].tags.genre || '', seed: Math.floor(Math.random() * 9999), src: 'file', root: rootFid };
        DB.artists.push(artist) }
      let album = DB.albums.find(a => a.root === rootFid && a.title.toLowerCase() === b.albumTitle.toLowerCase() && (a.year || 0) === (b.year || 0));
      if (!album) { album = { id: uid('al'), artist: artist.id, title: b.albumTitle, year: b.year, genre: b.entries[0].tags.genre || '', seed: Math.floor(Math.random() * 9999), src: 'file', root: rootFid };
        DB.albums.push(album); DB.added[album.id] = Date.now(); }
      const pic = findPic(out, b.entries[0].f.dirKey) || (b.entries.find(e => e.tags.cover) || {}).tags?.cover;
      if (pic) { if (!Covers.custom.has(album.id)) Covers.setCustom(album.id, pic); if (!Covers.custom.has(artist.id)) Covers.setCustom(artist.id, pic) }
      b.entries.sort((x, y) => (x.tags.no || 0) - (y.tags.no || 0));
      for (const e of b.entries) {
        const fid = rootFid + '::' + uid('f');
        await this.regFile(e.f, fid);
        const t = { id: uid('t'), album: album.id, artist: artist.id,
          title: e.tags.title || e.f.file.name.replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]+/, ''),
          no: e.tags.no || (DB.tracks.filter(x => x.album === album.id).length + 1), dur: e.tags.dur || 0, seed: Math.floor(Math.random() * 99999),
          genre: e.tags.genre || '', year: b.year, fmt: e.f.ext, src: 'file', fid, root: rootFid, rel: e.f.path.join('/') };
        DB.tracks.push(t);
        if (!t.dur) queueDur(t);
      }
    }
  },
  async scanMovies(out, rootFid){
    for (const f of out.files) {
      if (!VIDEO_EXT.includes(f.ext)) continue;
      const rel = f.path.join('/');
      const prev = DB.movies.find(m => m.root === rootFid && m.rel === rel);
      if (prev) { await this.refreshFile(prev, f); continue }
      const fid = rootFid + '::' + uid('f');
      await this.regFile(f, fid);
      const base = f.file.name.replace(/\.[^.]+$/, '');
      const m = { id: uid('m'), title: base.replace(/[._]/g, ' '), year: 0, dur: 0, genre: '',
        seed: Math.floor(Math.random() * 9999), resume: 0, watched: false, src: 'file', fid, root: rootFid, rel,
        audio: ['Дорожка 1'], subs: ['Выкл'], audioIdx: 0, subIdx: 0, playable: ['mp4', 'webm', 'm4v'].includes(f.ext) };
      const pic = findPic(out, f.dirKey);
      if (pic) Covers.setCustom(m.id, pic);
      for (const s of out.files) {
        if (s.dirKey === f.dirKey && ['srt', 'vtt'].includes(s.ext) && s.file.name.replace(/\.[^.]+$/, '').startsWith(base.slice(0, 12))) {
          const sfid = rootFid + '::' + uid('s');
          await this.regFile(s, sfid);
          m.subFid = sfid; m.subs = ['Внешние (.srt)', 'Выкл']; m.subIdx = 0; break;
        }
      }
      DB.movies.push(m); DB.added[m.id] = Date.now();
    }
  },
  async scanPhotos(out, rootFid){
    const albMap = new Map();
    const rootName = DB.settings.roots.find(r => r.fid === rootFid)?.name || 'Фото';
    for (const f of out.files) {
      if (!IMG_EXT.includes(f.ext)) continue;
      const rel = f.path.join('/');
      const prev = DB.photos.find(p => p.root === rootFid && p.rel === rel);
      if (prev) { await this.refreshFile(prev, f); continue }
      const albName = f.path.length >= 2 ? f.path[f.path.length - 2] : rootName;
      let pa = albMap.get(albName) || DB.photoAlbums.find(x => x.root === rootFid && x.name === albName);
      if (!pa) { pa = { id: uid('pa'), name: albName, variant: 'city', seed: Math.floor(Math.random() * 9999), src: 'file', root: rootFid };
        albMap.set(albName, pa); DB.photoAlbums.push(pa) }
      const fid = rootFid + '::' + uid('f');
      await this.regFile(f, fid);
      DB.photos.push({ id: uid('ph'), album: pa.id, seed: DB.photos.length + 1, variant: 'city', name: f.file.name, src: 'file', fid, root: rootFid, rel });
    }
  },
  async scanGames(out, rootFid){
    const byFolder = new Map();
    for (const f of out.files) {
      if (f.ext !== 'exe' || f.path.length < 2) continue;
      const folder = f.path[0];
      if (!byFolder.has(folder)) byFolder.set(folder, []);
      byFolder.get(folder).push(f);
    }
    for (const [folder, exes] of byFolder) {
      let best = null, bestScore = -1;
      for (const f of exes) {
        const score = f.file.size + (f.file.name.toLowerCase().includes(folder.toLowerCase().slice(0, 5)) ? 1e12 : 0);
        if (score > bestScore) { bestScore = score; best = f }
      }
      if (!best) continue;
      const rel = best.path.join('/');
      const prev = DB.games.find(g => g.root === rootFid && g.rel === rel);
      if (prev) { await this.refreshFile(prev, best); continue }
      const fid = rootFid + '::' + uid('g');
      await this.regFile(best, fid);
      const g = { id: uid('g'), title: folder, year: 0, genre: '', seed: Math.floor(Math.random() * 9999),
        hours: 0, last: 0, exe: best.path.join('\\'), src: 'file', fid, root: rootFid, rel };
      const pic = findPic(out, folder);
      if (pic) Covers.setCustom(g.id, pic);
      DB.games.push(g); DB.added[g.id] = Date.now();
    }
  },
};