// MeLab — страницы библиотеки.
import { DB, byId, artistOf, albumOf, esc, fmt, hrs, rating, hasTag, albumHasTag, tagCount, plTracks, plName, tagsForKind, sortName } from '../store.js';
import { Covers } from '../covers.js';
import { Files } from '../files.js';
import { I, empty, coverDrop, $ } from './helpers.js';

export const pages = {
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
    list.sort((a, b) => sort === 'albums' ? DB.albums.filter(x => x.artist === b.id).length - DB.albums.filter(x => x.artist === a.id).length : sortName(a.name).localeCompare(sortName(b.name), 'ru'));
    const allAlbums = DB.albums.filter(a => (!q || a.title.toLowerCase().includes(q) || artistOf(a)?.name.toLowerCase().includes(q)) && (!genre || a.genre === genre) && (!tag || albumHasTag(a, tag)));
    return `<div class="page-head"><div><div class="page-title">Музыка</div>
      <div class="page-sub">${DB.artists.length} исполнителей · ${DB.albums.length} альбомов · ${DB.tracks.length} треков · mp3 / flac</div></div>
      <div class="h-actions"></div></div>
    <div class="filters">
      <input type="text" placeholder="Фильтр по имени…" data-filter="mq" value="${esc(this.fval('mq', ''))}">
      <select data-filter="mgenre"><option value="">Все жанры</option>${genres.map(g => `<option ${g === genre ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select data-filter="msort"><option value="name" ${sort === 'name' ? 'selected' : ''}>По имени</option><option value="albums" ${sort === 'albums' ? 'selected' : ''}>По числу альбомов</option></select>
      ${tagsForKind('music').map(t => `<button class="fchip ${tag === t.id ? 'on' : ''}" data-act="fchip" data-key="mtag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}
    </div>
    ${list.length ? `<div class="grid artists">${list.map((a, i) => this.artistCard(a, i)).join('')}</div>` : empty('Никого не нашлось', 'Измени фильтр или подключи папку с музыкой')}
    ${allAlbums.length && (q || tag || genre) ? `<div class="section-row" style="margin-top:30px"><div class="row-head"><div class="row-title">Альбомы <em>по фильтру</em></div></div>
      <div class="grid albums">${allAlbums.map((a, i) => this.albumCard(a, i)).join('')}</div></div>` : ''}`;
  },
  pArtist(id){
    const a = byId('artists', id); if (!a) return empty('Артист не найден');
    const all = DB.albums.filter(al => al.artist === id);
    const kindOf = al => al.kind || 'album';
    const counts = { album: 0, ep: 0, single: 0, comp: 0 };
    all.forEach(al => { counts[kindOf(al)] = (counts[kindOf(al)] || 0) + 1; });
    const kf = this.fval('akind', '');
    const albums = all.filter(al => !kf || kindOf(al) === kf).sort((x, y) => (y.year || 0) - (x.year || 0));
    const chips = `<div class="filters rel-filters">
      <button class="fchip ${!kf ? 'on' : ''}" data-act="fchip" data-key="akind" data-id="">Все</button>
      ${counts.album ? `<button class="fchip ${kf === 'album' ? 'on' : ''}" data-act="fchip" data-key="akind" data-id="album">Альбомы</button>` : ''}
      ${counts.ep ? `<button class="fchip ${kf === 'ep' ? 'on' : ''}" data-act="fchip" data-key="akind" data-id="ep">EP</button>` : ''}
      ${counts.single ? `<button class="fchip ${kf === 'single' ? 'on' : ''}" data-act="fchip" data-key="akind" data-id="single">Синглы</button>` : ''}
      ${counts.comp ? `<button class="fchip ${kf === 'comp' ? 'on' : ''}" data-act="fchip" data-key="akind" data-id="comp">Сборники</button>` : ''}
    </div>`;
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
    ${chips}
    ${albums.length ? `<div class="grid albums">${albums.map((al, i) => this.albumCard(al, i)).join('')}</div>` : empty('В этой категории пусто', 'Смени фильтр выше')}`;
  },
  pAlbum(id){
    const a = byId('albums', id); if (!a) return empty('Альбом не найден');
    const ar = artistOf(a);
    const secOf = t => { const dir = String(t.path || t.rel || '').replace(/\\/g, '/').split('/').slice(-2, -1)[0] || '';
      const m = dir.match(/^(?:cd|disc|disk|диск)\s*(\d+)$/i) || dir.match(/^(\d+)$/);
      if (m) return { o: +m[1], name: 'CD ' + +m[1] };
      if (/bonus|бонус/i.test(dir)) return { o: 900, name: dir };
      if (/^(album|main|основн)/i.test(dir)) return { o: 0, name: dir };
      return { o: 1, name: dir }; };
    const tracks = DB.tracks.filter(t => t.album === id).sort((x, y) => (secOf(x).o - secOf(y).o) || ((x.no || 0) - (y.no || 0)));
    const multiDisc = new Set(tracks.map(t => secOf(t).name)).size > 1;
    const total = tracks.reduce((s, t) => s + (t.dur || 0), 0);
    return `<span class="back-link" data-act="goto" data-h="#/artist/${a.artist}">${I.back} ${esc(ar?.name || '')}</span>
    <div class="album-head">
      <div class="album-cover-big" data-coverdrop="${a.id}"><img src="${Covers.src('album', a)}" alt="">${coverDrop(a.id)}</div>
      <div class="album-info">
        <div class="page-sub" style="margin:0">${this.relLabel(a.kind).toUpperCase()}</div>
        <h1>${esc(a.title)}</h1>
        <span class="by" data-act="goto" data-h="#/artist/${a.artist}">${esc(ar?.name || '')}</span>
        <div class="album-meta"><span>${a.year || '—'}</span><span class="dot-sep"></span><span>${esc(a.genre || '')}</span><span class="dot-sep"></span><span>${tracks.length} треков</span><span class="dot-sep"></span><span>${fmt(total)}</span><span class="dot-sep"></span><span>${tracks[0]?.fmt?.toUpperCase() || ''}</span><button type="button" class="album-folder-btn" data-act="open-folder" data-path="${esc(tracks[0]?.path || '')}"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg></button></div>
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
    <div class="tracklist">${(() => { let h = '', last = null; tracks.forEach((t, i) => { const s = secOf(t);
      if (multiDisc && s.name !== last) { h += `<div class="disc-head">${esc(s.name)}</div>`; last = s.name; }
      h += this.trackRow(t, i); }); return h; })()}</div>`;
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
      ${tagsForKind('movies').map(t => `<button class="fchip ${tag === t.id ? 'on' : ''}" data-act="fchip" data-key="vtag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}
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
    if (this._photoLoad) return;
    this._photoLoad = id;
    const photos = DB.photos.filter(p => p.album === id && p.src === 'file');
    for (const p of photos) { try { await Files.url(p.fid) } catch {} }
    if (this.route === '/photoalb/' + id) this.render();
    setTimeout(() => { this._photoLoad = null; }, 0);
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
      <div class="page-sub">${DB.games.length} игр · суммарное время · мой рейтинг 1–10 · portable-папки</div></div>
      <div class="h-actions"><button class="btn primary" data-act="game-new">${I.plus} Игра</button></div></div>
    <div class="filters">
      <input type="text" placeholder="Фильтр…" data-filter="gq" value="${esc(this.fval('gq', ''))}">
      <select data-filter="ggenre"><option value="">Все жанры</option>${genres.map(g => `<option ${g === genre ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>
      <select data-filter="gsort"><option value="hours" ${sort === 'hours' ? 'selected' : ''}>По времени</option><option value="rating" ${sort === 'rating' ? 'selected' : ''}>По рейтингу</option><option value="last" ${sort === 'last' ? 'selected' : ''}>По запуску</option><option value="title" ${sort === 'title' ? 'selected' : ''}>По названию</option></select>
      ${tagsForKind('games').map(t => `<button class="fchip ${tag === t.id ? 'on' : ''}" data-act="fchip" data-key="gtag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}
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
      <div class="tagpick" style="margin:0">${tagsForKind('music').map(t => `<button class="fchip ${(r.tags || []).includes(t.id) ? 'on' : ''}" data-act="rule-tag" data-id="${t.id}">${esc(t.name)}</button>`).join('')}</div>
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
    const sec = (k, title) => {
      const list = tagsForKind(k);
      if (!list.length) return '';
      return `<div class="section-row"><div class="row-head"><div class="row-title">${title}</div><span class="row-link">${list.length}</span></div>
        <div class="grid tags">${list.map((t, i) => this.tagCard(t, i)).join('')}</div></div>`;
    };
    return `<div class="page-head"><div><div class="page-title">Теги</div>
      <div class="page-sub">Метки раздельно по разделам: музыка, фильмы, игры. Клик по тегу — подборка. Умные плейлисты строятся по музыкальным тегам.</div></div></div>
    ${sec('music', 'Музыка')}${sec('movies', 'Фильмы')}${sec('games', 'Игры')}
    ${!DB.tags.length ? empty('Тегов нет', 'Создай первый — например, «ночь» или «драйв»') : ''}`;
  },
  tagCard(t, i){
    const kn = { music: 'музыка', movies: 'фильмы', games: 'игры' };
    return `<div class="card tag-card" style="animation-delay:${i * 40}ms">
      <div style="display:flex;align-items:center;gap:11px"><span class="tag-dot" style="color:${t.color};background:${t.color}"></span>
        <span class="t-name">${esc(t.name)}</span></div>
      <div class="t-count">${tagCount(t.id)} объектов · ${(t.kinds || []).map(k => kn[k] || k).join(', ')}</div>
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
      </div></div>`;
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
    <div class="page-head"><div class="page-title" style="display:flex;align-items:center;gap:14px"><span class="tag-dot" style="color:${t.color};background:${t.color};width:20px;height:20px"></span>${esc(t.name)}</div>
      <div class="page-sub">${ids.length} объектов · ${tracks.length} треков напрямую</div></div>
      <div class="h-actions"><button class="btn primary" data-act="tag-smart" data-id="${t.id}">${I.spark} Умный плейлист из тега</button></div></div>
    ${artists.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Группы</div></div><div class="grid artists">${artists.map((a, i) => this.artistCard(a, i)).join('')}</div></div>` : ''}
    ${albums.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Альбомы</div></div><div class="grid albums">${albums.map((a, i) => this.albumCard(a, i)).join('')}</div></div>` : ''}
    ${movies.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Фильмы</div></div><div class="grid posters">${movies.map((m, i) => this.movieCard(m, i)).join('')}</div></div>` : ''}
    ${games.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Игры</div></div><div class="grid games">${games.map((g, i) => this.gameCard(g, i)).join('')}</div></div>` : ''}
    ${tracks.length ? `<div class="section-row"><div class="row-head"><div class="row-title">Треки</div></div><div class="tracklist">${tracks.map((tr, i) => this.trackRow(tr, i, { showAlbum: true })).join('')}</div></div>` : ''}
    ${!ids.length ? empty('Пока ничего не помечено', 'Добавь этот тег альбомам, фильмам или играм') : ''}`;
  },
  pGame(id){
    const g = byId('games', id); if (!g) return empty('Игра не найдена');
    const r = rating(g.id);
    const rtxt = r ? (r % 1 ? r.toFixed(1) : String(r)) : 'NS';
    const art = Covers.src('game', g);
    const bg = g.bg || art;
    const shots = g.shots || [];
    const achPc = g.achTotal ? Math.min(100, Math.round((g.achDone || 0) / g.achTotal * 100)) : 0;
    return `<div class="gx-hero" data-bgdrop="${g.id}">
      <div class="gx-bgwrap" style="--bx:${g.bgx ?? 100}%;--by:${g.bgy ?? 0}%;--bz:${(g.bgz ?? 100) / 100};--imgmask:${(g.bgz ?? 100) < 100 ? 'var(--gxmask)' : 'none'}">
        <img class="gx-pagebg" src="${bg}" alt="" aria-hidden="true">
      </div>
      <button class="gx-bgpen" data-act="bg-pick" data-id="${g.id}" title="Настроить фон">${I.edit}</button>
      <div class="gx-in">
        <div class="gx-left">
          <span class="gx-backplate" data-act="goto" data-h="#/games">${I.back} Игры</span>
          <div class="gx-poster" data-act="cover-pick" data-id="${g.id}" data-coverdrop="${g.id}" title="Сменить постер">
            <img src="${art}" alt="">${coverDrop(g.id)}
          </div>
          <button class="gx-icobtn gx-editbelow" data-act="game-edit" data-id="${g.id}" title="Изменить игру, в т.ч. путь к exe">${I.edit}</button>
        </div>
        <div class="gx-main">
          <h1>${esc(g.title)}</h1>
          <div class="gx-sub">${g.year ? g.year + ' · ' : ''}${esc(g.genre || 'без жанра')} · ${hrs(g.hours)} наиграно</div>
          ${this.scoreSlider(g.id, 'head')}
          <div class="gx-row">
            <button class="btn primary gx-play" data-act="game-play" data-id="${g.id}">${I.play} Играть</button>
          </div>
          <div class="gx-src">
            ${/steam/i.test(g.exe || g.path || '') ? '<span class="gx-badge steam">steam</span>' : ''}
            ${!g.exe && !g.path ? '<span class="gx-badge dim">нет пути</span>' : ''}
          </div>
        </div>
      </div>
      <div class="gx-bghint">${I.image} Перетащи картинку сюда — она станет фоном</div>
    </div>
    <div class="gx-bento">
      <div class="gx-cell"><span>Наиграно</span><b>${hrs(g.hours)}</b></div>
      <div class="gx-cell"><span>Последний запуск</span><b>${g.last ? new Date(g.last).toLocaleDateString('ru-RU') : '—'}</b></div>
      <div class="gx-cell"><span>Жанр</span><b>${esc(g.genre || '—')}</b></div>
      <div class="gx-cell"><span>Разработчик</span><b>${esc(g.dev || '—')}</b></div>
      <div class="gx-cell"><span>Игровой движок</span><b>${esc(g.engine || '—')}</b></div>
      <div class="gx-cell"><span>Аудиодвижок</span><b>${esc(g.audio || '—')}</b></div>
      <div class="gx-cell gx-tags"><span>Тэги</span>
        <div class="gx-tagrow">${(DB.itemTags[g.id] || []).map(tid => { const t = byId('tags', tid); return t ? `<span class="chip" style="color:${t.color};border-color:${t.color}55;background:${t.color}14">${esc(t.name)}</span>` : '' }).join('') || '<i>нет</i>'}
          <button class="iconbtn" data-act="tag-edit" data-id="${g.id}" title="Теги игры">${I.edit}</button></div>
      </div>
      <div class="gx-cell gx-pathcell"><span>Путь к игре</span>
        <div class="gx-pathrow"><div class="d-path">${esc(g.exe || g.path || '—')}</div>
          <button class="btn sm" data-act="copy-exe" data-id="${g.id}" title="Скопировать путь">${I.copy}</button></div>
      </div>
    </div>
    <div class="g-cols">
      <div class="panel g-notes"><h3>Заметки и впечатления</h3>
        <div class="p-sub">Моя оценка ★ ${r ? rtxt : '—'} / 10 · описание с форматированием, как у групп</div>
        ${this.gameBio(g)}</div>
      <div class="panel g-sessions"><h3>Сессии</h3>
        ${(() => { const all = g.sessions || [], ss = all.slice(-50).reverse();
          if (!ss.length) return '<div class="p-sub">Пока нет записанных сессий. История копится с каждого запуска игры через MeLab.</div>';
          const wd = ['вс','пн','вт','ср','чт','пт','сб'], p2 = n => String(n).padStart(2, '0');
          const dur = s => { if (s < 60) return '&lt; 1 мин'; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? (m ? h + ' ч ' + m + ' мин' : h + ' ч') : m + ' мин' };
          const tm = t => { const d = new Date(t); return p2(d.getHours()) + ':' + p2(d.getMinutes()) };
          return '<div class="p-sub" style="margin-bottom:8px">' + all.length + ' сессий · новые сверху</div><div style="display:flex;flex-direction:column;max-height:340px;overflow:auto;scrollbar-width:thin;scrollbar-color:#a855f766 transparent">' + ss.map(x => { const d = new Date(x.s);
            return '<div style="display:flex;gap:10px;align-items:baseline;font-size:13px;padding:4px 0;border-bottom:1px solid #ffffff0d;flex-wrap:wrap"><span style="opacity:.65;min-width:108px">' + p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() + ' · ' + wd[d.getDay()] + '</span><span style="opacity:.65;min-width:88px">' + tm(x.s) + '–' + tm(x.e || x.s + x.sec * 1000) + '</span><b>' + dur(x.sec) + '</b></div>';
          }).join('') + '</div>'; })()}
      </div>
    </div>
    <div class="panel g-shots"><div class="row-head" style="margin-bottom:12px"><div class="row-title">Галерея <em>скриншотов</em></div>
      <button class="btn sm" data-act="shot-add" data-id="${g.id}">${I.plus} Добавить</button></div>
      ${shots.length ? `<div class="shot-grid">${shots.map((s, i) => `<div class="shot" data-act="shot-open" data-id="${g.id}" data-i="${i}"><img src="${s}" alt=""><button class="shot-x" data-act="shot-del" data-id="${g.id}" data-i="${i}" title="Удалить">${I.x}</button></div>`).join('')}</div>`
        : '<div class="p-sub">Скриншотов пока нет — добавь свои впечатления в картинках.</div>'}
    </div>
    <input type="file" id="shotfile" class="hidden" accept="image/*" multiple>
    <input type="file" id="bgfile" class="hidden" accept="image/*">`;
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
        <div class="field"><label>Путь к mpc-hc64.exe (пусто = найти автоматически)</label><input type="text" id="mpc-exe" value="${esc(DB.settings.mpcExe || '')}" placeholder="C:\\Program Files (x86)\\K-Lite Codec Pack\\MPC-HC64\\mpc-hc64.exe"></div>
        <button class="btn" data-act="mpc-test">${I.link} Проверить связь</button>
        <div class="p-sub" style="margin-top:14px">Фильмы из подключённой папки открываются в кино-режиме MeLab; для mkv с несколькими дорожками используй MPC-HC — путь к файлу можно скопировать из карточки фильма.</div></div>
      <div class="panel"><h3>Данные</h3>
        <div class="p-sub">Библиотека, рейтинги, теги и плейлисты — в одном JSON. Перенеси на другой ПК вместе с папкой MeLab.</div>
        <div style="display:flex;gap:9px;flex-wrap:wrap">
          <button class="btn" data-act="data-export">${I.down} Экспорт JSON</button>
          <button class="btn" data-act="data-import">${I.up} Импорт JSON</button>
        </div>
        <div class="p-sub" style="margin-top:14px" id="srv-ver">Сервер: ${window.__melabVerText || '…'}</div>
        <div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:9px">
          <button class="btn" data-act="srv-restart"${DB.session ? ' disabled style="opacity:.45" title="Идёт игра — перезапуск недоступен"' : ''}>${I.refresh} Перезапустить сервер</button>
          <button class="btn" data-act="srv-log">${I.list} Лог сервера</button>
          <button class="btn" data-act="srv-stop" style="color:#f87171;border-color:#f8717155${DB.session ? ';opacity:.45' : ''}"${DB.session ? ' disabled title="Идёт игра — остановка недоступна"' : ''}>${I.x} Остановить сервер</button>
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
  search(q){
    const box = $('#omni-results');
    q = String(q || '').trim().toLowerCase();
    if (!q || (q.length < 2 && !/^\d+$/.test(q))) { box.classList.remove('open'); return }
    const has = v => String(v ?? '').toLowerCase().includes(q);
    const digits = q.length > 1 && /^\d+$/.test(q);
    const groups = [];
    const push = (label, items) => { if (items.length) groups.push(`<div class="omni-group">${label}</div>` + items.join('')) };
    push('Треки', DB.tracks.filter(t => has(t.title) || (digits && (String(t.no) === q || String(t.year) === q))).slice(0, 8).map(t =>
      `<div class="omni-item" data-act="omni-play" data-id="${t.id}"><img src="${Covers.src('album', albumOf(t) || { id: t.album, seed: t.seed, title: t.title })}"><span>${esc(t.title)}</span><small>${esc(artistOf(albumOf(t) || {})?.name || '')}</small></div>`));
    push('Исполнители', DB.artists.filter(a => has(a.name)).slice(0, 4).map(a =>
      `<div class="omni-item" data-act="goto" data-h="#/artist/${a.id}"><img src="${Covers.src('artist', a)}"><span>${esc(a.name)}</span><small>артист</small></div>`));
    push('Фильмы', DB.movies.filter(m => has(m.title) || (digits && String(m.year) === q)).slice(0, 4).map(m =>
      `<div class="omni-item" data-act="drawer" data-kind="movie" data-id="${m.id}"><img src="${Covers.src('poster', m)}"><span>${esc(m.title)}</span><small>фильм</small></div>`));
    push('Игры', DB.games.filter(g => has(g.title)).slice(0, 4).map(g =>
      `<div class="omni-item" data-act="goto" data-h="#/game/${g.id}"><img src="${Covers.src('game', g)}"><span>${esc(g.title)}</span><small>игра</small></div>`));
    push('Плейлисты', DB.playlists.filter(p => has(p.name) || has(plName(p))).slice(0, 4).map(p =>
      `<div class="omni-item" data-act="goto" data-h="#/playlist/${p.id}"><span style="width:34px;text-align:center">${I.list}</span><span>${esc(plName(p))}</span><small>${p.type === 'smart' ? 'умный' : 'ручной'}</small></div>`));
    push('Теги', DB.tags.filter(t => has(t.name)).slice(0, 4).map(t =>
      `<div class="omni-item" data-act="tag-page" data-id="${t.id}"><span class="tag-dot" style="color:${t.color};background:${t.color};margin:0 10px"></span><span>${esc(t.name)}</span><small>тег</small></div>`));
    box.innerHTML = groups.join('') || '<div class="omni-group">Ничего не нашлось</div>';
    box.classList.add('open');
  },
};
