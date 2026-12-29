// MeLab — хранилище: localStorage + операции + undo.
import { buildSeed } from './data.js';
export let DB;
const listeners = {};
export const Bus = {
  on(e, f){ (listeners[e] = listeners[e] || []).push(f) },
  emit(e, d){ (listeners[e] || []).forEach(f => { try { f(d) } catch (err) { console.error(err) } }) },
};
let saveT, dbReady = false;
export function save(){ if (!dbReady) return; clearTimeout(saveT); saveT = setTimeout(() => {
  fetch('/api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(DB) })
    .catch(e => console.warn('save server', e));
}, 250)}
export async function initStore(){
  const ctrl = new AbortController(); const to = setTimeout(() => ctrl.abort(), 4000);
  let res;
  try { res = await fetch('/api/db', { signal: ctrl.signal }); clearTimeout(to); }
  catch (e) { clearTimeout(to); throw new Error('Нет связи с сервером MeLab. Запусти start.bat и обнови вкладку.'); }
  if (!res.ok) throw new Error('Сервер не отдал библиотеку (код ' + res.status + ')');
  const j = await res.json();
  DB = (j && j.v === 1) ? j : buildSeed();
  DB.favs = DB.favs || {}; DB.plays = DB.plays || {}; DB.added = DB.added || {}; DB.ratings = DB.ratings || {};
  DB.settings = Object.assign({ vol: .8, muted: false, roots: [], mpcPort: 13579 }, DB.settings);
  normalizeLibrary();
  adoptOrphans();
  if (!DB.settings.mirrorCleaned) { try { localStorage.removeItem('melab.db.v1') } catch {}; DB.settings.mirrorCleaned = true }
  dbReady = true;
  save();
}
export function resetLibrary(){ DB = buildSeed(); save(); }
export const uid = p => p + Math.random().toString(36).slice(2, 9);
export const sortName = s => String(s || '').replace(/^the\s+/i, '').trim();
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}` };
export const hrs = n => { const t = Math.round((n || 0) * 60), h = Math.floor(t / 60), m = t % 60;
  return h ? (m ? h + ' ч ' + m + ' мин' : h + ' ч') : m + ' мин' };
export const snap = () => JSON.stringify(DB);
export function restore(s){ try { DB = JSON.parse(s); save(); Bus.emit('change') } catch {} }
export const byId = (arr, id) => DB[arr].find(x => x.id === id);
export const ALL_KINDS = ['music', 'movies', 'games'];
export const kindOfItem = id => (DB.artists.some(x => x.id === id) || DB.albums.some(x => x.id === id) || DB.tracks.some(x => x.id === id)) ? 'music'
  : DB.movies.some(x => x.id === id) ? 'movies'
  : DB.games.some(x => x.id === id) ? 'games' : 'music';
export const tagsForKind = k => DB.tags.filter(t => (t.kinds && t.kinds.length ? t.kinds : ALL_KINDS).includes(k));
export function setTagKinds(tid, kinds){ const t = byId('tags', tid); if (!t) return; t.kinds = [...kinds]; save(); Bus.emit('change') }
// слияние дублей альбомов/артистов + перенос тегов + чистка фантомов и дублей треков
export function normalizeLibrary(){
  let changed = false;
  for (const t of DB.tracks) if ((t.bitrate || 0) > 20000) { t.bitrate = Math.round(t.bitrate / 1000); changed = true; }
  if (!DB.tagsKinded) {
    for (const t of DB.tags) {
      if (t.kinds && t.kinds.length) continue;
      const ks = new Set();
      for (const id of Object.keys(DB.itemTags)) {
        if (!(DB.itemTags[id] || []).includes(t.id)) continue;
        ks.add(kindOfItem(id));
      }
      t.kinds = ks.size ? [...ks] : [...ALL_KINDS];
      changed = true;
    }
    DB.tagsKinded = true; changed = true;
  }
  for (const p of DB.playlists) {
    const r = p.rules; if (!r) continue;
    if (r.all || r.any) { r.tags = [...new Set([...(r.tags || []), ...(r.all || []), ...(r.any || [])])]; delete r.all; delete r.any; changed = true }
  }
  if (!DB.tagsGroups) {
    const CO = ['US','UK','USA','GB','DE','FR','JP','RU','BY','UA','CA','AU','SE','NO','FI','IT','ES','NL','PL','PT','BR','MX','KR','CN','IN','IE','NZ','DK','BE','CH','AT','CZ','GR','TR'];
    const GE = ['Indie rock','Indie pop','Rock','Pop','Dream pop','Synth pop','Ambient','Jazz','Electronic','Hip-hop','Metal','Folk','Punk','Blues','Soul','Funk','House','Techno','Classical','Reggae','Alternative','Indie','Shoegaze','Post-punk','Britpop','Lo-fi','Grunge','Emo','Post-rock','Synthwave','Chillwave','Trip-hop','Downtempo','Disco','Ska','Gothic','Industrial','Noise','Psychedelic','Garage','Surf','Country','R&B','Dance','EDM'];
    for (const t of DB.tags) if (!t.group) {
      const n = t.name.trim();
      if (CO.includes(n.toUpperCase())) t.group = 'country';
      else if (GE.some(g => g.toLowerCase() === n.toLowerCase())) t.group = 'genre';
    }
    DB.tagsGroups = true; changed = true;
  }
  if (!DB.tagsMigrated) {
    for (const ar of DB.artists) {
      const als = DB.albums.filter(a => a.artist === ar.id);
      const set = new Set(DB.itemTags[ar.id] || []);
      for (const a of als) (DB.itemTags[a.id] || []).forEach(t => set.add(t));
      if (set.size) { DB.itemTags[ar.id] = [...set]; als.forEach(a => delete DB.itemTags[a.id]); changed = true }
    }
    DB.tagsMigrated = true; changed = true;
  }
  const dirOf = a => {
    const t = DB.tracks.find(x => x.album === a.id && x.rel);
    if (!t) return '';
    const dir = t.rel.replace(/\\/g, '/').split('/').slice(0, -1).join('/');
    return dir.replace(/\/(?:cd|disc|disk|диск)\s*\d+$/i, '').replace(/\/\d+$/, '');
  };
  const groups = new Map();
  for (const a of DB.albums) {
    if (a.src !== 'file') continue;
    const k = (a.root || '') + '::' + dirOf(a) + '::' + a.title.toLowerCase() + '::' + (a.year || 0);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(a);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const keep = list[0];
    for (const dup of list.slice(1)) {
      DB.tracks.forEach(t => { if (t.album === dup.id) t.album = keep.id });
      DB.albums = DB.albums.filter(a => a.id !== dup.id);
      changed = true;
    }
  }
  for (const a of DB.albums) {
    if (a.src !== 'file') continue;
    const trs = DB.tracks.filter(t => t.album === a.id);
    if (!trs.length) continue;
    const counts = new Map();
    trs.forEach(t => { if (byId('artists', t.artist)) counts.set(t.artist, (counts.get(t.artist) || 0) + 1) });
    let bestId = a.artist, bestN = -1;
    for (const [id, n] of counts) {
      const nm = byId('artists', id)?.name || '';
      const bn = byId('artists', bestId)?.name || '';
      if (n > bestN || (n === bestN && nm.length < bn.length)) { bestId = id; bestN = n }
    }
    let bestName = byId('artists', bestId)?.name || '';
    if (bestName.includes('&')) {
      for (const [id] of counts) { const nm = byId('artists', id)?.name || '';
        if (nm.length < bestName.length && bestName.startsWith(nm)) { bestId = id; bestName = nm; break } }
    }
    if (a.artist !== bestId) { a.artist = bestId; changed = true }
    trs.forEach(t => { if (t.artist !== bestId) { t.artist = bestId; changed = true } });
  }
  // перенос старых оценок альбомов на треки (один раз)
  if (!DB.ratingsMigrated) {
    for (const a of DB.albums) {
      const old = DB.ratings[a.id] || 0;
      if (!old) continue;
      const trs = DB.tracks.filter(t => t.album === a.id);
      if (trs.length && !trs.some(t => DB.ratings[t.id])) trs.forEach(t => DB.ratings[t.id] = old);
      delete DB.ratings[a.id];
    }
    DB.ratingsMigrated = true; changed = true;
  }
  // дедуп: один файл = одна запись (остаётся тот, что с длительностью)
  const seen = new Map(); const dupIds = new Set();
  for (const t of DB.tracks) {
    if (!t.path) continue;
    const k = (t.root || '') + '::' + t.path;
    if (seen.has(k)) {
      const keep = seen.get(k);
      const main = (t.dur || 0) > (keep.dur || 0) ? t : keep;
      const drop = main === t ? keep : t;
      if (!DB.ratings[main.id] && DB.ratings[drop.id]) DB.ratings[main.id] = DB.ratings[drop.id];
      delete DB.ratings[drop.id];
      dupIds.add(drop.id); seen.set(k, main);
    } else seen.set(k, t);
  }
  if (dupIds.size) {
    DB.tracks = DB.tracks.filter(t => !dupIds.has(t.id));
    DB.playlists.forEach(p => { if (p.trackIds) p.trackIds = p.trackIds.filter(id => !dupIds.has(id)) });
    changed = true;
  }
  // фантомы: треки без пути к файлу
  const noPath = DB.tracks.filter(t => !t.path);
  if (noPath.length) {
    const ids = new Set(noPath.map(t => t.id));
    DB.tracks = DB.tracks.filter(t => !ids.has(t.id));
    DB.playlists.forEach(p => { if (p.trackIds) p.trackIds = p.trackIds.filter(id => !ids.has(id)) });
    for (const id of ids) delete DB.ratings[id];
    changed = true;
  }
  // пустые альбомы (без треков)
  const emptyAl = DB.albums.filter(a => !DB.tracks.some(t => t.album === a.id));
  if (emptyAl.length) {
    const aid = new Set(emptyAl.map(a => a.id));
    DB.albums = DB.albums.filter(a => !aid.has(a.id));
    for (const id of aid) delete DB.ratings[id];
    changed = true;
  }
  const before = DB.artists.length;
  DB.artists = DB.artists.filter(ar => DB.albums.some(a => a.artist === ar.id));
  if (DB.artists.length !== before) changed = true;
  for (const g of DB.games) if (g.sessions && g.sessions.length) {
    const h = g.sessions.reduce((s, x) => s + (x.sec || 0), 0) / 3600;
    if (Math.abs((g.hours || 0) - h) > 1e-6) { g.hours = h; changed = true; }
  }
  if (changed) save();
  return changed;
}
export const artistOf = a => byId('artists', a.artist);
export const albumOf = t => byId('albums', t.album);
function isAlbumId(id){ return DB.albums.some(a => a.id === id) }
export function trackAvg(albumId){
  const rated = DB.tracks.filter(t => t.album === albumId).map(t => DB.ratings[t.id] || 0).filter(r => r > 0);
  if (!rated.length) return 0;
  return Math.round(rated.reduce((s, r) => s + r, 0) / rated.length * 10) / 10;
}
export const rating = id => isAlbumId(id) ? trackAvg(id) : (DB.ratings[id] || 0);
export function rate(id, n){ DB.ratings[id] = (DB.ratings[id] === n ? 0 : n); save(); Bus.emit('change') }
export function setRating(id, v){ v = Math.round(Math.min(10, Math.max(0, +v || 0)) * 10) / 10;
  if (v) DB.ratings[id] = v; else delete DB.ratings[id]; save(); Bus.emit('change') }
export function setRatingQuiet(id, v){ v = Math.round(Math.min(10, Math.max(0, +v || 0)) * 10) / 10;
  if (v) DB.ratings[id] = v; else delete DB.ratings[id]; save(); }
export const tagsOf = id => (DB.itemTags[id] || []).map(t => byId('tags', t)).filter(Boolean);
export function hasTag(id, tid){ return (DB.itemTags[id] || []).includes(tid) }
export function albumTags(a){
  const ar = byId('artists', a.artist);
  const ids = [...new Set([...(DB.itemTags[ar?.id] || []), ...(DB.itemTags[a.id] || [])])];
  return ids.map(t => byId('tags', t)).filter(Boolean);
}
export function albumHasTag(a, tid){
  const ar = byId('artists', a.artist);
  return hasTag(ar?.id, tid) || hasTag(a.id, tid);
}
export function trackTagsIds(t){
  const al = albumOf(t); const ar = al && byId('artists', al.artist);
  return [...new Set([...(DB.itemTags[ar?.id] || []), ...(DB.itemTags[al?.id] || []), ...(DB.itemTags[t.id] || [])])];
}
export function toggleTag(id, tid){ const a = DB.itemTags[id] = DB.itemTags[id] || [];
  const i = a.indexOf(tid); i >= 0 ? a.splice(i, 1) : a.push(tid); save(); Bus.emit('change') }
export function setTags(id, tids){ DB.itemTags[id] = [...tids]; save(); Bus.emit('change') }
export function addTag(name, color, group, kinds){ const t = { id: uid('tg'), name: name.trim(), color: color || '#a855f7', group: group || '',
  kinds: kinds && kinds.length ? [...kinds] : [...ALL_KINDS] };
  DB.tags.push(t); save(); Bus.emit('change'); return t }

export function renameAlbum(id, patch){
  const a = byId('albums', id); if (!a) return;
  if (patch.title !== undefined) a.title = patch.title;
  if (patch.year !== undefined) a.year = +patch.year || 0;
  if (patch.genre !== undefined) a.genre = patch.genre;
  save(); Bus.emit('change');
}
export function renameArtist(id, name){
  const a = byId('artists', id); if (!a) return;
  a.name = name.trim() || a.name; save(); Bus.emit('change');
}
export function setArtistBio(id, html){ const a = byId('artists', id); if (!a) return;
  a.bio = html; save(); Bus.emit('change'); }
export function setGameBio(id, html){ const g = byId('games', id); if (!g) return;
  g.bio = html; save(); Bus.emit('change'); }
export function setGameField(id, patch){ const g = byId('games', id); if (!g) return;
  Object.assign(g, patch); save(); Bus.emit('change'); }
export function patchTrack(id, patch){
  const t = byId('tracks', id); if (!t) return;
  if (patch.title !== undefined) t.title = patch.title;
  if (patch.no !== undefined) t.no = +patch.no || 0;
  if (patch.year !== undefined) t.year = +patch.year || 0;
  if (patch.genre !== undefined) t.genre = patch.genre;
  if (patch.video !== undefined) t.video = patch.video;
  save(); Bus.emit('change');
}
export function renameTag(tid, name, color, group){ const t = byId('tags', tid); if (!t) return;
  t.name = name.trim() || t.name; if (color) t.color = color; if (group !== undefined) t.group = group; save(); Bus.emit('change') }
export function mergeTag(src, dst){ if (src === dst) return;
  for (const id in DB.itemTags) { const a = DB.itemTags[id];
    if (a.includes(src)) { DB.itemTags[id] = [...new Set(a.map(x => x === src ? dst : x))] } }
  DB.playlists.forEach(p => { if (p.rules) { p.rules.tags = [...new Set((p.rules.tags || []).map(x => x === src ? dst : x))] } });
  DB.tags = DB.tags.filter(t => t.id !== src); save(); Bus.emit('change') }
export function delTag(tid){ DB.tags = DB.tags.filter(t => t.id !== tid);
  for (const id in DB.itemTags) DB.itemTags[id] = DB.itemTags[id].filter(x => x !== tid);
  DB.playlists.forEach(p => { if (p.rules) { p.rules.tags = (p.rules.tags || []).filter(x => x !== tid) } });
  save(); Bus.emit('change') }
export function tagCount(tid){ let n = 0; for (const id in DB.itemTags) if (DB.itemTags[id].includes(tid)) n++; return n }
// --- плейлисты ---
export function createPl(name, type, rules){ const p = { id: uid('pl'), name: name.trim() || 'Новый плейлист',
  type, seed: Math.floor(Math.random() * 999), trackIds: [], rules: type === 'smart' ? (rules || { tags: [] }) : undefined };
  DB.playlists.push(p); save(); Bus.emit('change'); return p }
export function delPl(id){ DB.playlists = DB.playlists.filter(p => p.id !== id); save(); Bus.emit('change') }
export function addToPl(id, tids){ const p = byId('playlists', id); if (!p || p.type !== 'manual') return;
  const have = new Set(p.trackIds); tids.forEach(t => { if (!have.has(t)) p.trackIds.push(t) }); save(); Bus.emit('change') }
export function reorderPl(id, from, to){ const p = byId('playlists', id); if (!p || p.type !== 'manual') return;
  const [m] = p.trackIds.splice(from, 1); p.trackIds.splice(to, 0, m); save(); Bus.emit('change') }
export function removeFromPl(id, idx){ const p = byId('playlists', id); if (!p) return;
  p.trackIds.splice(idx, 1); save(); Bus.emit('change') }
function rndHash(s){ let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
export function plTracks(p){
  if (p.type === 'manual') return p.trackIds.map(id => byId('tracks', id)).filter(Boolean);
  const tags = (p.rules || {}).tags || [];
  const facets = new Map();
  for (const id of tags) { const g = byId('tags', id)?.group || ''; const key = g || ('tag:' + id);
    if (!facets.has(key)) facets.set(key, []); facets.get(key).push(id) }
  const list = DB.tracks.filter(t => {
    const all = trackTagsIds(t);
    for (const ids of facets.values()) if (!ids.some(x => all.includes(x))) return false;
    return true;
  });
  list.sort((a, b) => {
    if (p.mixSeed) return rndHash(a.id + ':' + p.mixSeed) - rndHash(b.id + ':' + p.mixSeed);
    const aa = albumOf(a), bb = albumOf(b);
    const an = artistOf(aa)?.name || '', bn = artistOf(bb)?.name || '';
    return sortName(an).localeCompare(sortName(bn), 'ru') || (aa?.year || 0) - (bb?.year || 0) || (a.no || 0) - (b.no || 0);
  });
  return list;
}
export function plName(p){
  if (p.type !== 'smart') return p.name;
  const r = p.rules || {};
  const facets = new Map();
  for (const id of (r.tags || [])) { const t = byId('tags', id); if (!t) continue;
    const key = t.group || ('tag:' + id); if (!facets.has(key)) facets.set(key, []); facets.get(key).push(t.name) }
  const parts = [...facets.values()].map(ns => ns.join(' / '));
  return parts.join(' + ') || 'Умный плейлист';
}
export const incPlay = tid => { DB.plays[tid] = (DB.plays[tid] || 0) + 1; save() };
export const toggleFav = tid => { DB.favs[tid] ? delete DB.favs[tid] : DB.favs[tid] = 1; save(); Bus.emit('change') };
// --- CRUD сущностей ---
export function addGame(o){ const g = { id: uid('g'), seed: Math.floor(Math.random() * 9999), hours: 0, last: 0, src: 'manual', ...o };
  DB.games.push(g); DB.added[g.id] = Date.now(); save(); Bus.emit('change'); return g }
export function updGame(id, o){ Object.assign(byId('games', id) || {}, o); save(); Bus.emit('change') }
export function delGame(id){ DB.games = DB.games.filter(g => g.id !== id); save(); Bus.emit('change') }
export function addMovie(o){ const m = { id: uid('m'), seed: Math.floor(Math.random() * 9999), resume: 0, watched: false, src: 'manual',
  audio: ['Русский дубляж 5.1', 'English 5.1'], subs: ['Русские', 'English', 'Выкл'], audioIdx: 0, subIdx: 0, ...o };
  DB.movies.push(m); DB.added[m.id] = Date.now(); save(); Bus.emit('change'); return m }
export function updMovie(id, o){ Object.assign(byId('movies', id) || {}, o); save(); Bus.emit('change') }
export function delMovie(id){ DB.movies = DB.movies.filter(m => m.id !== id); save(); Bus.emit('change') }
export function delAlbum(id){ DB.tracks = DB.tracks.filter(t => t.album !== id);
  DB.albums = DB.albums.filter(a => a.id !== id);
  DB.playlists.forEach(p => { if (p.trackIds) p.trackIds = p.trackIds.filter(t => byId('tracks', t)) });
  DB.artists = DB.artists.filter(a => DB.albums.some(al => al.artist === a.id));
  save(); Bus.emit('change') }
export function delPhoto(id){ DB.photos = DB.photos.filter(p => p.id !== id); save(); Bus.emit('change') }
export function startSession(gid){ DB.session = { g: gid, start: Date.now() }; save(); Bus.emit('session', gid) }
export function stopSession(){ if (!DB.session) return 0;
  const g = byId('games', DB.session.g); const sec = (Date.now() - DB.session.start) / 1000;
  if (g) { g.last = Date.now();
    g.sessions = g.sessions || []; g.sessions.push({ s: DB.session.start, e: Date.now(), sec: Math.round(sec) });
    if (g.sessions.length > 500) g.sessions = g.sessions.slice(-500);
    g.hours = g.sessions.reduce((s, x) => s + (x.sec || 0), 0) / 3600 }
  const gid = DB.session.g;
  DB.session = null; save(); Bus.emit('session', gid); return sec }
export function pruneMissingPaths(missing){
  if (!missing || !missing.length) return false;
  const set = new Set(missing);
  const gone = x => x.path && set.has(x.path);
  const goneTracks = DB.tracks.filter(gone);
  const tids = new Set(goneTracks.map(t => t.id));
  if (!tids.size && !DB.movies.some(gone) && !DB.photos.some(gone) && !DB.games.some(gone)) return false;
  DB.tracks = DB.tracks.filter(t => !tids.has(t.id));
  DB.movies = DB.movies.filter(m => !gone(m));
  DB.photos = DB.photos.filter(p => !gone(p));
  DB.games = DB.games.filter(g => !gone(g));
  DB.albums = DB.albums.filter(a => DB.tracks.some(t => t.album === a.id));
  DB.artists = DB.artists.filter(ar => DB.albums.some(a => a.artist === ar.id));
  DB.photoAlbums = DB.photoAlbums.filter(pa => DB.photos.some(p => p.album === pa.id));
  DB.playlists.forEach(p => { if (p.trackIds) p.trackIds = p.trackIds.filter(id => !tids.has(id)); });
  DB._orphan = DB._orphan || {};
  for (const t of goneTracks) {
    const sig = [t.title, t.no || 0, t.fmt || ''].join('|');
    const rec = {};
    if (DB.ratings[t.id]) rec.r = DB.ratings[t.id];
    if (DB.plays[t.id]) rec.p = DB.plays[t.id];
    if (DB.favs[t.id]) rec.f = 1;
    if (t.video) rec.v = t.video;
    if (rec.r || rec.p || rec.f || rec.v) DB._orphan[sig] = Object.assign(DB._orphan[sig] || {}, rec);
    delete DB.ratings[t.id];
  }
  save(); return true;
}
export function adoptOrphans(){
  const or = DB._orphan; if (!or) return false;
  const keys = Object.keys(or); if (!keys.length) return false;
  let n = 0;
  for (const sig of keys) {
    const rec = or[sig];
    const parts = sig.split('|');
    const c = DB.tracks.filter(t => t.title === parts[0] && String(t.no || 0) === String(parts[1] || '0') && (t.fmt || '') === (parts[2] || '') && !DB.ratings[t.id]);
    if (c.length === 1) {
      const t = c[0];
      if (rec.r) DB.ratings[t.id] = rec.r;
      if (rec.p) DB.plays[t.id] = rec.p;
      if (rec.f) DB.favs[t.id] = 1;
      if (rec.v) t.video = rec.v;
      delete or[sig]; n++;
    }
  }
  if (n) save();
  return n > 0;
}
export function removeDemo(){
  const demo = new Set();
  for (const arr of ['tracks', 'albums', 'artists', 'movies', 'games', 'photos', 'photoAlbums'])
    DB[arr].forEach(x => { if (x.src === 'demo') demo.add(x.id) });
  for (const arr of ['tracks', 'albums', 'movies', 'games', 'photos', 'photoAlbums'])
    DB[arr] = DB[arr].filter(x => x.src !== 'demo');
  DB.artists = DB.artists.filter(a => a.src !== 'demo' && DB.albums.some(al => al.artist === a.id));
  DB.playlists.forEach(p => { if (p.trackIds) p.trackIds = p.trackIds.filter(id => !demo.has(id)) });
  for (const map of [DB.ratings, DB.itemTags, DB.plays, DB.favs, DB.added])
    for (const id of Object.keys(map)) if (demo.has(id)) delete map[id];
  save(); Bus.emit('change');
}